// 운영자 API 공통 관문: 응답은 캐시·검색 노출 금지, 저장소·인증 설정 확인, 세션·요청 위조 검사
'use strict';

const { kvFromEnv } = require('./shared/redis');
const { send } = require('./shared/http');
const auth = require('./auth');

const PRIVATE = {
  'Cache-Control': 'no-store, private, max-age=0',
  Pragma: 'no-cache',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Frame-Options': 'DENY'
};

function reply(res, status, body, headers) { send(res, status, body, { ...PRIVATE, ...(headers || {}) }); }

// 성공하면 { kv, session }, 실패하면 응답을 보내고 null
async function guard(req, res, opts = {}) {
  const kv = kvFromEnv();
  if (!kv) { reply(res, 503, { error: 'store_unavailable', message: '저장소가 연결되지 않았어요. 설정 화면의 안내를 확인해 주세요.' }); return null; }
  if (!auth.configured()) { reply(res, 503, { error: 'auth_not_configured', message: '운영자 인증 환경 변수가 설정되지 않았어요.' }); return null; }
  if (opts.mutating && !auth.csrfOk(req)) { reply(res, 403, { error: 'forbidden', message: '허용되지 않은 요청이에요. 운영자 화면에서 다시 시도해 주세요.' }); return null; }
  let session;
  try { session = await auth.checkSession(req, kv); } catch (e) { reply(res, 503, { error: 'store_error', message: '저장소에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }); return null; }
  if (!session) { reply(res, 401, { error: 'unauthorized', message: '로그인이 필요해요.' }); return null; }
  return { kv, session };
}

module.exports = { guard, reply, PRIVATE };
