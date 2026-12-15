// 운영자 이용 통계 API — /api/stats (로그인 필요)
//   GET ?from=YYYY-MM-DD&to=YYYY-MM-DD   한국 날짜, 기본 최근 30일. 길이 제한 없어요(조회 기간은 보여 줄 범위일 뿐 보존과 무관)
//   GET ?range=all                       전체 기간(수집 시작일 ~ 오늘)
//       &compare=prev|yoy                비교: 바로 앞 같은 길이 기간 · 1년 전 같은 기간
//       &daily=1                         400일보다 긴 기간도 날짜별 줄을 함께(CSV용)
//   GET ?status=1                        수집 상태·저장소·공개 공지 API 연결 확인
// 응답 202 { pending }: 오래된 기간의 월별 요약을 만드는 중 — 화면이 잠시 뒤 다시 불러요(요약은 날짜별 원본에서 계산한 사본)
// 기준
//   방문자 = 그날 처음 온 기기 수(기기에 남긴 날짜로 판단). 여러 날을 더하면 ‘일별 방문자 합계’(같은 기기가 이틀 오면 2)
//            — 기간 전체의 ‘중복 없는 순 방문자 수’가 아니에요. 그 값은 개인을 알아보는 값 없이는 셀 수 없어 만들지 않아요
//   방문   = 탭을 연 횟수(세션) · 조회 = 화면을 본 횟수 · 항목 조회 = 제도·상황 등을 펼친 횟수
//   지역   = 이용자가 사이트에서 고른 지역(접속 위치 아님)
//   수집 시작일 이전 날짜는 0이 아니라 ‘데이터 없음’(null)으로 돌려줘요. 없는 과거 값을 만들어 채우지 않아요
//   항목·지역별 순위는 5회 미만이면 이름과 건수를 숨기고 ‘5회 미만 n개’로 묶어요. 비교 기간 값이 5회 미만이어도 숨겨요
//   여러 조건을 겹친 표(지역 × 항목, 기기 × 항목 등)는 만들지 않아요(작은 수가 겹쳐 드러나지 않게)
'use strict';

const { query } = require('./_lib/shared/http');
const { key, kstDate, namespace } = require('./_lib/shared/env');
const { hashToObject } = require('./_lib/shared/redis');
const { guard, reply } = require('./_lib/guard');
const SS = require('./_lib/shared/stats-schema');
const ST = require('./_lib/stats-store');

const K_MIN = 5;
const EARLIEST = '2020-01-01'; // 이보다 이른 날짜는 받지 않아요(서비스 전)

function ranked(map, labelOf, suppress, prevMap) {
  const rows = Object.entries(map).map(([id, count]) => {
    const r = { id, label: labelOf(id), count };
    if (prevMap) {
      const p = prevMap[id] || 0;
      if (suppress && p > 0 && p < K_MIN) { r.prev = null; r.prevSmall = true; } else r.prev = p;
    }
    return r;
  }).sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1));
  if (!suppress) return { rows, hidden: { items: 0, count: 0 } };
  const shown = rows.filter(r => r.count >= K_MIN);
  const small = rows.filter(r => r.count < K_MIN);
  return { rows: shown, hidden: { items: small.length, count: small.reduce((s, r) => s + r.count, 0) } };
}

// 원본 필드 합계 → 메뉴·지역·항목·기기·유입·합계
function breakdown(fields) {
  const pages = {}; const regions = {}; const items = {}; const devVisits = {}; const devVisitors = {}; const refs = {};
  const totals = { visitorsDailySum: 0, visits: 0, pageviews: 0, itemViews: 0 };
  SS.ITEM_KINDS.forEach(k => { items[k] = {}; });
  for (const [field, n] of Object.entries(fields)) {
    const f = SS.parseField(field);
    if (!f) continue;
    if (f.t === 'pv') { totals.pageviews += n; pages[f.page] = (pages[f.page] || 0) + n; if (f.region !== '-') regions[f.region] = (regions[f.region] || 0) + n; }
    else if (f.t === 'it') { totals.itemViews += n; items[f.kind][f.id] = (items[f.kind][f.id] || 0) + n; }
    else if (f.t === 'ss') { totals.visits += n; devVisits[f.device] = (devVisits[f.device] || 0) + n; refs[f.ref] = (refs[f.ref] || 0) + n; }
    else if (f.t === 'uv') { totals.visitorsDailySum += n; devVisitors[f.device] = (devVisitors[f.device] || 0) + n; }
  }
  return { pages, regions, items, devVisits, devVisitors, refs, totals };
}

