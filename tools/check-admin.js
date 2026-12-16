// 운영 기능(공지·운영자 인증·이용 통계) 자동 점검 — 브라우저·네트워크 없이 API 함수를 직접 불러 확인해요
//   node tools/check-admin.js
// 메모리 개발 저장소를 써서 운영 저장소에는 닿지 않아요.
'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { Readable } = require('stream');

const ROOT = path.join(__dirname, '..');
delete process.env.VERCEL; delete process.env.VERCEL_ENV;
delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN; delete process.env.KV_REST_API_READ_ONLY_TOKEN;
process.env.TC_DEV_STORE = 'memory';
process.env.ADMIN_SESSION_SECRET = 'x'.repeat(48);
process.env.PUBLIC_SITE_ORIGIN = 'http://localhost:1'; // 상태 확인의 공개 API 호출은 실패해도 돼요

const adminAuth = require(path.join(ROOT, 'admin/api/_lib/auth'));
const publicNotices = require(path.join(ROOT, 'api/notices'));
const collect = require(path.join(ROOT, 'api/collect'));
const adminNotices = require(path.join(ROOT, 'admin/api/notices'));
const adminAuthApi = require(path.join(ROOT, 'admin/api/auth'));
const adminStats = require(path.join(ROOT, 'admin/api/stats'));
const adminData = require(path.join(ROOT, 'admin/api/data'));
const shared = require(path.join(ROOT, 'api/_lib/shared/notice-shared'));
const { kvFromEnv } = require(path.join(ROOT, 'api/_lib/shared/redis'));

const results = [];
const ST_shift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const test = (name, fn) => results.push([name, fn]);

function call(handler, { method = 'GET', url = '/', headers = {}, body } = {}) {
  const payload = body === undefined ? '' : (typeof body === 'string' ? body : JSON.stringify(body));
  const req = Readable.from(payload ? [Buffer.from(payload)] : []);
  req.method = method;
  req.url = url;
  req.headers = Object.fromEntries(Object.entries({ host: 'admin.test', ...headers }).map(([k, v]) => [k.toLowerCase(), v]));
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200, headers: {}, headersSent: false,
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      end(data) { this.headersSent = true; let json = null; try { json = data ? JSON.parse(data) : null; } catch (e) { json = null; } resolve({ status: this.statusCode, headers: this.headers, json }); }
    };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}

const ORIGIN = { origin: 'https://admin.test', 'x-tc-admin': '1', 'content-type': 'application/json' };
let cookie = '';
const asAdmin = (extra = {}) => ({ ...ORIGIN, cookie, ...extra });

