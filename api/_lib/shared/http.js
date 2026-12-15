// 공용 — tools/sync-admin-shared.js가 admin/api/_lib/shared/로 복사해요.
// Node 기본 req/res만 써요(Vercel Node 함수와 로컬 개발 서버에서 똑같이 동작)
'use strict';

const BASE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
};

function send(res, status, body, headers = {}) {
  const payload = body === undefined || body === null ? '' : JSON.stringify(body);
  res.statusCode = status;
  for (const [k, v] of Object.entries({ ...BASE_HEADERS, ...headers })) res.setHeader(k, v);
  res.end(payload);
}

// 본문을 직접 읽어요(크기 제한). 넘치면 null
function readBody(req, limit) {
  return new Promise(resolve => {
    let size = 0;
    const chunks = [];
    let done = false;
    const finish = v => { if (!done) { done = true; resolve(v); } };
    req.on('data', c => {
      size += c.length;
      if (size > limit) { finish(null); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => finish(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => finish(null));
  });
}

async function readJson(req, limit) {
  const text = await readBody(req, limit);
  if (text === null) return { error: 'too_large' };
  if (!text) return { value: null };
  try { return { value: JSON.parse(text) }; } catch (e) { return { error: 'bad_json' }; }
}

function query(req) {
  try { return new URL(req.url, 'http://local').searchParams; } catch (e) { return new URLSearchParams(); }
}

function header(req, name) {
  const v = req.headers[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : (v || '');
}

// 이 요청이 같은 주소(origin)에서 왔는지: Origin = 요청 Host. 로컬 개발(http://localhost)만 http를 허용해요
function sameOrigin(req) {
  const origin = header(req, 'origin');
  const host = header(req, 'x-forwarded-host') || header(req, 'host');
  if (!origin || !host) return false;
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return origin === 'https://' + host || (local && origin === 'http://' + host);
}

module.exports = { send, readBody, readJson, query, header, sameOrigin };
