// 운영자 이용 통계 API — /api/stats (로그인 필요)
//   GET ?from=YYYY-MM-DD&to=YYYY-MM-DD   한국 날짜, 기본 최근 30일. 길이 제한 없어요(조회 기간은 보여 줄 범위일 뿐 보존과 무관)
//   GET ?range=all                       전체 기간(수집 시작일 ~ 오늘)
//       &compare=prev|yoy                비교: 바로 앞 같은 길이 기간 · 1년 전 같은 기간
//       &compare=custom&cfrom=&cto=      비교: 운영자가 고른 기간(전월처럼 길이가 다른 기간도 돼요)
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
//   보완 숨김: 한 표에서 숨긴 항목이 하나뿐이면 ‘합계 − 보이는 항목’으로 그 값을 알아낼 수 있어요 → 보이는 항목 가운데
//              가장 작은 것도 함께 숨겨(숨김 묶음 2개 이상) 어느 항목의 값도 빼기로 드러나지 않게 해요
//   급상승(trending): 비교 기간이 있을 때만. 이번 기간 10회 이상 + 5회 이상 늘어난 항목만, 늘어난 횟수 순.
//              증가율(%)은 비교 기간 값이 10회 이상일 때만 붙여요(1회 → 2회 같은 작은 수의 ‘+100%’를 내세우지 않게).
//              비교 기간이 수집 시작 전에 걸치면(일부만 수집) 급상승을 만들지 않아요
//   형식 2 이벤트(events): 검색·필터·외부 연결·인쇄/링크 복사·공지 반응·방문 시각. 모두 같은 5회 미만 숨김·보완 숨김을 따라요.
//     민감할 수 있는 조건 필터(상황 유형 등)는 더 조심해요: 7일 이상 기간에서만 · 비교 값 없이 · 5 단위로 내림한 값만
//     (하루씩 어긋난 두 기간을 빼서 특정 날의 작은 수를 알아내지 못하게). CSV도 같은 값만 내보내요(admin.js).
//     events.since = 형식 2를 처음 모은 날(없으면 null: 아직 켜지 않음)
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
  if (!suppress) return { rows, hidden: { items: 0, count: 0, complement: 0 } };
  const shown = rows.filter(r => r.count >= K_MIN);
  const small = rows.filter(r => r.count < K_MIN);
  // 보완 숨김(위 설명): 숨긴 항목이 하나뿐이고 보이는 항목이 있으면 가장 작은 보이는 항목도 숨겨요
  let complement = 0;
  if (small.length === 1 && shown.length) { small.push(shown.pop()); complement = 1; }
  return { rows: shown, hidden: { items: small.length, count: small.reduce((s, r) => s + r.count, 0), complement } };
}

const TREND_MIN = 10;   // 이번 기간 최소 건수
const TREND_GAIN = 5;   // 최소 증가 건수
const TREND_RATE_BASE = 10; // 증가율을 붙이는 비교 기간 최소 건수
// 급상승 항목(이번 기간 cur · 비교 기간 prev, 둘 다 숨기기 전 원본 합계) → 숨김 규칙을 지킨 목록
function trending(cur, prev, labelOf) {
  const rows = [];
  for (const [key, count] of Object.entries(cur)) {
    if (count < TREND_MIN) continue;
    const p = prev[key] || 0;
    const small = p > 0 && p < K_MIN;
    // 비교 기간 값이 5회 미만이면 값을 보여 주지 않고, 늘어난 양은 가장 보수적으로(4회였다고 보고) 계산해요
    const gain = count - (small ? K_MIN - 1 : p);
    if (gain < TREND_GAIN) continue;
    const [kind, id] = key.split('|');
    rows.push({ kind, id, label: labelOf(kind, id), count, prev: small ? null : p, prevSmall: small, gain, rate: !small && p >= TREND_RATE_BASE ? Math.round((count - p) / p * 100) : null });
  }
  rows.sort((a, b) => b.gain - a.gain || b.count - a.count || (a.id < b.id ? -1 : 1));
  return { min: TREND_MIN, gain: TREND_GAIN, rateBase: TREND_RATE_BASE, rows: rows.slice(0, 10) };
}

const SENSITIVE_MIN_DAYS = 7;   // 조건 필터 표를 보여 주는 최소 기간
const ROUND = 5;                // 조건 필터 값 내림 단위
const floorTo = n => Math.floor(n / ROUND) * ROUND;