async function status(g, res) {
  const t0 = Date.now();
  let since = null; let storeOk = true; let latency = null; let todayEvents = 0;
  try {
    const [s, today] = await g.kv.pipeline([['GET', key('st', 'since')], ['HGETALL', key('st', SS.dayKey(kstDate()))]]);
    since = s || null;
    latency = Date.now() - t0;
    todayEvents = Object.values(hashToObject(today)).reduce((a, v) => a + Number(v || 0), 0);
  } catch (e) { storeOk = false; }
  // 공개 사이트의 공지 API가 응답하는지(공개 주소 기준)
  const origin = (process.env.PUBLIC_SITE_ORIGIN || 'https://teacher-care.vercel.app').replace(/\/+$/, '');
  let publicApi = { origin, ok: false, count: null, status: null };
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch(origin + '/api/notices', { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(timer);
    const j = await r.json().catch(() => null);
    publicApi = { origin, ok: r.ok && !!j && j.ok === true, count: j && Array.isArray(j.notices) ? j.notices.length : null, status: r.status };
  } catch (e) { /* ok: false */ }
  reply(res, 200, {
    namespace: namespace(), store: { ok: storeOk, latencyMs: latency }, since, todayEvents, publicApi,
    retention: SS.RETENTION, generatedAt: new Date().toISOString()
  });
}

function rangeOf(q, today) {
  if (q.get('range') === 'all') return { from: null, to: today, all: true };
  const to = ST.validDate(q.get('to')) && q.get('to') <= today ? q.get('to') : today;
  let from = ST.validDate(q.get('from')) ? q.get('from') : ST.shift(to, -29);
  if (from < EARLIEST) from = EARLIEST;
  if (from > to) from = to;
  return { from, to, all: false };
}

// 1년 전 같은 날(2월 29일은 28일로)
function yearAgo(date) {
  const [y, m, d] = date.split('-').map(Number);
  const dd = m === 2 && d === 29 ? 28 : d;
  return `${y - 1}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') { reply(res, 405, { error: 'method_not_allowed' }, { Allow: 'GET' }); return; }
  const g = await guard(req, res);
  if (!g) return;
  const q = query(req);
  if (q.get('status')) { await status(g, res); return; }

  const today = kstDate();
  const w = rangeOf(q, today);
  try {
    if (w.all) w.from = (await g.kv.cmd('GET', key('st', 'since'))) || today;
    const cur = await ST.readRange(g.kv, { from: w.from, to: w.to, today, daily: q.get('daily') === '1' });
    if (cur.pending) {
      reply(res, 202, { pending: cur.pending, from: w.from, to: w.to, message: `오래된 기간의 월별 요약을 만드는 중이에요(${cur.pending}개월 남음).` });
      return;
    }
    const mode = ['prev', 'yoy'].includes(q.get('compare')) ? q.get('compare') : null;
    let cmp = null;
    if (mode) {
      const len = ST.daysBetween(w.from, w.to);
      const cf = mode === 'prev' ? ST.shift(w.from, -len) : yearAgo(w.from);
      const ct = mode === 'prev' ? ST.shift(w.from, -1) : yearAgo(w.to);
      const prev = cf < EARLIEST ? { fields: {}, since: cur.since } : await ST.readRange(g.kv, { from: cf, to: ct, today, daily: false });
      if (prev.pending) { reply(res, 202, { pending: prev.pending, message: `비교 기간의 월별 요약을 만드는 중이에요(${prev.pending}개월 남음).` }); return; }
      // 비교 기간이 수집 시작 전이면 ‘비교할 데이터 없음’(0과 다르게)
      const hasData = !!cur.since && cur.since <= ct;
      cmp = { mode, from: cf, to: ct, b: breakdown(prev.fields), hasData, partial: hasData && cur.since > cf };
    }
    const b = breakdown(cur.fields);
    const P = cmp && cmp.hasData ? cmp.b : null;
    const C = SS.CATALOG;
    reply(res, 200, {
      tz: 'Asia/Seoul', from: w.from, to: w.to, all: w.all, today, since: cur.since, generatedAt: new Date().toISOString(), threshold: K_MIN,
      granularity: cur.granularity, span: cur.span, recordedDays: cur.recordedDays,
      totals: b.totals,
      days: cur.days, months: cur.months, years: cur.years, weekdays: cur.weekdays,
      pages: ranked(b.pages, id => C.pages[id] || id, false, P && P.pages),
      regions: ranked(b.regions, id => C.regions[id] || id, true, P && P.regions),
      items: Object.fromEntries(SS.ITEM_KINDS.map(k => [k, ranked(b.items[k], id => (C[k] && C[k][id]) || id, true, P && P.items[k])])),
      devices: { visits: b.devVisits, visitors: b.devVisitors, labels: SS.LABELS.devices, prevVisits: P ? P.devVisits : null },
      referrers: ranked(b.refs, id => SS.LABELS.referrers[id] || id, false, P && P.refs),
      kindLabels: SS.LABELS.kinds,
      compare: cmp ? { mode: cmp.mode, from: cmp.from, to: cmp.to, hasData: cmp.hasData, partial: cmp.partial, totals: cmp.hasData ? cmp.b.totals : null } : null
    });
  } catch (e) {
    reply(res, 503, { error: 'store_error', message: '저장소에서 통계를 읽지 못했어요. 잠시 뒤 다시 시도해 주세요.' });
  }
};
