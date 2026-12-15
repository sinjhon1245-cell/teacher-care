// 운영자 인증(서버 쪽에서만 판단해요). 두 가지 방식이 있고, 환경 변수로 정해져요
//
// 1) Vercel 계정 방식(기본 — ADMIN_PASSWORD_HASH를 두지 않은 Vercel 배포)
//    - 운영자 프로젝트의 Deployment Protection(Vercel Authentication, ‘All Deployments’)이
//      요청이 함수에 닿기 전에 Vercel 로그인과 팀 구성원 여부를 확인해요. 별도 비밀번호가 없어요
//    - 그 보호가 꺼지면 운영자 화면이 누구에게나 열리므로, 서버가 지금 주소를 로그인 없이 직접 열어 보고
//      Vercel 로그인으로 넘어가는지(401 또는 vercel.com/sso-api로 이동) 확인해요. 확인되지 않으면 모든 운영자
//      기능을 잠가요(fail closed). 확인 결과는 함수 인스턴스마다 5분(실패는 15초) 기억해요
// 2) 비밀번호 방식(선택 — ADMIN_PASSWORD_HASH가 있으면 이 방식만 써요)
//    - scrypt 해시와 비교하고(만들기: node tools/admin-password-hash.js) 서명한 세션 쿠키
//      (__Host-, HttpOnly, Secure, SameSite=Strict, 90일)를 줘요. 쿠키에는 만료 시각과 세션 판만 있어요
//    - ‘모든 기기에서 로그아웃’은 저장소의 세션 판(version)을 올려 그전 쿠키를 모두 무효로 해요
//    - 로그인 실패가 많으면 잠시 막아요: 같은 접속 출처 15분 5회, 전체 1시간 50회.
//      접속 출처는 IP를 서명 키로 해시한 앞 16자만 15분 동안 세요(IP 원문은 저장하지 않아요)
// 두 방식 모두: 바꾸는 요청은 같은 주소(Origin)·전용 머리글(X-TC-Admin)·JSON 형식을 모두 요구해요(요청 위조 방어)
'use strict';

const crypto = require('crypto');
const { key } = require('./shared/env');
const { header, sameOrigin } = require('./shared/http');

const COOKIE = '__Host-tc_admin';
const SESSION_SEC = 90 * 86400; // 비밀번호 방식의 로그인 유지 기간
const SCRYPT = { N: 131072, r: 8, p: 1, keylen: 32 };

function b64u(buf) { return Buffer.from(buf).toString('base64url'); }

function passwordConfigured() {
  const h = process.env.ADMIN_PASSWORD_HASH || '';
  const s = process.env.ADMIN_SESSION_SECRET || '';
  return /^scrypt\$\d+\$\d+\$\d+\$[A-Za-z0-9+/=_-]+\$[A-Za-z0-9+/=_-]+$/.test(h) && s.length >= 32;
}

// 이 배포의 접속 방식: 'password' | 'vercel' | null(설정 안 됨 → 모두 막아요)
// - ADMIN_PASSWORD_HASH가 있는데 값이 잘못됐으면 Vercel 방식으로 넘어가지 않고 막아요
// - Vercel 방식은 Vercel 배포(Production·Preview)에서만. 로컬은 비밀번호 방식만 써요(tools/dev-server.js)
function mode() {
  if (process.env.ADMIN_PASSWORD_HASH) return passwordConfigured() ? 'password' : null;
  return ['production', 'preview'].includes(process.env.VERCEL_ENV) ? 'vercel' : null;
}

function configured() { return mode() !== null; }

// ── Vercel 접속 보호 확인 ──
const PROBE_OK_MS = 5 * 60 * 1000;
const PROBE_RETRY_MS = 15 * 1000;
const probes = new Map(); // 주소 → { status, until }

// 요청이 들어온 주소. Vercel은 이 배포에 연결된 주소로 온 요청만 이 함수로 보내요
function requestHost(req) {
  const h = header(req, 'host').trim().toLowerCase();
  return /^[a-z0-9.-]+(:\d+)?$/.test(h) ? h : '';
}

// 'on'(Vercel 로그인이 필요함) | 'off'(로그인 없이 열림) | 'unknown'(확인 못 함)
// 로그인 정보 없이 같은 주소의 정적 파일을 열어 봐요(함수를 다시 부르지 않아요)
async function protectionStatus(req) {
  const host = requestHost(req);
  if (!host) return 'unknown';
  const hit = probes.get(host);
  if (hit && hit.until > Date.now()) return hit.status;
  let status = 'unknown';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3000);
  try {
    const r = await fetch(`https://${host}/index.html`, {
      method: 'GET', redirect: 'manual', cache: 'no-store', signal: ctrl.signal,
      headers: { Accept: 'text/html', 'User-Agent': 'teacher-care-admin-protection-check' }
    });
    const loc = (r.headers && r.headers.get && r.headers.get('location')) || '';
    if (r.status === 401 || (r.status >= 300 && r.status < 400 && /^https:\/\/vercel\.com\/sso-api(\?|\/|$)/.test(loc))) status = 'on';
    else if (r.status >= 200 && r.status < 300) status = 'off';
    try { if (r.body && r.body.cancel) await r.body.cancel(); } catch (e) { /* 무시 */ }
  } catch (e) { status = 'unknown'; }
  clearTimeout(timer);
  probes.set(host, { status, until: Date.now() + (status === 'on' ? PROBE_OK_MS : PROBE_RETRY_MS) });
  return status;
}

const PROTECTION_MESSAGE = {
  off: 'Vercel 접속 보호가 꺼져 있어 운영자 기능을 잠갔어요. Vercel → teacher-care-admin → Settings → Deployment Protection에서 Vercel Authentication을 ‘All Deployments’로 다시 켜 주세요.',
  unknown: 'Vercel 접속 보호를 확인하지 못해 운영자 기능을 잠시 잠갔어요. 잠시 뒤 다시 시도해 주세요.'
};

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
// (비밀번호 방식 전용)
async function checkSession(req, kv) {
  if (mode() !== 'password') return null;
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
  return { mode: 'password', exp: p.exp, iat: p.iat };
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
  COOKIE, SESSION_SEC, mode, configured, passwordConfigured, protectionStatus, PROTECTION_MESSAGE,
  hashPassword, verifyPassword, makeToken, checkSession, sessionVersion,
  cookieHeader, csrfOk, loginBlocked, noteFailure, clearFailures, isLocalHost
};
