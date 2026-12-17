// 로컬 검증 서버 — 공개 사이트와 운영자 화면을 서로 다른 주소(origin)로 함께 띄워요(Vercel 두 프로젝트와 같은 구조)
//   node tools/dev-server.js
//     공개 사이트  http://localhost:4300   (저장소 루트, /api/notices · /api/collect)
//     운영자 화면  http://localhost:4310   (admin/, /api/auth · /api/notices · /api/stats)
// - 저장소는 메모리 개발 저장소(TC_DEV_STORE)라 서버를 끄면 사라져요. 운영 저장소·비밀키에는 연결하지 않아요
// - 운영자 비밀번호(로컬 전용): 환경 변수 TC_DEV_ADMIN_PASSWORD, 없으면 local-dev-only
// - 장애 시험: http://localhost:4300/__dev/store?mode=down (모든 저장소 명령 실패) / ?mode=memory (복구)
// - admin/vercel.json의 보안 머리글(CSP 등)을 그대로 붙여 로컬에서도 같은 제한으로 확인해요
// - 운영자 화면의 정적 파일은 Vercel 접속 보호를 흉내 내요: 첫 화면(/)이 SameSite=Lax 쿠키를 주고, 그 쿠키 없이
//   오는 파일 요청은 401. 쿠키가 빠지는 요청(예: 출처 없는 sandbox 틀 안의 CSS·스크립트)을 로컬에서도 잡아내요.
//   운영자 API는 앱의 인증을 시험하도록 이 흉내에서 빼요
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const ADMIN = path.join(ROOT, 'admin');
const PUBLIC_PORT = Number(process.env.PUBLIC_PORT || 4300);
const ADMIN_PORT = Number(process.env.ADMIN_PORT || 4310);

if (process.env.VERCEL) { console.error('dev-server는 로컬에서만 써요'); process.exit(1); }
process.env.TC_DEV_STORE = process.env.TC_DEV_STORE || 'memory';
// 자동 백업 시험: 메모리 Blob · 로컬 전용 Cron·감시 비밀값(운영 값과 무관)
process.env.TC_DEV_BLOB = process.env.TC_DEV_BLOB || 'memory';
process.env.CRON_SECRET = process.env.CRON_SECRET || 'local-dev-cron-secret-0000';
process.env.HEALTH_TOKEN = process.env.HEALTH_TOKEN || 'local-dev-health-token-000';
delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.BLOB_STORE_ID; delete process.env.VERCEL_OIDC_TOKEN;
process.env.PUBLIC_SITE_ORIGIN = `http://localhost:${PUBLIC_PORT}`;
process.env.ADMIN_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN; delete process.env.KV_REST_API_READ_ONLY_TOKEN;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json; charset=utf-8', '.ico': 'image/x-icon', '.pdf': 'application/pdf' };

function adminHeaders(urlPath) {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(ADMIN, 'vercel.json'), 'utf8'));
    const out = {};
    for (const rule of cfg.headers || []) {
      const re = new RegExp('^' + rule.source.replace(/\(\.\*\)/g, '.*').replace(/\//g, '\\/') + '$');
      if (re.test(urlPath)) rule.headers.forEach(h => { out[h.key] = h.value; });
    }
    return out;
  } catch (e) { return {}; }
}

function serve(root, port, label, isAdmin) {
  const server = http.createServer(async (req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch (e) { res.writeHead(400).end(); return; }
    if (!isAdmin && p === '/__dev/store') {
      const mode = new URL(req.url, 'http://localhost').searchParams.get('mode');
      if (mode === 'down' || mode === 'memory') process.env.TC_DEV_STORE = mode;
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end('TC_DEV_STORE=' + process.env.TC_DEV_STORE);
      return;
    }
    if (!isAdmin && p === '/__dev/blob') {
      const mode = new URL(req.url, 'http://localhost').searchParams.get('mode');
      if (mode === 'down' || mode === 'memory') process.env.TC_DEV_BLOB = mode;
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end('TC_DEV_BLOB=' + process.env.TC_DEV_BLOB);
      return;
    }
    const m = /^\/api\/([a-z-]+(?:\/[a-z-]+)?)$/.exec(p);
    if (m) {
      const file = path.join(root, 'api', m[1] + '.js');
      if (!fs.existsSync(file)) { res.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"not_found"}'); return; }
      try { await require(file)(req, res); } catch (e) { console.error(label, e); if (!res.headersSent) res.writeHead(500).end(); }
      return;
    }
    if (p.startsWith('/api/')) { res.writeHead(404).end(); return; }
    if (isAdmin) {
      const gated = /(?:^|;\s*)tc_dev_gate=1(?:;|$)/.test(req.headers.cookie || '');
      if (p === '/' || p === '/index.html') {
        if (!gated) res.setHeader('Set-Cookie', 'tc_dev_gate=1; Path=/; HttpOnly; SameSite=Lax');
      } else if (!gated) {
        res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }).end('접속 보호(Vercel 흉내): 첫 화면을 먼저 여세요');
        return;
      }
    }
    // 공개 사이트에서는 admin/ 폴더를 내보내지 않아요(.vercelignore와 같게)
    if (!isAdmin && (p === '/admin' || p.startsWith('/admin/'))) { res.writeHead(404).end('not found'); return; }
    const full = path.resolve(root, '.' + (p.endsWith('/') ? p + 'index.html' : p));
    if (!full.startsWith(root + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404).end('not found'); return; }
    const headers = { 'content-type': MIME[path.extname(full)] || 'application/octet-stream', 'cache-control': 'no-store', ...(isAdmin ? adminHeaders(p) : {}) };
    res.writeHead(200, headers);
    fs.createReadStream(full).pipe(res);
  });
  server.listen(port, 'localhost', () => console.log(`${label}: http://localhost:${port}`));
}

(async () => {
  const { hashPassword } = require(path.join(ADMIN, 'api/_lib/auth.js'));
  const pw = process.env.TC_DEV_ADMIN_PASSWORD || 'local-dev-only';
  process.env.ADMIN_PASSWORD_HASH = await hashPassword(pw);
  serve(ROOT, PUBLIC_PORT, '공개 사이트', false);
  serve(ADMIN, ADMIN_PORT, '운영자 화면', true);
  console.log('로컬 운영자 비밀번호:', process.env.TC_DEV_ADMIN_PASSWORD ? '(TC_DEV_ADMIN_PASSWORD)' : pw);
})();