// 순서가 정해진 칸(시간대)의 작은 값 가리기: 5 미만은 null, 하나만 가려졌으면 보이는 칸 가운데 가장 작은 것도 가려요(보완 숨김)
function maskSeries(map, keys) {
  const rows = keys.map(k => ({ id: k, count: map[k] || 0 }));
  const small = rows.filter(r => r.count > 0 && r.count < K_MIN);
  let complement = 0;
  if (small.length === 1) {
    const shown = rows.filter(r => r.count >= K_MIN).sort((a, b) => a.count - b.count);
    if (shown.length) { shown[0].masked = true; complement = 1; }
  }
  rows.forEach(r => { if ((r.count > 0 && r.count < K_MIN) || r.masked) { r.count = null; r.small = true; } delete r.masked; });
  return { rows, complement };
}

// 원본 필드 합계 → 메뉴·지역·항목·기기·유입·합계
function breakdown(fields) {
  const pages = {}; const regions = {}; const items = {}; const devVisits = {}; const devVisitors = {}; const refs = {};
  const ev = { hours: {}, search: {}, searchNone: {}, searchBuckets: {}, filters: {}, outbound: {}, outRegions: {}, ux: {}, notices: {} };
  const totals = { visitorsDailySum: 0, visits: 0, pageviews: 0, itemViews: 0 };
  SS.ITEM_KINDS.forEach(k => { items[k] = {}; });
  for (const [field, n] of Object.entries(fields)) {
    const f = SS.parseField(field);
    if (!f) continue;
    if (f.t === 'pv') { totals.pageviews += n; pages[f.page] = (pages[f.page] || 0) + n; if (f.region !== '-') regions[f.region] = (regions[f.region] || 0) + n; }
    else if (f.t === 'it') { totals.itemViews += n; items[f.kind][f.id] = (items[f.kind][f.id] || 0) + n; }
    else if (f.t === 'ss') { totals.visits += n; devVisits[f.device] = (devVisits[f.device] || 0) + n; refs[f.ref] = (refs[f.ref] || 0) + n; }
    else if (f.t === 'uv') { totals.visitorsDailySum += n; devVisitors[f.device] = (devVisitors[f.device] || 0) + n; }
    else if (f.t === 'hr') ev.hours[f.hour] = (ev.hours[f.hour] || 0) + n;
    else if (f.t === 'sr') {
      ev.search[f.box] = (ev.search[f.box] || 0) + n;
      ev.searchBuckets[f.bucket] = (ev.searchBuckets[f.bucket] || 0) + n;
      if (f.bucket === 'none') ev.searchNone[f.box] = (ev.searchNone[f.box] || 0) + n;
    }
    else if (f.t === 'fl') ev.filters[`${f.group}|${f.opt}`] = (ev.filters[`${f.group}|${f.opt}`] || 0) + n;
    else if (f.t === 'ol') ev.outbound[f.type] = (ev.outbound[f.type] || 0) + n;
    else if (f.t === 'oa') ev.outRegions[f.region] = (ev.outRegions[f.region] || 0) + n;
    else if (f.t === 'ux') ev.ux[`${f.act}|${f.page}`] = (ev.ux[`${f.act}|${f.page}`] || 0) + n;
    else if (f.t === 'nt') { const m = ev.notices[f.id] || (ev.notices[f.id] = {}); m[f.act] = (m[f.act] || 0) + n; }
  }
  return { pages, regions, items, devVisits, devVisitors, refs, totals, ev };
}

const sumOf = m => Object.values(m).reduce((a, b) => a + b, 0);
// 작은 값을 가린 숫자 하나(합계 칸): 5 미만이면 null
const maskOne = n => (n > 0 && n < K_MIN ? null : n);

