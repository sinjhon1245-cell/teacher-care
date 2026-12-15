// 공개 공지 읽기 API — GET /api/notices
// 운영자 화면에서 ‘게시’한 공지 가운데 지금 공개할 것만, 공개용 칸만 돌려줘요.
// 초안·예약 전·중지·종료·보관 공지와 수정 이력·작성 기록은 저장소의 공개 묶음에 들어가지도, 이 응답에 나오지도 않아요.
// 게시 기간은 요청 시각으로 판정해요(예약 게시용 스케줄러 없음). CDN이 잠깐(30초) 보관해 저장소 읽기를 줄여요.
// 저장소가 없거나 느리면 빈 목록을 돌려줘요. 공개 화면은 이 응답을 기다리지 않아요(notice.js).
'use strict';

const { kvFromEnv } = require('./_lib/shared/redis');
const { key } = require('./_lib/shared/env');
const { publicView } = require('./_lib/shared/notice-shared');
const { send } = require('./_lib/shared/http');

// 브라우저는 매번 새로 묻고(Cache-Control), Vercel CDN만 30초 보관 + 30초 동안 옛 응답으로 답하며 새로 받아요(Vercel-CDN-Cache-Control)
// → 바꾼 공지는 늦어도 약 1분 안에 반영돼요. 저장소 읽기는 지역 CDN마다 30초에 한 번 정도라 무료 한도에 영향이 거의 없어요
const CACHE_OK = { 'Cache-Control': 'public, max-age=0, must-revalidate', 'Vercel-CDN-Cache-Control': 'max-age=30, stale-while-revalidate=30' };
const CACHE_ERR = { 'Cache-Control': 'public, max-age=0, must-revalidate', 'Vercel-CDN-Cache-Control': 'max-age=15' };

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, { error: 'method_not_allowed' }, { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' });
    return;
  }
  const kv = kvFromEnv({ readOnly: true });
  if (!kv) {
    send(res, 200, { v: 1, ok: false, notices: [] }, CACHE_ERR);
    return;
  }
  try {
    const raw = await kv.cmd('GET', key('notices', 'public'));
    let snapshot = [];
    try { snapshot = raw ? JSON.parse(raw) : []; } catch (e) { snapshot = []; }
    send(res, 200, { v: 1, ok: true, notices: publicView(snapshot, Date.now()) }, CACHE_OK);
  } catch (e) {
    send(res, 200, { v: 1, ok: false, notices: [] }, CACHE_ERR);
  }
};
