// 이용 통계 장기 보존·조회(운영자 API 전용)
// 원본은 언제나 날짜별 해시 tc:{ns}:st:YYYYMMDD 예요(영구 보존, 만료 없음). 여기 있는 월별·연도별 요약은
// 오래된 기간을 빠르게 읽으려고 날짜별 해시에서 계산해 둔 ‘사본’이고, 언제든 지우고 다시 만들 수 있어요.
//   tc:{ns}:sm:YYYYMM   지난달까지의 월 요약(이번 달은 만들지 않아요 — 아직 바뀌는 중이라)
//   tc:{ns}:sy:YYYY     지난해까지의 연 요약(그해 12개월 요약에서 계산)
//   요약 해시 필드: 원본 필드 합계(pv|… it|… ss|… uv|… 그리고 앞으로 생길 같은 모양의 필드)
//                  d|DD(월 요약: 그날 합계) · m|MM(연 요약: 그달 합계) · w|0~6(요일 합계, 0=일요일)
//                  — 합계 값은 ‘방문자,방문,화면 조회,항목 조회’ 네 숫자를 쉼표로 이은 글자
//                  _v 요약 형식 · _n 기록 있는 날 수 · _f 원본 필드 수 · _chk 원본 필드 값의 합(검증용) · _at 만든 시각
// 중복 집계 방지: 요약은 늘 원본에서 ‘처음부터 다시 계산해 덮어써요’(더하기가 아니에요). 몇 번을 다시 만들어도 같아요.
// 정합성: 읽을 때 _v와 _chk(원본 필드 합)가 맞지 않으면 그 요약은 버리고 원본에서 다시 만들어요.
'use strict';

const { key } = require('./shared/env');
const { hashToObject } = require('./shared/redis');
const SS = require('./shared/stats-schema');

const ROLLUP_V = 1;
const DAY_MS = 86400000;
const MAX_BUILDS = 36;           // 요청 한 번에 새로 만드는 월 요약 수(많으면 나눠서: pending)
const CHUNK = 100;               // 파이프라인 한 번에 보내는 명령 수(응답이 커지지 않게)
const CHUNK_BYTES = 256 * 1024;  // 파이프라인 한 번에 보내는 요청 크기(쓰기 묶음이 커지지 않게)
const DAILY_LIMIT = 400;         // 이 일수까지는 날짜별 줄을 돌려줘요(더 길면 월별)
const RAW = SS.RAW_FIELD;