// 형식 2 이벤트 → 화면·CSV용(숨김 규칙 적용). P: 비교 기간 breakdown(없으면 null)
function eventsView(b, P, span, evSince, C) {
  const L = SS.LABELS;
  const E = b.ev; const PE = P ? P.ev : null;
  const filterLabel = id => { const [g, o] = id.split('|'); const grp = C.filters && C.filters[g]; return grp ? `${grp.label} · ${grp.opts[o] || o}` : id; };
  const filtersOk = span >= SENSITIVE_MIN_DAYS;
  let filters = { available: filtersOk, minDays: SENSITIVE_MIN_DAYS, round: ROUND, rows: [], hidden: { items: 0, count: 0, complement: 0 }, total: null };
  if (filtersOk) {
    const r = ranked(E.filters, filterLabel, true, null);
    // 보이는 값은 5 단위로 내림해요(숨긴 묶음의 합계도 내보내지 않아요)
    filters = { ...filters, rows: r.rows.map(x => ({ id: x.id, label: x.label, count: floorTo(x.count) })), hidden: { items: r.hidden.items, count: null, complement: r.hidden.complement }, total: floorTo(sumOf(E.filters)) };
  }
  const noticeIds = Object.keys(E.notices);
  const notices = noticeIds.map(id => {
    const m = E.notices[id];
    const closes = (m.close || 0) + (m.hide7 || 0) + (m.never || 0);
    return { id, show: maskOne(m.show || 0), reopen: maskOne(m.reopen || 0), closes: maskOne(closes), never: maskOne(m.never || 0) };
  }).sort((a, b2) => (b2.show || 0) - (a.show || 0) || (a.id < b2.id ? -1 : 1));
  const searchTotal = sumOf(E.search); const noneTotal = E.searchBuckets.none || 0;
  return {
    since: evSince || null,
    threshold: K_MIN,
    hours: { ...maskSeries(E.hours, Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))), total: sumOf(E.hours) },
    search: {
      total: maskOne(searchTotal), none: maskOne(noneTotal),
      noneRate: searchTotal >= K_MIN && noneTotal >= K_MIN ? Math.round(noneTotal / searchTotal * 1000) / 10 : null,
      prevTotal: PE ? maskOne(sumOf(PE.search)) : undefined,
      byBox: ranked(E.search, id => L.searchBoxes[id] || id, true, PE && PE.search),
      noneByBox: ranked(E.searchNone, id => L.searchBoxes[id] || id, true, PE && PE.searchNone)
    },
    filters,
    outbound: {
      total: maskOne(sumOf(E.outbound)), prevTotal: PE ? maskOne(sumOf(PE.outbound)) : undefined,
      byType: ranked(E.outbound, id => L.outbound[id] || id, true, PE && PE.outbound),
      byRegion: ranked(E.outRegions, id => C.regions[id] || id, true, PE && PE.outRegions)
    },
    // 인쇄·링크 복사 합계도 보완 숨김(하나만 5회 미만이면 둘 다 숨겨 ‘숨긴 항목 합계 − 보이는 합계’로 드러나지 않게)
    ux: {
      ...(() => { const t = maskSeries({ print: Object.entries(E.ux).filter(([k]) => k.startsWith('print|')).reduce((a, [, v]) => a + v, 0), share: Object.entries(E.ux).filter(([k]) => k.startsWith('share|')).reduce((a, [, v]) => a + v, 0) }, ['print', 'share']); return { print: t.rows[0].count, share: t.rows[1].count }; })(),
      rows: ranked(E.ux, id => { const [a, p] = id.split('|'); return `${L.ux[a] || a} · ${C.pages[p] || p}`; }, true, PE && PE.ux)
    },
    notices: { rows: notices, labels: L.noticeActs }
  };
}

const flatItems = items => Object.fromEntries(Object.entries(items).flatMap(([k, m]) => Object.entries(m).map(([id, n]) => [`${k}|${id}`, n])));

// 공개 사이트 주소 하나가 응답하는지(시간 제한 4초)
async function probe(url, init) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  const t0 = Date.now();
  try {
    const r = await fetch(url, { cache: 'no-store', redirect: 'manual', ...(init || {}), signal: ctrl.signal });
    return { status: r.status, ms: Date.now() - t0, res: r };
  } catch (e) { return { status: null, ms: null, res: null }; } finally { clearTimeout(timer); }
}

