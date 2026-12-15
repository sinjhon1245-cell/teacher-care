// 운영자 이용 통계 API — /api/stats (로그인 필요)
//   GET ?from=YYYY-MM-DD&to=YYYY-MM-DD   (한국 날짜, 기본 최근 30일, 최대 366일)
//   GET ?status=1                        수집 상태·저장소·공개 공지 API 연결 확인
// 기준
//   방문자 = 그날 처음 온 기기 수(기기에 남긴 날짜로 판단). 여러 날을 더하면 ‘일별 방문자 합계’(같은 기기가 이틀 오면 2)
//   방문   = 탭을 연 횟수(세션) · 조회 = 화면을 본 횟수 · 항목 조회 = 제도·상황 등을 펼친 횟수
//   지역   = 이용자가 사이트에서 고른 지역(접속 위치 아님)
//   수집 시작일 이전 날짜는 0이 아니라 ‘데이터 없음’(null)으로 돌려줘요
//   항목·지역별 순위는 5회 미만이면 이름과 건수를 숨기고 ‘5회 미만 n개’로 묶어요(소수 이용 행동이 드러나지 않게)
'use strict';

const { query } = require('./_lib/shared/http');
const { key, kstDate, namespace } = require('./_lib/shared/env');
const { hashToObject } = require('./_lib/shared/redis');
const { guard, reply } = require('./_lib/guard');
const SS = require('./_lib/shared/stats-schema');

const K_MIN = 5;
const DAY_MS = 86400000;

function shift(date, days) { return new Date(Date.parse(date + 'T00:00:00Z') + days * DAY_MS).toISOString().slice(0, 10); }
function validDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') && Number.isFinite(Date.parse(s + 'T00:00:00Z')); }

function ranked(map, labelOf, suppress) {
  const rows = Object.entries(map).map(([id, count]) => ({ id, label: labelOf(id), count })).sort((a, b) => b.count - a.count);
  if (!suppress) return { rows, hidden: { items: 0, count: 0 } };
  const shown = rows.filter(r => r.count >= K_MIN);
  const small = rows.filter(r => r.count < K_MIN);
  return { rows: shown, hidden: { items: small.length, count: small.reduce((s, r) => s + r.count, 0) } };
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
    retentionDays: SS.RETENTION_DAYS, generatedAt: new Date().toISOString()
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') { reply(res, 405, { error: 'method_not_allowed' }, { Allow: 'GET' }); return; }
  const g = await guard(req, res);
  if (!g) return;
  const q = query(req);
  if (q.get('status')) { await status(g, res); return; }

  const today = kstDate();
  const to = validDate(q.get('to')) && q.get('to') <= today ? q.get('to') : today;
  let from = validDate(q.get('from')) ? q.get('from') : shift(to, -29);
  if (from > to) from = to;
  if ((Date.parse(to) - Date.parse(from)) / DAY_MS > 365) from = shift(to, -365);
  const dates = [];
  for (let d = from; d <= to; d = shift(d, 1)) dates.push(d);

  let since; let raws;
  try {
    const out = await g.kv.pipeline([['GET', key('st', 'since')], ...dates.map(d => ['HGETALL', key('st', SS.dayKey(d))])]);
    since = out[0] || null;
    raws = out.slice(1).map(hashToObject);
  } catch (e) {
    reply(res, 503, { error: 'store_error', message: '저장소에서 통계를 읽지 못했어요. 잠시 뒤 다시 시도해 주세요.' });
    return;
  }

  const pages = {}; const regions = {}; const items = {}; const devVisits = {}; const devVisitors = {}; const refs = {};
  SS.ITEM_KINDS.forEach(k => { items[k] = {}; });
  const days = dates.map((date, i) => {
    const before = !since || date < since;
    const row = { date, visitors: 0, visits: 0, pageviews: 0, itemViews: 0 };
    for (const [field, v] of Object.entries(raws[i])) {
      const n = Number(v) || 0;
      const f = SS.parseField(field);
      if (!f) continue;
      if (f.t === 'pv') {
        row.pageviews += n;
        pages[f.page] = (pages[f.page] || 0) + n;
        if (f.region !== '-') regions[f.region] = (regions[f.region] || 0) + n;
      } else if (f.t === 'it') {
        row.itemViews += n;
        items[f.kind][f.id] = (items[f.kind][f.id] || 0) + n;
      } else if (f.t === 'ss') {
        row.visits += n;
        devVisits[f.device] = (devVisits[f.device] || 0) + n;
        refs[f.ref] = (refs[f.ref] || 0) + n;
      } else if (f.t === 'uv') {
        row.visitors += n;
        devVisitors[f.device] = (devVisitors[f.device] || 0) + n;
      }
    }
    // 수집 시작 전 날짜는 ‘데이터 없음’
    if (before && !row.visitors && !row.visits && !row.pageviews && !row.itemViews) return { date, visitors: null, visits: null, pageviews: null, itemViews: null };
    return row;
  });

  const sum = k => days.reduce((s, d) => s + (d[k] || 0), 0);
  const C = SS.CATALOG;
  reply(res, 200, {
    tz: 'Asia/Seoul', from, to, since, generatedAt: new Date().toISOString(), threshold: K_MIN,
    totals: { visitorsDailySum: sum('visitors'), visits: sum('visits'), pageviews: sum('pageviews'), itemViews: sum('itemViews') },
    days,
    pages: ranked(pages, id => C.pages[id] || id, false),
    regions: ranked(regions, id => C.regions[id] || id, true),
    items: Object.fromEntries(SS.ITEM_KINDS.map(k => [k, ranked(items[k], id => (C[k] && C[k][id]) || id, true)])),
    devices: { visits: devVisits, visitors: devVisitors, labels: SS.LABELS.devices },
    referrers: ranked(refs, id => SS.LABELS.referrers[id] || id, false),
    kindLabels: SS.LABELS.kinds
  });
};
