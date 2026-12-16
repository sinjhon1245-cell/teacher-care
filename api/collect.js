// 이용 통계 수집 API — POST /api/collect (stats.js가 navigator.sendBeacon으로 보내요)
// 받는 값은 정해진 목록 안의 화면·지역·항목 id와 기기 종류·유입 경로 범주, ‘오늘 첫 방문’ 여부뿐이에요.
// IP·브라우저 정보·쿠키·전체 주소·검색어는 저장하지 않고, 날짜별(KST) 건수만 더해요.
// 날짜별 집계는 영구 보존해요: 만료 시간(EXPIRE)을 걸지 않아요(2026-12-16부터. 그 전에 걸린 만료는 운영자 화면 ‘데이터 관리 → 보존 점검’이 풀어요).
// 형식이 하나라도 맞지 않으면 아무것도 세지 않아요. 검토용 미리보기·로컬은 운영 통계와 다른 칸(dev)에 쌓여요.
// 형식 2 이벤트(검색·필터·외부 연결·인쇄·링크 복사·공지 반응·방문 시각)는 켜기 스위치가 있어요:
//   운영(prod)은 환경 변수 STATS_EVENTS_V2=on일 때만 세요(운영자 승인 뒤 켜요). 시험(dev)은 늘 세요(운영 데이터와 분리).
//   꺼져 있으면 204로 답하고 아무것도 세지 않아요 — 공개 화면은 늘 같은 값을 보내요.
'use strict';

const { kvFromEnv } = require('./_lib/shared/redis');
const { key, kstDate, namespace } = require('./_lib/shared/env');
const { send, readJson, header, sameOrigin } = require('./_lib/shared/http');
const S = require('./_lib/shared/stats-schema');

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pingdom|monitor|preview|facebookexternalhit|scrapy|curl|wget|python|httpclient/i;

function eventsOn() { return namespace() === 'dev' || process.env.STATS_EVENTS_V2 === 'on'; }

// 한국 시간 시(00~23)
function kstHour(ms = Date.now()) { return new Date(ms + 9 * 3600 * 1000).toISOString().slice(11, 13); }

const only = (b, allowed) => Object.keys(b).every(k => allowed.includes(k));
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

// 형식 2 이벤트 → 더할 필드(잘못되면 null). 공지 id는 형식만 여기서 보고, 실제 공개 중인지는 handler가 저장소에서 확인해요
function eventFields(b) {
  if (b.t === 'sr') {
    if (!only(b, ['t', 'b', 'n']) || !S.SEARCH_BOXES.includes(b.b) || !S.SEARCH_BUCKETS.includes(b.n)) return null;
    return [`sr|${b.b}|${b.n}`];
  }
  if (b.t === 'fl') {
    if (!only(b, ['t', 'g', 'o']) || !isInt(b.g, 1, 40) || !isInt(b.o, 1, 60) || !S.validFilter(`g${b.g}`, `o${b.o}`)) return null;
    return [`fl|g${b.g}|o${b.o}`];
  }
  if (b.t === 'ol') {
    if (!only(b, ['t', 'k', 'r']) || !S.OUTBOUND.includes(b.k)) return null;
    // 지역은 종류와 겹치지 않게 따로 세요. 지역 값이 없거나 목록 밖이면 종류만 세요
    return typeof b.r === 'string' && S.validRegion(b.r) ? [`ol|${b.k}`, `oa|${b.r}`] : (b.r === undefined || b.r === '-' ? [`ol|${b.k}`] : null);
  }
  if (b.t === 'ux') {
    if (!only(b, ['t', 'a', 'p']) || !S.UX_ACTS.includes(b.a) || !S.validPage(b.p) || b.p === 'landing') return null;
    return [`ux|${b.a}|${b.p}`];
  }
  if (b.t === 'nt') {
    if (!only(b, ['t', 'id', 'a']) || typeof b.id !== 'string' || !S.NOTICE_ID.test(b.id) || !S.NOTICE_ACTS.includes(b.a)) return null;
    return [`nt|${b.id}|${b.a}`];
  }
  return null;
}
const EVENT_TYPES = ['sr', 'fl', 'ol', 'ux', 'nt'];