async function status(g, res) {
  const t0 = Date.now();
  let since = null; let storeOk = true; let latency = null; let todayEvents = 0; let lastRecordedDay = null;
  const todayD = kstDate();
  // 마지막으로 기록이 있는 날(최근 31일 안): 날짜별 해시의 칸 수만 봐요(값은 읽지 않아요)
  const recent = Array.from({ length: 31 }, (_, i) => ST.shift(todayD, -i));
  try {
    const out = await g.kv.pipeline([['GET', key('st', 'since')], ['HGETALL', key('st', SS.dayKey(todayD))], ...recent.map(d => ['HLEN', key('st', SS.dayKey(d))])]);
    since = out[0] || null;
    latency = Date.now() - t0;
    todayEvents = Object.values(hashToObject(out[1])).reduce((a, v) => a + Number(v || 0), 0);
    const i = out.slice(2).findIndex(n => Number(n) > 0);
    lastRecordedDay = i === -1 ? null : recent[i];
  } catch (e) { storeOk = false; }
  // 공개 사이트의 공지 API가 응답하는지(공개 주소 기준)
  const origin = (process.env.PUBLIC_SITE_ORIGIN || 'https://teacher-care.vercel.app').replace(/\/+$/, '');
  // 공개 홈페이지(첫 화면)·공지 API·수집 API를 함께 확인해요. 수집 API는 GET에 405로 답하면 살아 있는 거예요(아무것도 세지 않아요)
  const [home, notices, collect] = await Promise.all([probe(origin + '/'), probe(origin + '/api/notices'), probe(origin + '/api/collect')]);
  let assetVersion = null;
  if (home.res && home.status === 200) {
    try { assetVersion = ((await home.res.text()).match(/<meta name="asset-version" content="([^"]+)">/) || [])[1] || null; } catch (e) { assetVersion = null; }
  }
  let nj = null;
  if (notices.res) { try { nj = await notices.res.json(); } catch (e) { nj = null; } }
  const publicApi = { origin, ok: notices.status === 200 && !!nj && nj.ok === true, count: nj && Array.isArray(nj.notices) ? nj.notices.length : null, status: notices.status, ms: notices.ms };
  const publicSite = { ok: home.status === 200, status: home.status, ms: home.ms, assetVersion };
  const collectApi = { ok: collect.status === 405, status: collect.status, ms: collect.ms };
  reply(res, 200, {
    namespace: namespace(), store: { ok: storeOk, latencyMs: latency }, since, todayEvents, lastRecordedDay, publicApi, publicSite, collectApi,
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
  return handle(req, res);
};

async function handle(req, res) {
  if (req.method !== 'GET') { reply(res, 405, { error: 'method_not_allowed' }, { Allow: 'GET' }); return; }
  const g = await guard(req, res);
  if (!g) return;
  const q = query(req);
  if (q.get('status')) { await status(g, res); return; }

  const today = kstDate();
  const w = rangeOf(q, today);
  try {
    if (w.all) w.from = (await g.kv.cmd('GET', key('st', 'since'))) || today;
    const evSince = (await g.kv.cmd('GET', key('st', 'evsince'))) || null;
    const cur = await ST.readRange(g.kv, { from: w.from, to: w.to, today, daily: q.get('daily') === '1' });
    if (cur.pending) {
      reply(res, 202, { pending: cur.pending, from: w.from, to: w.to, message: `오래된 기간의 월별 요약을 만드는 중이에요(${cur.pending}개월 남음).` });
      return;
    }
    let mode = ['prev', 'yoy', 'custom'].includes(q.get('compare')) ? q.get('compare') : null;
    const cfQ = q.get('cfrom'); const ctQ = q.get('cto');
    if (mode === 'custom' && !(ST.validDate(cfQ) && ST.validDate(ctQ) && cfQ <= ctQ && ctQ <= today && cfQ >= EARLIEST)) {
      reply(res, 400, { error: 'bad_compare', message: '비교 기간이 올바르지 않아요(시작 ≤ 끝 ≤ 오늘).' });
      return;
    }
    let cmp = null;
    if (mode) {
      const len = ST.daysBetween(w.from, w.to);
      const cf = mode === 'custom' ? cfQ : mode === 'prev' ? ST.shift(w.from, -len) : yearAgo(w.from);
      const ct = mode === 'custom' ? ctQ : mode === 'prev' ? ST.shift(w.from, -1) : yearAgo(w.to);
      const prev = cf < EARLIEST ? { fields: {}, since: cur.since } : await ST.readRange(g.kv, { from: cf, to: ct, today, daily: false });
      if (prev.pending) { reply(res, 202, { pending: prev.pending, message: `비교 기간의 월별 요약을 만드는 중이에요(${prev.pending}개월 남음).` }); return; }
      // 비교 기간이 수집 시작 전이면 ‘비교할 데이터 없음’(0과 다르게)
      const hasData = !!cur.since && cur.since <= ct;
      cmp = { mode, from: cf, to: ct, b: breakdown(prev.fields), hasData, partial: hasData && cur.since > cf, days: ST.daysBetween(cf, ct) };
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
      compare: cmp ? { mode: cmp.mode, from: cmp.from, to: cmp.to, days: cmp.days, span: cur.span, hasData: cmp.hasData, partial: cmp.partial, totals: cmp.hasData ? cmp.b.totals : null } : null,
      trending: P && !cmp.partial ? trending(flatItems(b.items), flatItems(P.items), (k, id) => (C[k] && C[k][id]) || id) : null,
      events: eventsView(b, P, cur.span, evSince, C)
    });
  } catch (e) {
    reply(res, 503, { error: 'store_error', message: '저장소에서 통계를 읽지 못했어요. 잠시 뒤 다시 시도해 주세요.' });
  }
}

module.exports.eventsView = eventsView;
module.exports.breakdown = breakdown;
module.exports.maskSeries = maskSeries;
