// 이용 통계 수집 API — POST /api/collect (stats.js가 navigator.sendBeacon으로 보내요)
// 받는 값은 정해진 목록 안의 화면·지역·항목 id와 기기 종류·유입 경로 범주, ‘오늘 첫 방문’ 여부뿐이에요.
// IP·브라우저 정보·쿠키·전체 주소·검색어는 저장하지 않고, 날짜별(KST) 건수만 더해요.
// 날짜별 집계는 영구 보존해요: 만료 시간(EXPIRE)을 걸지 않아요(2026-12-16부터. 그 전에 걸린 만료는 운영자 화면 ‘데이터 관리 → 보존 점검’이 풀어요).
// 형식이 하나라도 맞지 않으면 아무것도 세지 않아요. 검토용 미리보기·로컬은 운영 통계와 다른 칸(dev)에 쌓여요.
'use strict';

const { kvFromEnv } = require('./_lib/shared/redis');
const { key, kstDate } = require('./_lib/shared/env');
const { send, readJson, header, sameOrigin } = require('./_lib/shared/http');
const S = require('./_lib/shared/stats-schema');

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pingdom|monitor|preview|facebookexternalhit|scrapy|curl|wget|python|httpclient/i;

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
  return null;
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
  const kv = kvFromEnv();
  if (!kv) { send(res, 204, null, noStore); return; }
  const today = kstDate();
  const day = key('st', S.dayKey(today));
  const cmds = fields.map(f => ['HINCRBY', day, f, 1]);
  // 수집 시작일은 방문(세션) 이벤트 때만 맞춰요(명령 수 절약). 날짜별 해시에는 만료 시간을 걸지 않아요(영구 보존)
  if (value.t === 'ss') cmds.push(['SET', key('st', 'since'), today, 'NX']);
  try { await kv.pipeline(cmds); } catch (e) { /* 통계는 잃어도 화면에는 영향이 없어요 */ }
  send(res, 204, null, noStore);
};

module.exports.fieldsOf = fieldsOf;