(async () => {
  const HASH = await adminAuth.hashPassword('correct horse battery staple');
  process.env.ADMIN_PASSWORD_HASH = HASH;

  test('공용 파일 복사본이 원본과 같아요', () => {
    require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'tools/sync-admin-shared.js'), '--check'], { stdio: 'pipe' });
  });

  test('공지 창 그리기: HTML·스크립트는 글자로만 보이고 허용한 서식만 바뀌어요', () => {
    const ctx = { window: {}, document: {}, location: { protocol: 'file:' }, navigator: {}, URL, console };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'notice.js'), 'utf8'), ctx);
    const N = ctx.window.TCNotice;
    const html = N.bodyHtml('<script>alert(1)</script>\n\n**굵게** <img src=x onerror=1>\n\n> 강조');
    assert.ok(!/<script|<img/i.test(html), html);
    assert.ok(html.includes('&lt;script&gt;'));
    assert.ok(html.includes('<strong>굵게</strong>'));
    assert.ok(html.includes('<p class="tcn-quote">강조</p>'));
    // 서명: 줄마다 나눠 보이고(최대 3줄) 글자는 그대로 이스케이프
    assert.equal(N.signHtml('선생님의 곁에.\n진진쌤 드림.'), '<p class="tcn-sign">선생님의 곁에.<br>진진쌤 드림.</p>');
    assert.equal(N.signHtml('<b>x</b>'), '<p class="tcn-sign">&lt;b&gt;x&lt;/b&gt;</p>');
    assert.equal(N.signHtml('a\n\nb\nc\nd'), '<p class="tcn-sign">a<br>b<br>c</p>');
    assert.equal(N.signHtml(''), '');
    assert.equal(N.safeLink({ label: 'x', url: 'javascript:alert(1)' }), null);
    assert.equal(N.safeLink({ label: 'x', url: 'https://evil.example.com/' }), null);
    assert.equal(N.safeLink({ label: 'x', url: 'http://www.moe.go.kr/' }), null);
    assert.ok(N.safeLink({ label: 'x', url: 'https://www.moe.go.kr/' }));
    assert.ok(N.safeLink({ label: 'x', url: '?region=seoul&page=care' }));
    // 클라이언트·서버의 링크·삽화 허용 목록이 같아요
    const src = fs.readFileSync(path.join(ROOT, 'notice.js'), 'utf8');
    const hosts = JSON.parse(src.match(/const LINK_HOSTS = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
    assert.deepEqual(hosts, shared.LINK_HOSTS);
    const imgLine = src.match(/^\s*const NOTICE_IMAGES = \{(.*)\};/m)[1];
    const imgs = [...imgLine.matchAll(/(\w+): \{ src: 'assets\/notice\/([\w-]+\.\w+)'/g)];
    assert.deepEqual(['', ...imgs.map(m => m[1])].sort(), [...shared.IMAGES].sort());
    imgs.forEach(m => assert.ok(fs.existsSync(path.join(ROOT, 'assets/notice', m[2])), m[2]));
  });

  test('링크 검사(서버)', () => {
    assert.equal(shared.allowedLink('https://user:pw@www.moe.go.kr/'), null);
    assert.equal(shared.allowedLink('https://www.moe.go.kr:8443/'), null);
    assert.equal(shared.allowedLink('https://1.2.3.4/'), null);
    assert.equal(shared.allowedLink('//evil.com'), null);
    assert.equal(shared.allowedLink('?page=care"><script>'), null);
    assert.equal(shared.allowedLink('https://notgo.kr.evil.com/'), null);
    assert.ok(shared.allowedLink('https://www.kfta.or.kr/'));
  });

  test('공개 공지 API: 저장소가 없으면 빈 목록(공개 화면은 그대로)', async () => {
    process.env.TC_DEV_STORE = '';
    const r = await call(publicNotices);
    process.env.TC_DEV_STORE = 'memory';
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.notices, []);
  });

  test('공개 공지 API: 저장소 장애에도 빈 목록', async () => {
    process.env.TC_DEV_STORE = 'down';
    const r = await call(publicNotices);
    process.env.TC_DEV_STORE = 'memory';
    assert.equal(r.status, 200);
    assert.equal(r.json.ok, false);
  });

  test('운영자 API: 로그인 없이는 읽기·쓰기 모두 막혀요', async () => {
    assert.equal((await call(adminNotices)).status, 401);
    assert.equal((await call(adminStats)).status, 401);
    assert.equal((await call(adminNotices, { method: 'POST', headers: ORIGIN, body: { action: 'create', data: { title: 'x', body: 'y' } } })).status, 401);
    // 위조 쿠키
    const forged = 'v1.' + Buffer.from(JSON.stringify({ iat: 1, exp: 4102444800, ver: 0 })).toString('base64url') + '.AAAA';
    assert.equal((await call(adminNotices, { headers: { cookie: adminAuth.COOKIE + '=' + forged } })).status, 401);
    const me = await call(adminAuthApi);
    assert.equal(me.json.authenticated, false);
    assert.equal(me.headers['cache-control'].includes('no-store'), true);
  });

  test('로그인: 다른 사이트·전용 머리글 없는 요청은 거절, 틀린 비밀번호는 401', async () => {
    assert.equal((await call(adminAuthApi, { method: 'POST', headers: { ...ORIGIN, origin: 'https://evil.test' }, body: { action: 'login', password: 'correct horse battery staple' } })).status, 403);
    assert.equal((await call(adminAuthApi, { method: 'POST', headers: { origin: 'https://admin.test', 'content-type': 'application/json' }, body: { action: 'login', password: 'correct horse battery staple' } })).status, 403);
    assert.equal((await call(adminAuthApi, { method: 'POST', headers: { ...ORIGIN, 'content-type': 'text/plain' }, body: { action: 'login', password: 'x' } })).status, 403);
    const bad = await call(adminAuthApi, { method: 'POST', headers: ORIGIN, body: { action: 'login', password: 'wrong' } });
    assert.equal(bad.status, 401);
    assert.equal(bad.headers['set-cookie'], undefined);
  });

  test('로그인 성공: HttpOnly·Secure·SameSite=Strict 세션 쿠키', async () => {
    const r = await call(adminAuthApi, { method: 'POST', headers: { ...ORIGIN, 'x-forwarded-for': '10.0.0.9' }, body: { action: 'login', password: 'correct horse battery staple' } });
    assert.equal(r.status, 200);
    const c = r.headers['set-cookie'];
    assert.match(c, /^__Host-tc_admin=v1\./);
    assert.match(c, /HttpOnly/); assert.match(c, /Secure/); assert.match(c, /SameSite=Strict/); assert.match(c, /Path=\//);
    cookie = c.split(';')[0];
    const me = await call(adminAuthApi, { headers: { cookie } });
    assert.equal(me.json.authenticated, true);
  });

  let letter;
  test('처음 목록을 열면 제작자의 편지 초안이 ‘임시 저장’으로 한 번 준비돼요(공개 안 됨)', async () => {
    const r = await call(adminNotices, { headers: { cookie } });
    assert.equal(r.status, 200);
    assert.equal(r.json.notices.length, 1);
    letter = r.json.notices[0];
    assert.equal(letter.status, 'draft');
    assert.equal(letter.title, '선생님도 힘들 수 있습니다.');
    assert.equal(letter.author, '선생님의 곁에.\n진진쌤 드림.');
    assert.equal(letter.style, 'letter');
    const again = await call(adminNotices, { headers: { cookie } });
    assert.equal(again.json.notices.length, 1);
    const pub = await call(publicNotices);
    assert.deepEqual(pub.json.notices, []);
  });

  test('바꾸는 요청: 전용 머리글·같은 주소가 아니면 로그인했어도 403', async () => {
    const r1 = await call(adminNotices, { method: 'POST', headers: { cookie, origin: 'https://admin.test', 'content-type': 'application/json' }, body: { action: 'pause', id: letter.id, rev: letter.rev } });
    assert.equal(r1.status, 403);
    const r2 = await call(adminNotices, { method: 'POST', headers: asAdmin({ origin: 'https://evil.test' }), body: { action: 'pause', id: letter.id, rev: letter.rev } });
    assert.equal(r2.status, 403);
    const r3 = await call(adminNotices, { method: 'POST', headers: asAdmin({ 'sec-fetch-site': 'cross-site' }), body: { action: 'pause', id: letter.id, rev: letter.rev } });
    assert.equal(r3.status, 403);
  });

  test('입력 검사: 허용하지 않은 링크·삽화·기간은 저장하지 않아요', async () => {
    const bad = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'update', id: letter.id, rev: letter.rev, data: { ...letter, link: { label: '열기', url: 'javascript:alert(1)' } } } });
    assert.equal(bad.status, 400);
    const bad2 = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'update', id: letter.id, rev: letter.rev, data: { ...letter, startAt: '2027-01-02T00:00:00Z', endAt: '2027-01-01T00:00:00Z' } } });
    assert.equal(bad2.status, 400);
    const bad3 = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'update', id: letter.id, rev: letter.rev, data: { ...letter, author: '1\n2\n3\n4' } } });
    assert.equal(bad3.status, 400, '서명은 3줄까지');
    const store = require(path.join(ROOT, 'admin/api/_lib/notices-store'));
    const { value, errors } = store.clean({ title: 't', body: 'b', author: '  선생님의   곁에. \r\n\n\n 진진쌤 드림.  ' }, null);
    assert.deepEqual(errors, []);
    assert.equal(value.author, '선생님의 곁에.\n진진쌤 드림.', '빈 줄·겹친 공백은 정리하고 줄 바꿈은 남겨요');
  });

  test('수정 충돌: 오래된 rev로 저장하면 409', async () => {
    const ok = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'update', id: letter.id, rev: letter.rev, data: { ...letter, memo: '내부 메모' } } });
    assert.equal(ok.status, 200);
    const stale = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'update', id: letter.id, rev: letter.rev, data: { ...letter } } });
    assert.equal(stale.status, 409);
    letter = ok.json.notice;
  });

  test('예약 게시: 시작 전에는 공개 API에 나오지 않고, 시작 뒤에는 공개용 칸만 나와요', async () => {
    const start = new Date(Date.now() + 3600e3).toISOString();
    const r = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'publish', id: letter.id, rev: letter.rev, data: { ...letter, startAt: start, endAt: null } } });
    assert.equal(r.status, 200);
    assert.equal(r.json.notice.state, 'scheduled');
    letter = r.json.notice;
    assert.deepEqual((await call(publicNotices)).json.notices, []);
    // 저장된 공개 묶음을 시간만 당겨 판정(스케줄러 없이 요청 시각으로 판정하는지)
    const kv = kvFromEnv();
    const snap = JSON.parse(await kv.cmd('GET', 'tc:dev:notices:public'));
    const later = shared.publicView(snap, Date.now() + 2 * 3600e3);
    assert.equal(later.length, 1);
    assert.equal(later[0].popup, true);
    const keys = Object.keys(later[0]).sort();
    assert.deepEqual(keys, ['author', 'body', 'date', 'id', 'image', 'link', 'popup', 'priority', 'style', 'title', 'type'].sort());
    assert.ok(!JSON.stringify(snap).includes('내부 메모'));
    assert.ok(!JSON.stringify(snap).includes('createdAt'));
  });

  test('즉시 게시 → 공개, 게시 중지 → 비공개, 다시 게시 → 공개, 종료 → 비공개', async () => {
    let r = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'publish', id: letter.id, rev: letter.rev, data: { ...letter, startAt: null, endAt: new Date(Date.now() + 86400e3).toISOString() } } });
    assert.equal(r.json.notice.state, 'live');
    letter = r.json.notice;
    let pub = await call(publicNotices);
    assert.equal(pub.json.notices.length, 1);
    assert.equal(pub.json.notices[0].popup, true);
    assert.equal(pub.json.notices[0].status, undefined);
    assert.equal(pub.headers['cache-control'], 'public, max-age=0, must-revalidate');
    assert.equal(pub.headers['vercel-cdn-cache-control'], 'max-age=30, stale-while-revalidate=30');
    r = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'pause', id: letter.id, rev: letter.rev } });
    letter = r.json.notice;
    assert.deepEqual((await call(publicNotices)).json.notices, []);
    r = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'publish', id: letter.id, rev: letter.rev } });
    letter = r.json.notice;
    assert.equal((await call(publicNotices)).json.notices.length, 1);
    r = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'end', id: letter.id, rev: letter.rev } });
    letter = r.json.notice;
    assert.equal(letter.status, 'ended');
    assert.deepEqual((await call(publicNotices)).json.notices, []);
  });

  test('게시 기간이 끝난 공지: ‘목록에 계속 두기’면 목록에만(자동 팝업 없음), 아니면 빠져요', () => {
    const base = { id: 'n-20261215-aaaaaa', title: 't', body: 'b', type: 'popup', startAt: '2026-01-01T00:00:00Z', endAt: '2026-02-01T00:00:00Z' };
    const now = Date.parse('2026-03-01T00:00:00Z');
    assert.equal(shared.publicView([{ ...base, keepInList: true }], now)[0].popup, false);
    assert.equal(shared.publicView([{ ...base, keepInList: false }], now).length, 0);
    // 한국 시간 경계: 2026-12-16 00:00 KST = 2026-12-15T15:00Z
    const kst = { ...base, startAt: '2026-12-15T15:00:00.000Z', endAt: null };
    assert.equal(shared.publicView([kst], Date.parse('2026-12-15T14:59:59Z')).length, 0);
    assert.equal(shared.publicView([kst], Date.parse('2026-12-15T15:00:00Z')).length, 1);
  });

  test('복제·보관·되돌리기·영구 삭제와 이력', async () => {
    let r = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'duplicate', id: letter.id } });
    const copy = r.json.notice;
    assert.notEqual(copy.id, letter.id);
    assert.equal(copy.status, 'draft');
    assert.equal(copy.startAt, null);
    r = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'archive', id: copy.id, rev: copy.rev } });
    assert.equal(r.json.notice.status, 'archived');
    r = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'restore', id: copy.id, rev: r.json.notice.rev } });
    assert.equal(r.json.notice.status, 'draft');
    const bad = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'purge', id: copy.id, rev: r.json.notice.rev } });
    assert.equal(bad.status, 400); // 보관함에 있는 것만 영구 삭제
    r = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'archive', id: copy.id, rev: r.json.notice.rev } });
    r = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'purge', id: copy.id, rev: r.json.notice.rev } });
    assert.equal(r.status, 200);
    const one = await call(adminNotices, { url: '/api/notices?id=' + letter.id, headers: { cookie } });
    const actions = one.json.log.map(l => l.action);
    ['create', 'update', 'publish', 'pause', 'end'].forEach(a => assert.ok(actions.includes(a), a));
  });

  test('이용 통계 수집: 정해진 값만 세고 나머지는 거절해요', async () => {
    const H = { origin: 'https://site.test', host: 'site.test', 'content-type': 'text/plain', 'user-agent': 'Mozilla/5.0' };
    const post = (body, extra = {}) => call(collect, { method: 'POST', headers: { ...H, ...extra }, body });
    assert.equal((await post({ t: 'pv', p: 'care', r: 'seoul' })).status, 204);
    assert.equal((await post({ t: 'pv', p: 'care', r: 'atlantis' })).status, 400);
    assert.equal((await post({ t: 'pv', p: 'care', r: 'seoul', q: '검색어' })).status, 400);
    assert.equal((await post({ t: 'it', k: 'benefit', id: 'special-leave' })).status, 204);
    assert.equal((await post({ t: 'it', k: 'benefit', id: '../../etc' })).status, 400);
    assert.equal((await post({ t: 'ss', d: 'mobile', f: 'search', n: 1 })).status, 204);
    assert.equal((await post({ t: 'ss', d: 'mobile', f: 'https://google.com/?q=x', n: 1 })).status, 400);
    assert.equal((await post('x'.repeat(600))).status, 400);
    // 다른 사이트에서 보낸 것·로봇은 세지 않아요(응답은 같게)
    assert.equal((await post({ t: 'pv', p: 'home', r: 'busan' }, { origin: 'https://evil.test' })).status, 204);
    assert.equal((await post({ t: 'pv', p: 'home', r: 'busan' }, { 'user-agent': 'Googlebot/2.1' })).status, 204);
    const kv = kvFromEnv();
    const day = await kv.cmd('HGETALL', 'tc:dev:st:' + new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ''));
    const o = {}; for (let i = 0; i < day.length; i += 2) o[day[i]] = day[i + 1];
    assert.deepEqual(o, { 'pv|care|seoul': '1', 'it|benefit|special-leave': '1', 'ss|mobile|search': '1', 'uv|mobile': '1' });
  });

  test('운영자 통계: 기준별 합계, 수집 시작 전은 데이터 없음, 5회 미만 항목은 숨김', async () => {
    const H = { origin: 'https://site.test', host: 'site.test', 'content-type': 'text/plain', 'user-agent': 'Mozilla/5.0' };
    for (let i = 0; i < 5; i++) await call(collect, { method: 'POST', headers: H, body: { t: 'it', k: 'situ', id: 'physical-assault' } });
    const r = await call(adminStats, { url: '/api/stats?from=2026-01-01', headers: { cookie } });
    assert.equal(r.status, 200);
    const today = r.json.days[r.json.days.length - 1];
    assert.equal(today.visitors, 1); assert.equal(today.visits, 1); assert.equal(today.pageviews, 1); assert.equal(today.itemViews, 6);
    assert.equal(r.json.days[0].visitors, null); // 수집 시작 전
    assert.equal(r.json.items.situ.rows[0].count, 5);
    assert.equal(r.json.items.benefit.rows.length, 0);
    assert.deepEqual(r.json.items.benefit.hidden, { items: 1, count: 1, complement: 0 }); // 보이는 항목이 없으면 보완 숨김 없음
    assert.equal(r.json.regions.rows.length, 0);
  });

  // ── v1.1: 집계 영구 보존 · 긴 기간 조회 · 백업·복원 ──
  const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const dayKeyOf = d => 'tc:dev:st:' + d.replace(/-/g, '');
  const getAll = async (url, headers) => { for (let i = 0; i < 30; i++) { const r = await call(adminStats, { url, headers }); if (r.status !== 202) return r; } throw new Error('pending'); };
  const dataPost = (body, extra = {}) => call(adminData, { method: 'POST', headers: asAdmin(extra), body });

  test('영구 보존: 수집은 날짜별 집계에 만료 시간을 걸지 않아요', async () => {
    const H = { origin: 'https://site.test', host: 'site.test', 'content-type': 'text/plain', 'user-agent': 'Mozilla/5.0' };
    await call(collect, { method: 'POST', headers: H, body: { t: 'ss', d: 'desktop', f: 'direct', n: 1 } });
    const kv = kvFromEnv();
    assert.equal(Number(await kv.cmd('TTL', dayKeyOf(kstToday()))), -1);
    const src = fs.readFileSync(path.join(ROOT, 'api/collect.js'), 'utf8');
    assert.ok(!/EXPIRE/.test(src.replace(/\/\/.*$/gm, '')), 'collect.js에 EXPIRE가 없어요');
  });

  test('데이터 관리 API: 로그인·요청 위조 방어·no-store', async () => {
    assert.equal((await call(adminData, { url: '/api/data?status=1' })).status, 401);
    const r = await call(adminData, { method: 'POST', headers: { ...ORIGIN, cookie, 'x-tc-admin': '' }, body: { action: 'persist' } });
    assert.equal(r.status, 403);
    const ok = await call(adminData, { url: '/api/data?status=1', headers: { cookie } });
    assert.equal(ok.status, 200);
    assert.match(ok.headers['cache-control'], /no-store/);
    assert.equal(ok.json.retention, 'permanent');
  });

  test('보존 점검: 이전 버전이 건 만료를 풀고 값은 그대로예요', async () => {
    const kv = kvFromEnv();
    const k = dayKeyOf(kstToday());
    const before = await kv.cmd('HGETALL', k);
    await kv.cmd('EXPIRE', k, 400 * 86400);
    const st = await call(adminData, { url: '/api/data?status=1', headers: { cookie } });
    assert.ok(st.json.expiry.withTtl >= 1);
    const r = await dataPost({ action: 'persist' });
    assert.equal(r.status, 200);
    assert.ok(r.json.persisted >= 1);
    assert.equal(Number(await kv.cmd('TTL', k)), -1);
    assert.deepEqual(await kv.cmd('HGETALL', k), before);
    const again = await call(adminData, { url: '/api/data?status=1', headers: { cookie } });
    assert.equal(again.json.expiry.withTtl, 0);
  });

  test('복원(병합)·전체 기간 조회: 지난 기록을 채우고, 월·연·요일 합계가 날짜별 합계와 같아요', async () => {
    const past = { '20240210': { 'ss|mobile|kakao': 7, 'uv|mobile': 6, 'pv|home|seoul': 9, 'it|situ|physical-assault': 3 }, '20240305': { 'ss|desktop|search': 2, 'uv|desktop': 2, 'pv|care|busan': 4 }, '20250701': { 'ss|mobile|direct': 5, 'uv|mobile': 5, 'pv|guide|incheon': 6, 'it|benefit|special-leave': 8 } };
    const dry = await dataPost({ action: 'restore', dryRun: true, source: 'dev', days: past });
    assert.equal(dry.status, 200);
    assert.equal(dry.json.newDays, 3);
    const kv = kvFromEnv();
    assert.equal(await kv.cmd('EXISTS', 'tc:dev:st:20240210'), 0, '점검은 바꾸지 않아요');
    assert.equal((await dataPost({ action: 'restore', source: 'dev', days: past })).json.newDays, 3);
    assert.equal((await dataPost({ action: 'restore', source: 'dev', days: past })).json.raised, 0, '두 번 복원해도 그대로');
    assert.equal((await dataPost({ action: 'restore', source: 'prod', days: past })).status, 400, '다른 저장 공간 백업은 확인 없이 안 받아요');
    assert.equal(await kv.cmd('GET', 'tc:dev:st:since'), '2024-02-10', '수집 시작일은 더 이른 날로만');
    const all = await getAll('/api/stats?range=all', { cookie });
    assert.equal(all.status, 200);
    assert.equal(all.json.from, '2024-02-10');
    assert.equal(all.json.granularity, 'month');
    const t = all.json.totals;
    const sum = (rows, k) => rows.reduce((a, r) => a + (r[k] || 0), 0);
    assert.equal(sum(all.json.months, 'visits'), t.visits);
    assert.equal(sum(all.json.years, 'pageviews'), t.pageviews);
    assert.equal(sum(all.json.weekdays, 'itemViews'), t.itemViews);
    assert.equal(sum(all.json.months, 'visitors'), t.visitorsDailySum);
    const daily = await getAll('/api/stats?range=all&daily=1', { cookie });
    assert.equal(daily.json.days.length, daily.json.span);
    assert.equal(sum(daily.json.days, 'visits'), t.visits);
    assert.equal(daily.json.days.find(d => d.date === '2024-02-10').visits, 7);
    // 같은 결과를 두 번(요약이 생긴 뒤에도) 돌려줘요
    const again = await getAll('/api/stats?range=all', { cookie });
    assert.deepEqual(again.json.totals, t);
    // 2024년만: 연도 합계
    const y24 = await getAll('/api/stats?from=2024-01-01&to=2024-12-31&compare=yoy', { cookie });
    assert.equal(y24.json.totals.visits, 9);
    assert.equal(y24.json.compare.hasData, false, '비교 기간이 수집 시작 전이면 데이터 없음');
    assert.equal(y24.json.days[0].visitors, null, '수집 시작 전 날짜는 데이터 없음');
    // 비교 기간 5회 미만은 숨겨요
    const y25 = await getAll('/api/stats?from=2025-07-01&to=2025-07-01&compare=prev', { cookie });
    assert.equal(y25.json.items.benefit.rows[0].count, 8);
  });

  test('요약 검증: 월·연 요약이 날짜별 원본과 다르면 원본 기준으로 고쳐요', async () => {
    const kv = kvFromEnv();
    await kv.cmd('HSET', 'tc:dev:sm:202402', 'ss|mobile|kakao', '999', '_chk', '1');
    let cursor = null; let rebuilt = 0;
    do { const r = await dataPost({ action: 'verify', cursor }); assert.equal(r.status, 200); rebuilt += r.json.rebuilt; cursor = r.json.next; } while (cursor);
    assert.ok(rebuilt >= 1);
    const all = await getAll('/api/stats?from=2024-02-01&to=2024-02-29', { cookie });
    assert.equal(all.json.totals.visits, 7);
  });

  test('백업 내보내기: 날짜별 원본·공지 전체·공지 이력 전체 · 마지막 백업 기록', async () => {
    const meta = await dataPost({ action: 'export-meta' });
    assert.equal(meta.status, 200);
    assert.equal(meta.json.format, 'teacher-care-backup');
    assert.ok(Array.isArray(meta.json.notices.items) && meta.json.notices.items.length > 0);
    assert.ok(Array.isArray(meta.json.notices.log) && meta.json.notices.log.length > 0);
    assert.equal((await dataPost({ action: 'export-days', from: '2024-01-01', to: '2025-12-31' })).status, 400, '한 번에 400일까지');
    const d = await dataPost({ action: 'export-days', from: '2024-02-01', to: '2024-12-31' });
    assert.deepEqual(d.json.days['20240210'], { 'ss|mobile|kakao': 7, 'uv|mobile': 6, 'pv|home|seoul': 9, 'it|situ|physical-assault': 3 });
    assert.equal((await dataPost({ action: 'backup-done', sha256: 'x' })).status, 400);
    const done = await dataPost({ action: 'backup-done', sha256: 'a'.repeat(64), summary: { days: 3, through: kstToday(), since: '2024-02-10' } });
    assert.equal(done.status, 200);
    const st = await call(adminData, { url: '/api/data?status=1', headers: { cookie } });
    assert.equal(st.json.lastBackup.sha256, 'a'.repeat(64));
    assert.equal(st.json.backupDue, false);
  });

  test('공지 이력은 500건을 넘어도 지우지 않고, 백업에서 없는 공지만 보관함으로 되살려요', async () => {
    const kv = kvFromEnv();
    const filler = Array.from({ length: 510 }, (_, i) => JSON.stringify({ at: '2020-01-01T00:00:' + String(i % 60).padStart(2, '0') + '.000Z', action: 'update', id: 'n-old', title: 'x' + i, status: 'draft' }));
    for (let i = 0; i < filler.length; i += 100) await kv.cmd('RPUSH', 'tc:dev:notices:log', ...filler.slice(i, i + 100));
    const before = Number(await kv.cmd('LLEN', 'tc:dev:notices:log'));
    const c = await call(adminNotices, { method: 'POST', headers: asAdmin(), body: { action: 'create', notice: { title: '이력 점검', body: '본문' } } });
    assert.equal(c.status, 200);
    assert.equal(Number(await kv.cmd('LLEN', 'tc:dev:notices:log')), before + 1);
    const ghost = { id: 'n-20990101-abcdef', status: 'published', type: 'popup', style: 'plain', title: '되살릴 공지', body: '본문', author: '', image: '', link: null, startAt: null, endAt: null, keepInList: false, priority: 1, rev: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
    const logLine = JSON.stringify({ at: '2026-01-01T00:00:00.000Z', action: 'create', id: ghost.id, title: ghost.title, status: 'draft' });
    const dry = await dataPost({ action: 'restore-notices', dryRun: true, source: 'dev', notices: { items: [ghost], log: [logLine] } });
    assert.equal(dry.json.missingNotices, 1); assert.equal(dry.json.missingLog, 1);
    const r = await dataPost({ action: 'restore-notices', source: 'dev', notices: { items: [ghost], log: [logLine] } });
    assert.equal(r.status, 200);
    const n = JSON.parse(await kv.cmd('HGET', 'tc:dev:notices', ghost.id));
    assert.equal(n.status, 'archived', '바로 게시되지 않아요');
    const pub = await call(publicNotices, { url: '/api/notices' });
    assert.ok(!pub.json.notices.some(x => x.id === ghost.id));
    const again = await dataPost({ action: 'restore-notices', source: 'dev', notices: { items: [ghost], log: [logLine] } });
    assert.equal(again.json.missingNotices, 0); assert.equal(again.json.missingLog, 0);
    assert.equal(Number(await kv.cmd('LLEN', 'tc:dev:notices:log')), before + 3, '이력 2건(원래 이력·되살림 기록)만 늘어요');
  });

  // ── v2.0: 보완 숨김 · 급상승 · 사용자 지정 비교 · 서비스 상태 ──
  test('보완 숨김: 숨긴 항목이 하나뿐이면 가장 작은 보이는 항목도 숨겨 합계 빼기로 드러나지 않아요', async () => {
    // 2025-02-03: 서울 20 · 부산 7 · 인천 2(숨김 1개 → 부산도 숨김) / 2025-02-04: 서울 20 · 인천 2 · 울산 3(숨김 2개 → 보완 없음)
    const days = { '20250203': { 'pv|home|seoul': 20, 'pv|home|busan': 7, 'pv|home|incheon': 2 }, '20250204': { 'pv|home|seoul': 20, 'pv|home|incheon': 2, 'pv|home|ulsan': 3 } };
    assert.equal((await dataPost({ action: 'restore', source: 'dev', days })).status, 200);
    const one = await getAll('/api/stats?from=2025-02-03&to=2025-02-03', { cookie });
    assert.deepEqual(one.json.regions.rows.map(r => r.id), ['seoul']);
    assert.deepEqual(one.json.regions.hidden, { items: 2, count: 9, complement: 1 });
    const two = await getAll('/api/stats?from=2025-02-04&to=2025-02-04', { cookie });
    assert.deepEqual(two.json.regions.rows.map(r => r.id), ['seoul']);
    assert.deepEqual(two.json.regions.hidden, { items: 2, count: 5, complement: 0 });
    // 메뉴(지역과 무관한 화면 이름)는 숨기지 않아요
    assert.equal(one.json.pages.rows[0].count, 29);
  });

  test('사용자 지정 비교·급상승: 최소 건수·최소 증가·작은 비교값 숨김을 지켜요', async () => {
    // 비교 기간 2025-03-01 · 이번 기간 2025-03-08
    const prev = { 'it|situ|physical-assault': 10, 'it|situ|verbal-abuse': 3, 'it|benefit|special-leave': 8, 'it|situ|defamation': 1, 'pv|home|seoul': 30 };
    const cur = { 'it|situ|physical-assault': 30, 'it|situ|verbal-abuse': 11, 'it|benefit|special-leave': 10, 'it|situ|defamation': 2, 'it|type|counsel': 12, 'pv|home|seoul': 40 };
    assert.equal((await dataPost({ action: 'restore', source: 'dev', days: { '20250301': prev, '20250308': cur } })).status, 200);
    const bad = await call(adminStats, { url: '/api/stats?from=2025-03-08&to=2025-03-08&compare=custom&cfrom=2025-03-02&cto=2025-03-01', headers: { cookie } });
    assert.equal(bad.status, 400);
    const r = await getAll('/api/stats?from=2025-03-08&to=2025-03-08&compare=custom&cfrom=2025-03-01&cto=2025-03-01', { cookie });
    assert.equal(r.status, 200);
    assert.equal(r.json.compare.mode, 'custom');
    assert.equal(r.json.compare.hasData, true);
    assert.equal(r.json.compare.partial, false);
    const T = r.json.trending;
    assert.ok(T, '급상승이 있어요');
    const ids = T.rows.map(x => x.id);
    // 폭행 30(+20, 비교 10회 → 증가율 200%) · 지원 유형 12(비교 0 → 증가율 없음) · 폭언 11(비교 3회 → 값 숨김, 4로 보고 +7)
    assert.deepEqual(ids, ['physical-assault', 'counsel', 'verbal-abuse']);
    assert.equal(T.rows[0].rate, 200);
    assert.equal(T.rows[1].rate, null);
    assert.equal(T.rows[2].prev, null); assert.equal(T.rows[2].prevSmall, true); assert.equal(T.rows[2].gain, 7); assert.equal(T.rows[2].rate, null);
    // 1회 → 2회(명예훼손), 8회 → 10회(특별휴가)는 급상승이 아니에요
    assert.ok(!ids.includes('defamation') && !ids.includes('special-leave'));
    // 비교 기간 값이 5회 미만이면 항목 순위에서도 값이 숨겨져요
    const va = r.json.items.situ.rows.find(x => x.id === 'verbal-abuse');
    assert.equal(va.prev, null); assert.equal(va.prevSmall, true);
  });

  test('급상승: 비교 기간이 수집 시작 전에 걸치면(일부만 수집) 만들지 않아요', async () => {
    const kv = kvFromEnv();
    const since = await kv.cmd('GET', 'tc:dev:st:since');
    const r = await getAll(`/api/stats?from=${since}&to=${since}&compare=prev`, { cookie });
    assert.equal(r.json.compare.hasData, false);
    assert.equal(r.json.trending, null);
    const p = await getAll(`/api/stats?from=${since}&to=${ST_shift(since, 1)}&compare=custom&cfrom=${ST_shift(since, -1)}&cto=${since}`, { cookie });
    assert.equal(p.json.compare.partial, true);
    assert.equal(p.json.trending, null);
  });

  test('서비스 상태: 공개 홈페이지·공지 API·수집 API·마지막 기록일을 함께 알려요(값을 세지 않아요)', async () => {
    const r = await call(adminStats, { url: '/api/stats?status=1', headers: { cookie } });
    assert.equal(r.status, 200);
    assert.ok('publicSite' in r.json && 'collectApi' in r.json && 'publicApi' in r.json);
    assert.equal(r.json.publicSite.ok, false); // 시험에서는 공개 주소가 없어요
    assert.equal(r.json.lastRecordedDay, kstToday());
    // 수집 API는 GET에 405로만 답해요(저장소에 아무것도 쓰지 않아요)
    const g = await call(collect, { method: 'GET' });
    assert.equal(g.status, 405);
  });

  test('모든 기기 로그아웃: 그전 세션 쿠키는 더 이상 통하지 않아요', async () => {
    const r = await call(adminAuthApi, { method: 'POST', headers: asAdmin(), body: { action: 'logout-all' } });
    assert.equal(r.status, 200);
    assert.equal((await call(adminNotices, { headers: { cookie } })).status, 401);
  });

  test('로그인 실패가 반복되면 잠시 막아요', async () => {
    const H = { ...ORIGIN, 'x-forwarded-for': '10.0.0.77' };
    for (let i = 0; i < 5; i++) await call(adminAuthApi, { method: 'POST', headers: H, body: { action: 'login', password: 'nope' } });
    const r = await call(adminAuthApi, { method: 'POST', headers: H, body: { action: 'login', password: 'correct horse battery staple' } });
    assert.equal(r.status, 429);
  });

  // ── Vercel 계정 방식(비밀번호 없음): 서버가 Vercel 접속 보호를 직접 확인하고, 확인 안 되면 잠가요 ──
  const realFetch = global.fetch;
  const probeCalls = [];
  // 주소별로 ‘로그인 없이 열었을 때’의 응답을 흉내 내요
  const PROBE = {
    'vp-on.test': () => ({ status: 302, location: 'https://vercel.com/sso-api?url=https%3A%2F%2Fvp-on.test%2Findex.html' }),
    'vp-401.test': () => ({ status: 401 }),
    'vp-off.test': () => ({ status: 200 }),
    'vp-evil.test': () => ({ status: 302, location: 'https://evil.test/sso-api' }),
    'vp-down.test': () => { throw new Error('network'); }
  };
  const useVercelMode = () => {
    delete process.env.ADMIN_PASSWORD_HASH;
    process.env.VERCEL_ENV = 'preview';
    global.fetch = async (url, init) => {
      probeCalls.push([url, init && init.redirect, init && init.headers && init.headers.cookie]);
      const host = new URL(url).host;
      const r = (PROBE[host] || (() => { throw new Error('unexpected ' + url); }))();
      return { status: r.status, headers: new Headers(r.location ? { location: r.location } : {}), body: null };
    };
  };
  const restorePasswordMode = () => { global.fetch = realFetch; delete process.env.VERCEL_ENV; process.env.ADMIN_PASSWORD_HASH = HASH; };
  const V = host => ({ host, origin: 'https://' + host, 'x-tc-admin': '1', 'content-type': 'application/json' });

  test('Vercel 방식: 보호가 확인되면 비밀번호 없이 들어오고, 확인은 로그인 정보 없이 같은 주소로 해요', async () => {
    useVercelMode();
    assert.equal(adminAuth.mode(), 'vercel');
    const me = await call(adminAuthApi, { headers: { host: 'vp-on.test' } });
    assert.equal(me.json.authenticated, true);
    assert.equal(me.json.mode, 'vercel');
    assert.equal(me.json.protection, 'on');
    assert.equal(me.json.namespace, 'dev');
    assert.deepEqual(probeCalls[0], ['https://vp-on.test/index.html', 'manual', undefined]);
    const list = await call(adminNotices, { headers: { host: 'vp-on.test' } });
    assert.equal(list.status, 200);
    assert.match(list.headers['cache-control'], /no-store/);
    assert.equal(probeCalls.length, 1, '확인 결과는 잠시 기억해요');
    assert.equal((await call(adminNotices, { headers: { host: 'vp-401.test' } })).status, 200);
    assert.equal((await call(adminStats, { url: '/api/stats?from=2026-01-01', headers: { host: 'vp-on.test' } })).status, 200);
  });

  test('Vercel 방식: 바꾸는 요청은 여전히 요청 위조 방어를 거쳐요', async () => {
    const body = { action: 'create', data: { type: 'popup', style: 'plain', title: '위조 시험', body: '본문' } };
    assert.equal((await call(adminNotices, { method: 'POST', headers: { ...V('vp-on.test'), origin: 'https://evil.test' }, body })).status, 403);
    assert.equal((await call(adminNotices, { method: 'POST', headers: { ...V('vp-on.test'), 'x-tc-admin': '' }, body })).status, 403);
    assert.equal((await call(adminNotices, { method: 'POST', headers: { ...V('vp-on.test'), 'sec-fetch-site': 'cross-site' }, body })).status, 403);
    const ok = await call(adminNotices, { method: 'POST', headers: V('vp-on.test'), body });
    assert.equal(ok.status, 200);
    const arc = await call(adminNotices, { method: 'POST', headers: V('vp-on.test'), body: { action: 'archive', id: ok.json.notice.id, rev: ok.json.notice.rev } });
    assert.equal(arc.status, 200);
    const del = await call(adminNotices, { method: 'POST', headers: V('vp-on.test'), body: { action: 'purge', id: ok.json.notice.id, rev: arc.json.notice.rev } });
    assert.equal(del.status, 200);
  });

  test('Vercel 방식: 보호가 꺼졌거나 확인되지 않으면 모든 운영자 기능을 잠가요', async () => {
    for (const host of ['vp-off.test', 'vp-evil.test', 'vp-down.test']) {
      const r = await call(adminNotices, { headers: { host } });
      assert.equal(r.status, 503, host);
      assert.equal(r.json.error, 'protection_unconfirmed', host);
      assert.equal(r.json.protection, host === 'vp-off.test' ? 'off' : 'unknown', host);
      const w = await call(adminNotices, { method: 'POST', headers: V(host), body: { action: 'create', data: { type: 'popup', title: 'x', body: 'y' } } });
      assert.equal(w.status, 503, host);
      assert.equal((await call(adminStats, { url: '/api/stats?from=2026-01-01', headers: { host } })).status, 503, host);
      const me = await call(adminAuthApi, { headers: { host } });
      assert.equal(me.json.authenticated, false, host);
      assert.ok(me.json.message, host);
    }
  });

  test('Vercel 방식: 비밀번호 로그인은 받지 않아요', async () => {
    const r = await call(adminAuthApi, { method: 'POST', headers: V('vp-on.test'), body: { action: 'login', password: 'anything' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.error, 'password_not_used');
    assert.equal(r.headers['set-cookie'], undefined);
  });

  test('설정이 없거나 잘못되면 Vercel 방식으로 넘어가지 않고 막아요', async () => {
    delete process.env.VERCEL_ENV; // 로컬·알 수 없는 환경 + 비밀번호 없음
    assert.equal(adminAuth.mode(), null);
    assert.equal((await call(adminNotices, { headers: { host: 'vp-on.test' } })).status, 503);
    process.env.VERCEL_ENV = 'production';
    process.env.ADMIN_PASSWORD_HASH = 'not-a-valid-hash'; // 비밀번호를 두려다 잘못 넣은 경우
    assert.equal(adminAuth.mode(), null);
    const r = await call(adminNotices, { headers: { host: 'vp-on.test' } });
    assert.equal(r.status, 503);
    assert.equal(r.json.error, 'auth_not_configured');
    restorePasswordMode();
    assert.equal(adminAuth.mode(), 'password');
  });

  let failed = 0;
  for (const [name, fn] of results) {
    try { await fn(); console.log('✓', name); } catch (e) { failed++; console.error('✗', name, '\n ', e && e.message); }
  }
  if (failed) { console.error(`\n${failed}개 실패`); process.exit(1); }
  console.log(`\n운영 기능 점검 ${results.length}개 통과`);
})();
