// 운영자 인증(서버 쪽에서만 판단해요)
// - 비밀번호는 환경 변수 ADMIN_PASSWORD_HASH(scrypt 해시)와 비교해요. 비밀번호 원문은 어디에도 저장하지 않아요
//   (만들기: node tools/admin-password-hash.js). 세션 서명 키는 ADMIN_SESSION_SECRET(32바이트 이상 임의값)
// - 로그인하면 서명한 세션 쿠키(__Host-, HttpOnly, Secure, SameSite=Strict, 12시간)를 줘요. 쿠키에는 만료 시각과 세션 판만 있어요
// - ‘모든 기기에서 로그아웃’은 저장소의 세션 판(version)을 올려 그전 쿠키를 모두 무효로 해요
// - 바꾸는 요청은 같은 주소(Origin)·전용 머리글(X-TC-Admin)·JSON 형식을 모두 요구해요(요청 위조 방어)
// - 로그인 실패가 많으면 잠시 막아요: 같은 접속 출처 15분 5회, 전체 1시간 50회.
//   접속 출처는 IP를 서명 키로 해시한 앞 16자만 15분 동안 세요(IP 원문은 저장하지 않아요)
'use strict';

const crypto = require('crypto');
const { key } = require('./shared/env');
const { header, sameOrigin } = require('./shared/http');

const COOKIE = '__Host-tc_admin';
const SESSION_SEC = 12 * 3600;
const SCRYPT = { N: 131072, r: 8, p: 1, keylen: 32 };

function b64u(buf) { return Buffer.from(buf).toString('base64url'); }

function configured() {
  const h = process.env.ADMIN_PASSWORD_HASH || '';
  const s = process.env.ADMIN_SESSION_SECRET || '';
  return /^scrypt\$\d+\$\d+\$\d+\$[A-Za-z0-9+/=_-]+\$[A-Za-z0-9+/=_-]+$/.test(h) && s.length >= 32;
}

function scrypt(password, salt, N, r, p, keylen) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, { N, r, p, maxmem: 256 * 1024 * 1024 }, (err, out) => (err ? reject(err) : resolve(out)));
  });
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const out = await scrypt(String(password).normalize('NFC'), salt, SCRYPT.N, SCRYPT.r, SCRYPT.p, SCRYPT.keylen);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${out.toString('base64')}`;
}

async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, N, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, 'base64');
  if (!expected.length || String(password).length > 256) return false;
  try {
    const out = await scrypt(String(password).normalize('NFC'), Buffer.from(saltB64, 'base64'), Number(N), Number(r), Number(p), expected.length);
    return out.length === expected.length && crypto.timingSafeEqual(out, expected);
  } catch (e) { return false; }
}

function sign(payload) {
  return crypto.createHmac('sha256', process.env.ADMIN_SESSION_SECRET).update(payload).digest();
}

async function sessionVersion(kv) {
  const v = await kv.cmd('GET', key('admin', 'ver'));
  return Number(v || 0);
}

function makeToken(ver) {
  const now = Math.floor(Date.now() / 1000);
  const payload = b64u(JSON.stringify({ iat: now, exp: now + SESSION_SEC, ver }));
  return { token: `v1.${payload}.${b64u(sign(payload))}`, exp: now + SESSION_SEC };
}

function readCookie(req) {
  const raw = header(req, 'cookie');
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return part.slice(i + 1).trim();
  }
  return '';
}

// 세션 확인: 서명·만료·세션 판이 모두 맞아야 해요. 맞으면 { exp, iat }
async function checkSession(req, kv) {
  if (!configured()) return null;
  const tok = readCookie(req);
  const m = /^v1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(tok);
  if (!m) return null;
  const expected = sign(m[1]);
  const got = Buffer.from(m[2], 'base64url');
  if (got.length !== expected.length || !crypto.timingSafeEqual(got, expected)) return null;
  let p;
  try { p = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8')); } catch (e) { return null; }
  const now = Math.floor(Date.now() / 1000);
  if (!p || typeof p.exp !== 'number' || p.exp <= now) return null;
  if (p.ver !== await sessionVersion(kv)) return null;
  return { exp: p.exp, iat: p.iat };
}

function isLocalHost(req) {
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(header(req, 'x-forwarded-host') || header(req, 'host'));
}

function cookieHeader(token, maxAge) {
  // 로컬 개발(http://localhost)도 브라우저가 Secure 쿠키를 받아 줘요
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

// 바꾸는 요청의 요청 위조 방어: 같은 주소에서, 전용 머리글과 JSON으로 보낸 요청만
function csrfOk(req) {
  if (!sameOrigin(req)) return false;
  if (header(req, 'x-tc-admin') !== '1') return false;
  const site = header(req, 'sec-fetch-site');
  if (site && site !== 'same-origin') return false;
  return header(req, 'content-type').split(';')[0].trim().toLowerCase() === 'application/json';
}

function clientTag(req) {
  const ip = (header(req, 'x-forwarded-for').split(',')[0] || header(req, 'x-real-ip') || 'unknown').trim();
  return crypto.createHmac('sha256', process.env.ADMIN_SESSION_SECRET || 'x').update('login:' + ip).digest('hex').slice(0, 16);
}

async function loginBlocked(req, kv) {
  const [mine, all] = await kv.pipeline([['GET', key('admin', 'fail', clientTag(req))], ['GET', key('admin', 'fail', 'all')]]);
  return Number(mine || 0) >= 5 || Number(all || 0) >= 50;
}

async function noteFailure(req, kv) {
  const mine = key('admin', 'fail', clientTag(req));
  const all = key('admin', 'fail', 'all');
  await kv.pipeline([['INCR', mine], ['EXPIRE', mine, 900], ['INCR', all], ['EXPIRE', all, 3600]]);
}

async function clearFailures(req, kv) {
  await kv.cmd('DEL', key('admin', 'fail', clientTag(req)));
}

module.exports = {
  COOKIE, SESSION_SEC, configured, hashPassword, verifyPassword, makeToken, checkSession, sessionVersion,
  cookieHeader, csrfOk, loginBlocked, noteFailure, clearFailures, isLocalHost
};
