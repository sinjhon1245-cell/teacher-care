// 운영자 접속 상태·로그인·로그아웃 — /api/auth
//   GET                             → { authenticated, mode, protection, expiresAt, loginAt, configured, store, namespace }
//                                      mode: 'vercel'(Vercel 계정으로 접속, 비밀번호 없음) | 'password' | null
//   아래 POST는 비밀번호 방식에서만 쓰여요(Vercel 방식에서는 로그인·로그아웃이 Vercel 계정으로 이뤄져요)
//   POST { action: 'login', password }      → 세션 쿠키 발급
//   POST { action: 'logout' }               → 이 브라우저 로그아웃
//   POST { action: 'logout-all' }           → 모든 기기의 세션 무효(로그인 필요)
'use strict';

const { kvFromEnv } = require('./_lib/shared/redis');
const { namespace, key } = require('./_lib/shared/env');
const { readJson } = require('./_lib/shared/http');
const auth = require('./_lib/auth');
const { guard, reply } = require('./_lib/guard');

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    const kv = kvFromEnv();
    const mode = auth.mode();
    let session = null;
    let protection = null;
    let store = kv ? 'ok' : 'unavailable';
    if (mode === 'vercel') {
      protection = await auth.protectionStatus(req);
      if (protection === 'on' && kv) session = { mode };
    } else if (mode === 'password' && kv) {
      try { session = await auth.checkSession(req, kv); } catch (e) { store = 'error'; }
    }
    reply(res, 200, {
      authenticated: !!session, mode, protection,
      message: protection && protection !== 'on' ? auth.PROTECTION_MESSAGE[protection] : null,
      expiresAt: session && session.exp ? new Date(session.exp * 1000).toISOString() : null,
      loginAt: session && session.iat ? new Date(session.iat * 1000).toISOString() : null,
      configured: !!mode, store, namespace: namespace()
    });
    return;
  }
  if (req.method !== 'POST') { reply(res, 405, { error: 'method_not_allowed' }, { Allow: 'GET, POST' }); return; }
  if (!auth.csrfOk(req)) { reply(res, 403, { error: 'forbidden', message: '허용되지 않은 요청이에요.' }); return; }
  const { value: body, error } = await readJson(req, 2048);
  if (error || !body || typeof body !== 'object') { reply(res, 400, { error: 'bad_request' }); return; }

  if (body.action === 'logout') {
    reply(res, 200, { ok: true }, { 'Set-Cookie': auth.cookieHeader('', 0) });
    return;
  }

  if (body.action === 'logout-all') {
    const g = await guard(req, res, { mutating: true });
    if (!g) return;
    await g.kv.cmd('INCR', key('admin', 'ver'));
    reply(res, 200, { ok: true }, { 'Set-Cookie': auth.cookieHeader('', 0) });
    return;
  }

  if (body.action !== 'login') { reply(res, 400, { error: 'bad_request' }); return; }
  const kv = kvFromEnv();
  if (!kv) { reply(res, 503, { error: 'store_unavailable', message: '저장소가 연결되지 않아 로그인할 수 없어요.' }); return; }
  const mode = auth.mode();
  if (mode === 'vercel') { reply(res, 400, { error: 'password_not_used', message: '이 운영자 화면은 Vercel 계정으로 접속해요. 비밀번호가 없어요.' }); return; }
  if (!mode) { reply(res, 503, { error: 'auth_not_configured', message: '운영자 인증 설정이 올바르지 않아요.' }); return; }
  try {
    if (await auth.loginBlocked(req, kv)) { reply(res, 429, { error: 'too_many_attempts', message: '로그인 실패가 많아 잠시 막았어요. 15분 뒤 다시 시도해 주세요.' }); return; }
    const ok = typeof body.password === 'string' && await auth.verifyPassword(body.password, process.env.ADMIN_PASSWORD_HASH);
    if (!ok) {
      await auth.noteFailure(req, kv);
      reply(res, 401, { error: 'invalid_credentials', message: '비밀번호가 맞지 않아요.' });
      return;
    }
    await auth.clearFailures(req, kv);
    const { token, exp } = auth.makeToken(await auth.sessionVersion(kv));
    reply(res, 200, { ok: true, expiresAt: new Date(exp * 1000).toISOString() }, { 'Set-Cookie': auth.cookieHeader(token, auth.SESSION_SEC) });
  } catch (e) {
    reply(res, 503, { error: 'store_error', message: '저장소에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.' });
  }
};