// 요청 본문 → 더할 필드 목록(잘못된 값이면 null)
function fieldsOf(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const keys = Object.keys(b);
  if (b.t === 'pv') {
    if (keys.some(k => !['t', 'p', 'r'].includes(k))) return null;
    const region = b.p === 'landing' ? '-' : b.r;
    if (!S.validPage(b.p) || !(region === '-' || S.validRegion(region))) return null;
    return [`pv|${b.p}|${region}`];
  }
  if (b.t === 'it') {
    if (keys.some(k => !['t', 'k', 'id'].includes(k))) return null;
    return S.validItem(b.k, String(b.id)) ? [`it|${b.k}|${b.id}`] : null;
  }
  if (b.t === 'ss') {
    if (keys.some(k => !['t', 'd', 'f', 'n'].includes(k))) return null;
    if (!S.DEVICES.includes(b.d) || !S.REFERRERS.includes(b.f) || ![0, 1].includes(b.n)) return null;
    return b.n ? [`ss|${b.d}|${b.f}`, `uv|${b.d}`] : [`ss|${b.d}|${b.f}`];
  }
  if (EVENT_TYPES.includes(b.t)) return eventFields(b);
  return null;
}

// 공지 반응은 지금 공개 묶음에 있는 공지 id만 세요(엉뚱한 id가 칸을 늘리지 않게)
async function noticePublished(kv, id) {
  const raw = await kv.cmd('GET', key('notices', 'public'));
  let list = [];
  try { list = raw ? JSON.parse(raw) : []; } catch (e) { list = []; }
  return Array.isArray(list) && list.some(n => n && n.id === id);
}

module.exports = async function handler(req, res) {
  const noStore = { 'Cache-Control': 'no-store' };
  if (req.method !== 'POST') { send(res, 405, { error: 'method_not_allowed' }, { ...noStore, Allow: 'POST' }); return; }
  // 다른 사이트에서 보낸 요청·로봇은 세지 않아요(응답은 똑같이 204)
  if (!sameOrigin(req) || BOT.test(header(req, 'user-agent'))) { send(res, 204, null, noStore); return; }
  const type = header(req, 'content-type').split(';')[0].trim().toLowerCase();
  if (type !== 'text/plain' && type !== 'application/json') { send(res, 415, { error: 'unsupported_media_type' }, noStore); return; }
  const { value, error } = await readJson(req, 512);
  const fields = error ? null : fieldsOf(value);
  if (!fields) { send(res, 400, { error: 'bad_request' }, noStore); return; }
  const on = eventsOn();
  if (EVENT_TYPES.includes(value.t) && !on) { send(res, 204, null, noStore); return; }
  const kv = kvFromEnv();
  if (!kv) { send(res, 204, null, noStore); return; }
  const now = Date.now();
  const today = kstDate(now);
  const day = key('st', S.dayKey(today));
  try {
    if (value.t === 'nt' && !(await noticePublished(kv, value.id))) { send(res, 204, null, noStore); return; }
  } catch (e) { send(res, 204, null, noStore); return; }
  // 방문 시각(시)은 서버가 세요. 형식 2가 켜져 있을 때만
  if (value.t === 'ss' && on) fields.push(`hr|${kstHour(now)}`);
  const cmds = fields.map(f => ['HINCRBY', day, f, 1]);
  // 수집 시작일은 방문(세션) 이벤트 때만 맞춰요(명령 수 절약). 날짜별 해시에는 만료 시간을 걸지 않아요(영구 보존)
  if (value.t === 'ss') cmds.push(['SET', key('st', 'since'), today, 'NX']);
  // 형식 2 수집 시작일(운영자 화면이 ‘이날부터 모은 값’으로 안내해요)
  if (value.t === 'ss' && on) cmds.push(['SET', key('st', 'evsince'), today, 'NX']);
  try { await kv.pipeline(cmds); } catch (e) { /* 통계는 잃어도 화면에는 영향이 없어요 */ }
  send(res, 204, null, noStore);
};

module.exports.fieldsOf = fieldsOf;
module.exports.eventsOn = eventsOn;
module.exports.kstHour = kstHour;