const pad = n => String(n).padStart(2, '0');
function shift(date, n) { return new Date(Date.parse(date + 'T00:00:00Z') + n * DAY_MS).toISOString().slice(0, 10); }
function validDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') && Number.isFinite(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s; }
function daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY_MS) + 1; }
const ymOf = date => date.slice(0, 7);
function monthDays(ym) {
  const [y, m] = ym.split('-').map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${ym}-${pad(i + 1)}`);
}
function nextMonth(ym) { const [y, m] = ym.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; }
function monthsBetween(a, b) { const out = []; for (let m = a; m <= b; m = nextMonth(m)) out.push(m); return out; }
function weekday(date) { return new Date(date + 'T00:00:00Z').getUTCDay(); }

const dayKey = date => key('st', SS.dayKey(date));
const monthKey = ym => key('sm', ym.replace('-', ''));
const yearKey = y => key('sy', String(y));

const ZERO = () => ({ visitors: 0, visits: 0, pageviews: 0, itemViews: 0 });
const METRICS = ['visitors', 'visits', 'pageviews', 'itemViews'];
function addT(a, b) { const o = a ? { ...a } : ZERO(); METRICS.forEach(k => { o[k] += (b && b[k]) || 0; }); return o; }
const encT = t => METRICS.map(k => t[k] || 0).join(',');
function decT(s) { const a = String(s || '').split(',').map(Number); const o = ZERO(); METRICS.forEach((k, i) => { o[k] = Number.isFinite(a[i]) ? a[i] : 0; }); return o; }

// 원본 필드(값이 0 이상 정수)만 골라요
function rawEntries(h) {
  return Object.entries(h || {}).filter(([f, v]) => RAW.test(f) && /^\d{1,15}$/.test(String(v)));
}
// 원본 필드 → 네 가지 합계
function totalsOf(h) {
  const t = ZERO();
  for (const [f, v] of rawEntries(h)) {
    const x = SS.parseField(f);
    if (!x) continue;
    const n = Number(v);
    if (x.t === 'uv') t.visitors += n; else if (x.t === 'ss') t.visits += n; else if (x.t === 'pv') t.pageviews += n; else if (x.t === 'it') t.itemViews += n;
  }
  return t;
}
function checksum(h) { return rawEntries(h).reduce((s, [, v]) => s + Number(v), 0); }
function validRollup(h) {
  if (!h || Number(h._v) !== ROLLUP_V || h._chk === undefined) return false;
  for (const [f, v] of Object.entries(h)) if (RAW.test(f) && !/^\d{1,15}$/.test(String(v))) return false;
  return String(checksum(h)) === String(h._chk);
}

async function pipe(kv, cmds) {
  const out = [];
  let batch = []; let bytes = 0;
  const flush = async () => { if (batch.length) out.push(...await kv.pipeline(batch)); batch = []; bytes = 0; };
  for (const c of cmds) {
    const size = c.reduce((a, x) => a + String(x).length + 4, 0);
    if (batch.length && (batch.length >= CHUNK || bytes + size > CHUNK_BYTES)) await flush();
    batch.push(c); bytes += size;
  }
  await flush();
  return out;
}
async function hgetallMany(kv, keys) { return (await pipe(kv, keys.map(k => ['HGETALL', k]))).map(hashToObject); }

// ── 요약 만들기(원본에서 처음부터 계산 → 덮어쓰기) ──
function computeMonth(ym, raws, dates) {
  const out = {}; const w = {}; let n = 0; let f = 0; let chk = 0;
  raws.forEach((raw, i) => {
    const ents = rawEntries(raw);
    if (!ents.length) return;
    n++; f += ents.length;
    for (const [k, v] of ents) { out[k] = (out[k] || 0) + Number(v); chk += Number(v); }
    const t = totalsOf(raw);
    out['d|' + dates[i].slice(8)] = encT(t);
    const wd = weekday(dates[i]);
    w[wd] = addT(w[wd], t);
  });
  for (const [wd, t] of Object.entries(w)) out['w|' + wd] = encT(t);
  Object.assign(out, { _v: ROLLUP_V, _n: n, _f: f, _chk: chk });
  return out;
}
function computeYear(months) { // months: [{ ym, h }]
  const out = {}; const w = {}; let n = 0; let f = 0; let chk = 0;
  for (const { ym, h } of months) {
    const ents = rawEntries(h);
    for (const [k, v] of ents) { out[k] = (out[k] || 0) + Number(v); chk += Number(v); }
    n += Number(h._n) || 0; f += Number(h._f) || 0;
    if (ents.length) out['m|' + ym.slice(5)] = encT(totalsOf(h));
    for (const [k, v] of Object.entries(h)) if (/^w\|[0-6]$/.test(k)) w[k] = addT(w[k], decT(v));
  }
  for (const [k, t] of Object.entries(w)) out[k] = encT(t);
  Object.assign(out, { _v: ROLLUP_V, _n: n, _f: f, _chk: chk });
  return out;
}
async function writeRollup(kv, k, h) {
  const fields = Object.entries({ ...h, _at: new Date().toISOString() }).flat().map(String);
  await kv.pipeline([['DEL', k], ['HSET', k, ...fields]]);
  return Object.fromEntries(Object.entries({ ...h }).map(([a, b]) => [a, String(b)]));
}
// 수집 시작일 앞 날짜는 읽지 않아요(기록이 있을 수 없어요)
async function buildMonth(kv, ym, since) {
  const dates = monthDays(ym).filter(d => d >= since);
  const raws = dates.length ? await hgetallMany(kv, dates.map(dayKey)) : [];
  return writeRollup(kv, monthKey(ym), computeMonth(ym, raws, dates));
}

// 이 기간에 쓰일 월·연 요약을 준비해요. 없거나 맞지 않는 것은 원본에서 다시 만들어요(한 번에 MAX_BUILDS개까지)
async function ensureRollups(kv, { months, years, since, budget }) {
  const state = { built: 0, pending: 0, sm: {}, sy: {} };
  const smNeeded = new Set(months);
  years.forEach(y => monthsBetween(`${y}-01`, `${y}-12`).filter(m => m >= ymOf(since)).forEach(m => smNeeded.add(m)));
  const yKeys = years.map(yearKey);
  const yRaw = yKeys.length ? await hgetallMany(kv, yKeys) : [];
  const yearsToBuild = [];
  years.forEach((y, i) => { if (validRollup(yRaw[i])) state.sy[y] = yRaw[i]; else yearsToBuild.push(y); });
  // 연 요약이 맞으면 그해 월 요약은 읽지 않아도 돼요(조회 기간의 월은 빼고)
  const smList = [...smNeeded].filter(m => months.includes(m) || yearsToBuild.includes(m.slice(0, 4))).sort();
  const smRaw = smList.length ? await hgetallMany(kv, smList.map(monthKey)) : [];
  const toBuild = [];
  smList.forEach((m, i) => { if (validRollup(smRaw[i])) state.sm[m] = smRaw[i]; else toBuild.push(m); });
  let left = budget === undefined ? MAX_BUILDS : budget;
  for (const m of toBuild) {
    if (left <= 0) { state.pending++; continue; }
    state.sm[m] = await buildMonth(kv, m, since);
    state.built++; left--;
  }
  for (const y of yearsToBuild) {
    const ms = monthsBetween(`${y}-01`, `${y}-12`).filter(m => m >= ymOf(since));
    if (ms.some(m => !state.sm[m])) { state.pending++; continue; }
    state.sy[y] = await writeRollup(kv, yearKey(y), computeYear(ms.map(m => ({ ym: m, h: state.sm[m] }))));
  }
  return state;
}

// ── 기간 읽기 ──
// from~to(한국 날짜)를 ‘지난해 전체 → 연 요약, 지난달 전체 → 월 요약, 나머지 → 날짜별 원본’으로 나눠 읽어요.
// 돌려주는 값: fields(원본 필드 합계) · days(날짜별 줄, 400일 이하이거나 daily 요청일 때) · months · years · weekdays
async function readRange(kv, { from, to, today, daily }) {
  const since = (await kv.cmd('GET', key('st', 'since'))) || null;
  const span = daysBetween(from, to);
  const wantDays = !!daily || span <= DAILY_LIMIT;
  const base = { from, to, since, span, granularity: wantDays ? 'day' : 'month', pending: 0, built: 0, fieldCount: 0, recordedDays: 0, rollups: { months: 0, years: 0 } };
  const nullDays = () => wantDays ? Array.from({ length: span }, (_, i) => ({ date: shift(from, i), visitors: null, visits: null, pageviews: null, itemViews: null })) : null;
  if (!since || since > to) return { ...base, fields: {}, days: nullDays(), months: [], years: [], weekdays: weekdayRows({}, from, to, since) };

  const lo = from > since ? from : since;      // 실제로 기록이 있을 수 있는 첫날
  // 요약은 ‘끝난’ 달·해만 써요. 자정 무렵 늦게 도착한 기록까지 담기도록 하루 늦게 끝난 것으로 봐요
  const closedYM = ymOf(shift(today, -1));
  const closedY = closedYM.slice(0, 4);
  const curYM = ymOf(today);
  const curY = today.slice(0, 4);
  const covers = (start, end) => (from <= start || from <= since) && end <= to; // 기간이 그 구간 전체를 덮는지(수집 전 날짜는 비어 있어 괜찮아요)
  const yearsUse = [];
  if (!wantDays) {
    for (let y = Number(lo.slice(0, 4)); y < Number(closedY) && String(y) <= to.slice(0, 4); y++) {
      if (covers(`${y}-01-01`, `${y}-12-31`)) yearsUse.push(String(y));
    }
  }
  const monthsUse = []; const dayDates = [];
  for (const ym of monthsBetween(ymOf(lo), ymOf(to))) {
    if (yearsUse.includes(ym.slice(0, 4))) continue;
    const md = monthDays(ym);
    if (ym < closedYM && covers(md[0], md[md.length - 1])) monthsUse.push(ym);
    else md.filter(d => d >= lo && d <= to).forEach(d => dayDates.push(d));
  }

  const roll = await ensureRollups(kv, { months: monthsUse, years: yearsUse, since });
  if (roll.pending) return { ...base, pending: roll.pending, built: roll.built };
  const dayRaw = dayDates.length ? await hgetallMany(kv, dayDates.map(dayKey)) : [];

  const fields = {};
  const addFields = h => { for (const [f, v] of rawEntries(h)) fields[f] = (fields[f] || 0) + Number(v); };
  const byDate = {}; const byMonth = {}; const wd = {};
  let fieldCount = 0; let recordedDays = 0;
  dayDates.forEach((d, i) => {
    const h = dayRaw[i];
    const ents = rawEntries(h);
    fieldCount += ents.length;
    if (ents.length) recordedDays++;
    addFields(h);
    const t = totalsOf(h);
    byDate[d] = { t, has: ents.length > 0 };
    byMonth[ymOf(d)] = addT(byMonth[ymOf(d)], t);
    if (ents.length) wd[weekday(d)] = addT(wd[weekday(d)], t);
  });
  for (const ym of monthsUse) {
    const h = roll.sm[ym];
    addFields(h);
    fieldCount += Number(h._f) || 0;
    recordedDays += Number(h._n) || 0;
    byMonth[ym] = addT(byMonth[ym], totalsOf(h));
    for (const [k, v] of Object.entries(h)) {
      if (/^d\|\d{2}$/.test(k)) byDate[`${ym}-${k.slice(2)}`] = { t: decT(v), has: true };
      else if (/^w\|[0-6]$/.test(k)) wd[k.slice(2)] = addT(wd[k.slice(2)], decT(v));
    }
  }
  for (const y of yearsUse) {
    const h = roll.sy[y];
    addFields(h);
    fieldCount += Number(h._f) || 0;
    recordedDays += Number(h._n) || 0;
    for (const [k, v] of Object.entries(h)) {
      if (/^m\|\d{2}$/.test(k)) byMonth[`${y}-${k.slice(2)}`] = addT(byMonth[`${y}-${k.slice(2)}`], decT(v));
      else if (/^w\|[0-6]$/.test(k)) wd[k.slice(2)] = addT(wd[k.slice(2)], decT(v));
    }
  }

  const days = wantDays ? Array.from({ length: span }, (_, i) => {
    const date = shift(from, i);
    if (date < since) return { date, visitors: null, visits: null, pageviews: null, itemViews: null };
    const r = byDate[date];
    return { date, ...(r ? r.t : ZERO()) };
  }) : null;
  const months = monthsBetween(ymOf(from), ymOf(to)).map(ym => {
    const md = monthDays(ym);
    const partial = md[0] < from || md[md.length - 1] > to || ym === curYM;
    if (md[md.length - 1] < since) return { month: ym, visitors: null, visits: null, pageviews: null, itemViews: null, partial };
    return { month: ym, ...(byMonth[ym] || ZERO()), partial };
  });
  const yearMap = {};
  months.forEach(m => {
    const y = m.month.slice(0, 4);
    if (!yearMap[y]) yearMap[y] = { year: y, visitors: null, visits: null, pageviews: null, itemViews: null, partial: false };
    if (m.visitors !== null) METRICS.forEach(k => { yearMap[y][k] = (yearMap[y][k] || 0) + m[k]; });
    if (m.partial || m.visitors === null) yearMap[y].partial = true;
  });
  Object.values(yearMap).forEach(y => {
    const ys = `${y.year}-01-01`; const ye = `${y.year}-12-31`;
    y.partial = !(ys >= from || from <= since) || ye > to || y.year === curY;
  });
  return {
    ...base, fields, days, months, years: Object.values(yearMap), weekdays: weekdayRows(wd, from, to, since),
    built: roll.built, fieldCount, recordedDays, rollups: { months: monthsUse.length, years: yearsUse.length }
  };
}

// 요일별: 합계 + 그 요일이 기간 안에 며칠 있었는지(수집 시작일부터) → 하루 평균
function weekdayRows(wd, from, to, since) {
  const lo = since && since > from ? since : from;
  const count = [0, 0, 0, 0, 0, 0, 0];
  if (since && lo <= to) {
    const n = daysBetween(lo, to);
    const w0 = weekday(lo);
    for (let i = 0; i < 7; i++) count[(w0 + i) % 7] = Math.floor(n / 7) + (i < n % 7 ? 1 : 0);
  }
  return [1, 2, 3, 4, 5, 6, 0].map(d => ({ weekday: d, days: count[d], ...(wd[d] || ZERO()) }));
}

// ── 보존 점검: 날짜별 해시·공지에 남은 만료 시간을 풀어요(값은 바꾸지 않아요) ──
// 만료 시간은 이전 버전(2026-12-16 전)이 ‘그날’ 해시에만 400일로 걸었어요. 그래서 살펴볼 날짜는
//   ① 401일 전 이후(그보다 오래된 키에 만료가 있었다면 이미 지워졌어요) ② 마지막으로 다 풀었던 날 이후(그 뒤로는 옛 코드가 다시 배포됐을 때만 생겨요)
async function persistAll(kv, { today, apply }) {
  const [sinceRaw, clearRaw] = await kv.pipeline([['GET', key('st', 'since')], ['GET', key('meta', 'ttlClearThrough')]]);
  const since = sinceRaw || null;
  const keys = [key('st', 'since'), key('notices'), key('notices', 'log'), key('notices', 'public'), key('notices', 'seeded'), key('data', 'log'), key('meta', 'lastBackup')];
  let start = null;
  if (since) {
    start = [since, shift(today, -401), validDate(clearRaw) ? clearRaw : '0000-00-00'].sort().pop();
    for (let d = start; d <= today; d = shift(d, 1)) keys.push(dayKey(d));
  }
  const ttls = await pipe(kv, keys.map(k => ['TTL', k]));
  const withTtl = keys.filter((k, i) => Number(ttls[i]) > 0);
  const existing = ttls.filter(t => Number(t) !== -2).length;
  let persisted = 0;
  let clear = !withTtl.length;
  if (apply && withTtl.length) {
    persisted = (await pipe(kv, withTtl.map(k => ['PERSIST', k]))).filter(x => Number(x) === 1).length;
    clear = (await pipe(kv, withTtl.map(k => ['TTL', k]))).every(t => Number(t) <= 0);
  }
  // 살펴본 범위에 만료가 하나도 없으면 오늘을 기록해 두고, 다음 점검은 오늘부터 살펴봐요(점검 비용이 날마다 늘지 않게)
  if (clear && since && clearRaw !== today) await kv.cmd('SET', key('meta', 'ttlClearThrough'), today);
  return { since, from: start, checked: keys.length, existing, withTtl: withTtl.length, persisted, samples: withTtl.slice(0, 5).map(k => k.replace(/^tc:[a-z]+:/, '')) };
}

// ── 요약 검증: 지난달까지의 월 요약과 지난해까지의 연 요약을 원본에서 다시 계산해 비교하고, 다르면 고쳐요 ──
async function verifyRollups(kv, { today, cursor, limit }) {
  const since = (await kv.cmd('GET', key('st', 'since'))) || null;
  const out = { since, checked: 0, ok: 0, rebuilt: 0, next: null, years: { checked: 0, ok: 0, rebuilt: 0 } };
  if (!since) return out;
  const closedYM = ymOf(shift(today, -1));
  const all = monthsBetween(ymOf(since), closedYM).filter(m => m < closedYM);
  const start = cursor && /^\d{4}-\d{2}$/.test(cursor) ? cursor : (all[0] || closedYM);
  const batch = all.filter(m => m >= start).slice(0, limit || 24);
  const stored = batch.length ? await hgetallMany(kv, batch.map(monthKey)) : [];
  for (let i = 0; i < batch.length; i++) {
    const m = batch[i];
    const dates = monthDays(m).filter(d => d >= since);
    const fresh = computeMonth(m, dates.length ? await hgetallMany(kv, dates.map(dayKey)) : [], dates);
    const same = validRollup(stored[i]) && sameRollup(stored[i], fresh);
    out.checked++;
    if (same) out.ok++; else { await writeRollup(kv, monthKey(m), fresh); out.rebuilt++; }
  }
  const rest = all.filter(m => m >= start).slice(batch.length);
  if (rest.length) { out.next = rest[0]; return out; }
  // 월 검증이 끝나면 연 요약도 맞춰요
  const years = [];
  for (let y = Number(since.slice(0, 4)); y < Number(closedYM.slice(0, 4)); y++) years.push(String(y));
  for (const y of years) {
    const ms = monthsBetween(`${y}-01`, `${y}-12`).filter(m => m >= ymOf(since));
    const mh = await hgetallMany(kv, ms.map(monthKey));
    const fresh = computeYear(ms.map((m, i) => ({ ym: m, h: mh[i] })));
    const cur = hashToObject(await kv.cmd('HGETALL', yearKey(y)));
    out.years.checked++;
    if (validRollup(cur) && sameRollup(cur, fresh)) out.years.ok++; else { await writeRollup(kv, yearKey(y), fresh); out.years.rebuilt++; }
  }
  return out;
}
function sameRollup(a, b) {
  const norm = h => JSON.stringify(Object.entries(h).filter(([k]) => k !== '_at').map(([k, v]) => [k, String(v)]).sort((x, y) => (x[0] < y[0] ? -1 : 1)));
  return norm(a) === norm(b);
}

// ── 백업: 날짜별 원본(그대로) ──
async function exportDays(kv, { from, to }) {
  const dates = [];
  for (let d = from; d <= to; d = shift(d, 1)) dates.push(d);
  const raws = dates.length ? await hgetallMany(kv, dates.map(dayKey)) : [];
  const days = {}; let fieldCount = 0;
  dates.forEach((d, i) => {
    const ents = Object.entries(raws[i]); // 원본 그대로(모르는 필드도 잃지 않게)
    if (!ents.length) return;
    days[SS.dayKey(d)] = Object.fromEntries(ents.map(([k, v]) => [k, /^\d{1,15}$/.test(String(v)) ? Number(v) : String(v)]));
    fieldCount += ents.length;
  });
  return { days, fieldCount };
}

// ── 복원(병합): 필드마다 ‘큰 값’을 남겨요 → 잃어버린 기록만 되살리고, 여러 번 해도 늘어나지 않아요 ──
// days: { YYYYMMDD: { field: count } } · apply=false면 바꾸지 않고 무엇이 바뀔지만 세요
async function mergeDays(kv, { days, today, apply }) {
  const report = { days: 0, newDays: 0, raised: 0, unchanged: 0, skippedFields: 0, rejectedDays: 0, earliest: null, months: new Set() };
  const entries = Object.entries(days || {}).filter(([d]) => {
    const ok = /^\d{8}$/.test(d) && validDate(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`) && `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` <= today;
    if (!ok) report.rejectedDays++;
    return ok;
  });
  if (!entries.length) return finishReport(report);
  const dates = entries.map(([d]) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`);
  const cur = await hgetallMany(kv, dates.map(dayKey));
  const cmds = [];
  entries.forEach(([, fields], i) => {
    const date = dates[i];
    const have = cur[i];
    const isNew = Object.keys(have).length === 0;
    let touched = false;
    const sets = [];
    for (const [f, v] of Object.entries(fields || {})) {
      if (!RAW.test(f) || !/^\d{1,15}$/.test(String(v))) { report.skippedFields++; continue; }
      const n = Number(v);
      const h = Number(have[f] || 0);
      if (n > h) { sets.push(f, String(n)); report.raised++; touched = true; } else report.unchanged++;
    }
    if (!touched) return;
    report.days++;
    if (isNew) report.newDays++;
    if (!report.earliest || date < report.earliest) report.earliest = date;
    report.months.add(ymOf(date));
    cmds.push(['HSET', dayKey(date), ...sets]);
  });
  if (apply && cmds.length) {
    await pipe(kv, cmds);
    // 수집 시작일은 더 이른 날로만 바꿔요
    const since = await kv.cmd('GET', key('st', 'since'));
    if (report.earliest && (!since || report.earliest < since)) await kv.cmd('SET', key('st', 'since'), report.earliest);
    // 바뀐 달·해의 요약은 지워요(다음에 읽을 때 원본에서 다시 만들어져요)
    const ms = [...report.months];
    const ys = [...new Set(ms.map(m => m.slice(0, 4)))];
    await kv.pipeline([...ms.map(m => ['DEL', monthKey(m)]), ...ys.map(y => ['DEL', yearKey(y)])]);
  }
  return finishReport(report);
}
function finishReport(r) { return { ...r, months: [...r.months].sort() }; }

module.exports = {
  ROLLUP_V, DAILY_LIMIT, shift, validDate, daysBetween, ymOf, monthDays, weekday, totalsOf, checksum, validRollup,
  dayKey, monthKey, yearKey, readRange, ensureRollups, persistAll, verifyRollups, exportDays, mergeDays, computeMonth, computeYear
};
