// 운영자 공지·운영자 화면 브라우저 점검(Playwright) — 로컬 개발 서버(메모리 저장소)를 띄워 실제 화면으로 확인해요
//   node tools/notice-browser-qa.js            (Playwright 필요: npm install --no-save playwright && npx playwright install chromium)
//   QA_SCREEN_DIR=폴더 를 주면 PC·모바일 화면을 저장해요
// 운영 저장소·공개 사이트에는 닿지 않아요(tools/dev-server.js가 메모리 저장소로 공개 사이트·운영자 화면을 함께 띄워요).
'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PUB_PORT = 4391;
const ADM_PORT = 4392;
const PUB = `http://localhost:${PUB_PORT}`;
const ADM = `http://localhost:${ADM_PORT}`;
const PASSWORD = 'qa-local-password-' + Date.now();
const SHOTS = process.env.QA_SCREEN_DIR || '';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA_M = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const LETTER = '선생님도 힘들 수 있습니다.';
const DAY = 86400000;

const results = [];
function step(name) { results.push(name); console.log('✓', name); }
async function shot(page, name, opts) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + '.png'), ...(opts || {}) });
}

function startServer() {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, PUBLIC_PORT: String(PUB_PORT), ADMIN_PORT: String(ADM_PORT), TC_DEV_ADMIN_PASSWORD: PASSWORD };
    delete env.VERCEL; delete env.KV_REST_API_URL; delete env.KV_REST_API_TOKEN;
    const child = spawn(process.execPath, [path.join(ROOT, 'tools/dev-server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const timer = setTimeout(() => reject(new Error('개발 서버가 뜨지 않았어요: ' + out)), 20000);
    child.stdout.on('data', d => {
      out += d;
      if (out.includes(String(PUB_PORT)) && out.includes(String(ADM_PORT))) { clearTimeout(timer); resolve(child); }
    });
    child.stderr.on('data', d => { out += d; });
    child.on('exit', code => { clearTimeout(timer); reject(new Error('개발 서버 종료 ' + code + ': ' + out)); });
  });
}

const dialogOpen = page => page.evaluate(() => { const d = document.getElementById('notice-dialog'); return !!(d && d.open); });
const hideStore = page => page.evaluate(() => JSON.parse(localStorage.getItem('teacher-care-notice-hidden-v1') || '{}'));
async function expectNoPopup(page, ms, why) {
  await page.waitForTimeout(ms || 2500);
  assert.equal(await dialogOpen(page), false, why || '자동 팝업이 뜨면 안 돼요');
}
async function expectPopup(page, title, why) {
  await page.waitForSelector('#notice-dialog[open]', { timeout: 6000 }).catch(async () => {
    const dbg = await page.evaluate(async () => ({
      api: await fetch('/api/notices').then(r => r.json()).then(j => (j.notices || []).map(n => n.id + ':' + n.popup)).catch(e => String(e)),
      dialogs: [...document.querySelectorAll('dialog[open]')].map(d => d.id || d.className), body: document.body.className,
      page2: typeof App !== 'undefined' ? App.state.page + '/' + App.state.onboarding : null,
      hide: localStorage.getItem('teacher-care-notice-hidden-v1'), session: sessionStorage.getItem('teacher-care-notice-session-v1'),
      page: window.App && App.state.page, onboarding: window.App && App.state.onboarding, url: location.href
    })).catch(e => String(e));
    throw new Error((why || '자동 팝업') + '이 뜨지 않았어요\n' + JSON.stringify(dbg, null, 1));
  });
  if (title) assert.equal((await page.textContent('#tcn-title')).trim(), title);
}

(async () => {
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  const watch = (page, tag) => {
    page.on('pageerror', e => errors.push(`${tag} pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource: the server responded with a status of (401|404)/.test(m.text())) errors.push(`${tag} console: ${m.text()}`); });
  };
  try {
    // ── 운영자 화면: 로그인 없이 막힘 ──
    const anon = await browser.newContext({ userAgent: UA });
    const r401 = await anon.request.get(ADM + '/api/notices');
    assert.equal(r401.status(), 401);
    const rs401 = await anon.request.get(ADM + '/api/stats');
    assert.equal(rs401.status(), 401);
    const rPost = await anon.request.post(ADM + '/api/notices', { data: { action: 'create', data: { title: 'x', body: 'y' } }, headers: { 'X-TC-Admin': '1', Origin: ADM } });
    assert.equal(rPost.status(), 401);
    assert.match(r401.headers()['cache-control'], /no-store/);
    const pubAdmin = await anon.request.get(PUB + '/admin/index.html');
    assert.equal(pubAdmin.status(), 404, '공개 사이트에는 운영자 화면 파일이 없어야 해요');
    step('로그인 없이 운영자 API(목록·통계·쓰기) 401, 응답 no-store, 공개 사이트에 운영자 파일 없음');

    // ── 운영자 로그인 → 첫 공지 초안 확인 ──
    const admin = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });
    const adminCollect = []; // 운영자 화면·미리보기는 이용 통계를 보내면 안 돼요
    admin.on('request', r => { if (/\/api\/collect/.test(r.url())) adminCollect.push(r.url()); });
    const ap = await admin.newPage();
    watch(ap, 'admin');
    await ap.goto(ADM + '/');
    await ap.waitForSelector('#pw');
    await shot(ap, 'admin-login-pc');
    await ap.fill('#pw', 'wrong-password');
    await ap.click('#login-btn');
    await ap.waitForSelector('#login-err:not([hidden])');
    await ap.fill('#pw', PASSWORD);
    await ap.click('#login-btn');
    await ap.waitForSelector('.nav-links');
    const cookies = await admin.cookies();
    const sc = cookies.find(c => c.name === '__Host-tc_admin');
    assert.ok(sc && sc.httpOnly && sc.secure && sc.sameSite === 'Strict', '세션 쿠키 속성');
    step('운영자 로그인(틀린 비밀번호 거절 → 성공), 세션 쿠키 HttpOnly·Secure·SameSite=Strict');

    await ap.goto(ADM + '/#/notices');
    await ap.waitForSelector('table.tbl tbody tr');
    const rows = await ap.$$eval('table.tbl tbody tr', trs => trs.map(t => t.textContent));
    assert.equal(rows.length, 1);
    assert.ok(rows[0].includes(LETTER) && rows[0].includes('임시 저장'));
    const pubBefore = await (await anon.request.get(PUB + '/api/notices')).json();
    assert.deepEqual(pubBefore.notices, [], '초안은 공개 API에 나오면 안 돼요');
    step('첫 공지(제작자의 편지)는 ‘임시 저장’으로 준비되고 공개 API에는 없어요');

    // 편집 화면 + 미리보기(공개 화면과 같은 파일, sandbox iframe)
    await ap.click('table.tbl tbody tr a');
    await ap.waitForSelector('#f-title');
    const frame = ap.frameLocator('#pv-frame');
    await frame.locator('#notice-dialog[open] #tcn-title').waitFor({ timeout: 6000 });
    assert.equal((await frame.locator('#tcn-title').textContent()).trim(), LETTER);
    assert.equal(await frame.locator('.tcn-kicker').textContent(), '제작자의 편지');
    assert.equal(await frame.locator('.tcn-sign').innerHTML(), '선생님의 곁에.<br>진진쌤 드림.', '서명은 두 줄로 나눠 보여요');
    await ap.fill('#f-title', LETTER + ' (미리보기 확인)');
    await ap.waitForTimeout(400);
    assert.equal((await frame.locator('#tcn-title').textContent()).trim(), LETTER + ' (미리보기 확인)');
    assert.equal(await ap.evaluate(() => document.activeElement && document.activeElement.id), 'f-title', '미리보기가 입력 칸 초점을 빼앗으면 안 돼요');
    await ap.fill('#f-title', LETTER);
    await ap.waitForTimeout(300);
    await shot(ap, 'admin-editor-pc', { fullPage: false });
    await ap.click('[data-device="mobile"]');
    await ap.waitForTimeout(500);
    await shot(ap, 'admin-editor-pc-mobile-preview');
    await ap.click('[data-device="pc"]');
    assert.deepEqual(adminCollect, [], '미리보기는 공지 반응·이용 통계를 보내지 않아요');
    step('편집 화면: 미리보기가 공개 화면과 같은 창(편지형·서명)을 그리고, 입력하는 동안 바로 바뀌며 초점을 빼앗지 않아요 · 통계 전송 없음');

    // 게시(종료 30일 뒤, KST 입력)
    const endKst = new Date(Date.now() + 30 * DAY + 9 * 3600e3).toISOString().slice(0, 16);
    await ap.fill('#f-end', endKst);
    await ap.click('[data-ed="publish"]');
    await ap.waitForSelector('#confirm[open]');
    const confirmText = await ap.textContent('#confirm');
    assert.ok(confirmText.includes('지금 게시할까요?') && confirmText.includes('1분 안에'));
    await shot(ap, 'admin-publish-confirm-pc');
    await ap.click('#confirm-ok');
    await ap.waitForFunction(() => document.querySelector('.page-meta .badge') && document.querySelector('.page-meta .badge').textContent.includes('게시 중'), null, { timeout: 6000 });
    const pub = await (await anon.request.get(PUB + '/api/notices')).json();
    assert.equal(pub.notices.length, 1);
    const n0 = pub.notices[0];
    assert.equal(n0.title, LETTER);
    assert.equal(n0.popup, true);
    for (const k of ['memo', 'status', 'rev', 'createdAt', 'updatedAt', 'seed', 'keepInList', 'endAt']) assert.equal(n0[k], undefined, '공개 응답에 ' + k + '가 있으면 안 돼요');
    const letterId = n0.id;
    // 게시 종료 일시가 KST로 저장됐는지(입력한 시·분 그대로)
    const one = await (await ap.request.get(ADM + '/api/notices?id=' + letterId)).json();
    assert.equal(new Date(Date.parse(one.notice.endAt) + 9 * 3600e3).toISOString().slice(0, 16), endKst);
    step('게시: 확인 창 → 게시 중, 공개 API에는 공개용 칸만(메모·상태·이력 없음), 종료 일시는 입력한 한국 시간 그대로');

    // ── 공개 사이트: 첫 방문 → 지역 선택 → 홈에서 한 번 ──
    const c1 = await browser.newContext({ userAgent: UA, viewport: { width: 1280, height: 860 } });
    // 공지 반응 통계(형식 2): 보낸 내용을 기록해 확인해요(공지 id와 동작만)
    await c1.addInitScript(() => { window.__nt = []; const o = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = (u, b) => { if (b && b.text) b.text().then(t => { const j = JSON.parse(t); if (j.t === 'nt') window.__nt.push(j); }); return o(u, b); }; });
    const ntOf = async pg => { await pg.waitForTimeout(150); return pg.evaluate(() => window.__nt.map(x => `${x.a}:${Object.keys(x).sort().join(',')}`)); };
    const p1 = await c1.newPage();
    watch(p1, 'public');
    await p1.goto(PUB + '/');
    await p1.waitForSelector('.region-card');
    await expectNoPopup(p1, 2500, '지역 선택 첫 화면에서는 팝업이 뜨면 안 돼요');
    await p1.click('.region-card >> nth=0');
    await expectPopup(p1, LETTER, '지역을 고른 뒤 홈');
    assert.equal(await p1.textContent('.tcn-kicker'), '제작자의 편지');
    assert.equal(await p1.evaluate(() => document.activeElement && document.activeElement.id), 'tcn-title', '창이 열리면 제목에 초점');
    assert.equal((await p1.textContent('#tcn-dismiss')).trim(), '7일간 보지 않기');
    await shot(p1, 'public-popup-pc');
    await p1.keyboard.press('Escape');
    await p1.waitForTimeout(200);
    assert.equal(await dialogOpen(p1), false);
    const h1 = (await hideStore(p1))[letterId];
    assert.ok(h1 && h1.u > Date.now() + 6.9 * DAY && h1.u < Date.now() + 7.1 * DAY, 'Esc 닫기 = 7일 숨김');
    assert.deepEqual(await ntOf(p1), ['show:a,id,t', 'hide7:a,id,t'], '공지 반응: 노출·7일 숨김(공지 id·동작만)');
    step('첫 방문: 지역 선택 화면에서는 안 뜨고, 지역을 고른 뒤 홈에서 한 번 떠요(제목 초점) · Esc 닫기 = 7일 숨김 · 반응은 id·동작 건수만');

    // 메뉴 이동·뒤로가기·지역 변경·새로고침에서 다시 안 뜸
    await p1.evaluate(() => App.nav('care'));
    await p1.waitForTimeout(300);
    await p1.goBack();
    await expectNoPopup(p1, 1500, '뒤로가기로 홈에 와도 다시 뜨면 안 돼요');
    await p1.evaluate(() => App.setRegion('busan', true));
    await expectNoPopup(p1, 1500, '지역을 바꿔도 다시 뜨면 안 돼요');
    await p1.reload();
    await expectNoPopup(p1, 2500, '새로고침해도 다시 뜨면 안 돼요');
    step('메뉴 이동·뒤로가기·지역 변경·새로고침에서 다시 뜨지 않아요');

    // 하단 공지사항에서 다시 읽기(숨김 설정은 그대로)
    await p1.locator('.tcn-flink').first().scrollIntoViewIfNeeded();
    const flinkText = await p1.textContent('.tcn-flink');
    assert.ok(flinkText.includes('제작자의 편지') && flinkText.includes(LETTER));
    await p1.click('.tcn-flink');
    await expectPopup(p1, LETTER, '하단 공지사항');
    assert.equal(await p1.$('#tcn-never'), null, '하단에서 연 창에는 숨김 선택이 없어요');
    await shot(p1, 'public-footer-reread-pc');
    await p1.click('[data-tcn="close"].tcn-btn');
    await p1.waitForTimeout(150);
    assert.equal(await p1.evaluate(() => document.activeElement && document.activeElement.classList.contains('tcn-flink')), true, '닫으면 하단 공지 버튼으로 초점');
    assert.deepEqual((await hideStore(p1))[letterId], h1, '하단에서 읽어도 숨김 설정은 그대로');
    assert.deepEqual((await ntOf(p1)).map(x => x.split(':')[0]), ['reopen', 'close'], '새로고침 뒤: 하단에서 다시 봄·닫기');
    step('하단 ‘공지사항’에서 다시 읽기(제작자의 편지 표시) · 닫으면 초점 복귀 · 숨김 설정은 바뀌지 않아요');

    // 7일이 지나면 다시(게시 중일 때만)
    await p1.evaluate(id => { const s = JSON.parse(localStorage.getItem('teacher-care-notice-hidden-v1')); s[id].u = Date.now() - 1000; localStorage.setItem('teacher-care-notice-hidden-v1', JSON.stringify(s)); }, letterId);
    const p1b = await c1.newPage();
    await p1b.goto(PUB + '/');
    await expectPopup(p1b, LETTER, '7일 지난 뒤 새 접속');
    step('7일 숨김이 끝나면 새 접속의 홈에서 다시 떠요');

    // ‘다시 보지 않기’ = 계속 숨김
    await p1b.check('#tcn-never');
    assert.equal((await p1b.textContent('#tcn-dismiss')).trim(), '다시 보지 않기');
    await p1b.click('#tcn-dismiss');
    assert.deepEqual((await hideStore(p1b))[letterId], { f: 1 });
    const p1c = await c1.newPage();
    await p1c.goto(PUB + '/');
    await expectNoPopup(p1c, 2500, '다시 보지 않기 뒤에는 뜨면 안 돼요');
    assert.deepEqual((await ntOf(p1b)).map(x => x.split(':')[0]), ['show', 'never']);
    step('‘이 공지 다시 보지 않기’를 고르고 닫으면 계속 숨겨요(버튼 글자도 바뀜)');

    // 저장된 지역으로 바로 홈 · 공통 모드 · 공유 주소(세부 화면)
    const c2 = await browser.newContext({ userAgent: UA, viewport: { width: 1280, height: 860 } });
    await c2.addInitScript(() => { if (!sessionStorage.getItem('qa-init')) { localStorage.setItem('teacher-care-region', 'seoul'); sessionStorage.setItem('qa-init', '1'); } });
    const p2 = await c2.newPage();
    watch(p2, 'public-saved');
    await p2.goto(PUB + '/');
    await expectPopup(p2, LETTER, '저장된 지역으로 바로 홈');
    await p2.keyboard.press('Escape');
    const c3 = await browser.newContext({ userAgent: UA });
    const p3 = await c3.newPage();
    await p3.goto(PUB + '/?region=common');
    await expectPopup(p3, LETTER, '공통 모드 홈');
    const c4 = await browser.newContext({ userAgent: UA });
    const p4 = await c4.newPage();
    await p4.goto(PUB + '/?region=seoul&page=care');
    await expectNoPopup(p4, 2500, '세부 화면 공유 주소로 들어오면 뜨면 안 돼요');
    await p4.evaluate(() => App.nav('home'));
    await expectNoPopup(p4, 1500, '공유 주소로 들어온 접속은 홈으로 가도 뜨면 안 돼요');
    const c4b = await browser.newContext({ userAgent: UA });
    const p4b = await c4b.newPage();
    await p4b.goto(PUB + '/?region=seoul&page=guide&situ=' + encodeURIComponent(await p4.evaluate(() => (typeof SITUS !== 'undefined' && SITUS[0] ? SITUS[0].id : ''))));
    await expectNoPopup(p4b, 2000, '상황 공유 주소');
    step('저장된 지역 바로 홈·공통 모드 홈에서는 뜨고, 세부 화면 공유 주소로 들어온 접속에서는 뜨지 않아요');

    // 새로고침(닫지 않은 채) → 같은 탭에서는 다시 안 뜸
    const c5 = await browser.newContext({ userAgent: UA });
    const p5 = await c5.newPage();
    await p5.goto(PUB + '/?region=common');
    await expectPopup(p5, LETTER);
    await p5.reload();
    await expectNoPopup(p5, 2500, '같은 탭 새로고침');
    step('팝업을 닫지 않고 새로고침해도 같은 탭에서는 다시 뜨지 않아요');

    // 모바일: 높이·안쪽 스크롤·아래 닫기 영역
    for (const [w, h, tag] of [[390, 844, 'mobile'], [360, 640, 'mobile-small']]) {
      const cm = await browser.newContext({ userAgent: UA_M, viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      const pm = await cm.newPage();
      watch(pm, tag);
      await pm.goto(PUB + '/?region=common');
      await expectPopup(pm, LETTER, tag);
      const box = await pm.evaluate(() => {
        const d = document.getElementById('notice-dialog').getBoundingClientRect();
        const f = document.querySelector('.tcn-foot').getBoundingClientRect();
        const x = document.querySelector('.tcn-x').getBoundingClientRect();
        const s = document.querySelector('.tcn-scroll');
        return { top: d.top, bottom: d.bottom, left: d.left, right: d.right, footBottom: f.bottom, footTop: f.top, xTop: x.top, scroll: s.scrollHeight > s.clientHeight, vw: innerWidth, vh: innerHeight, docW: document.documentElement.scrollWidth };
      });
      assert.ok(box.top >= 0 && box.bottom <= box.vh && box.left >= 0 && box.right <= box.vw, tag + ' 창이 화면 안에');
      assert.ok(box.footBottom <= box.vh && box.xTop >= 0, tag + ' 닫기 영역이 보여요');
      assert.ok(box.scroll, tag + ' 본문은 안쪽에서 스크롤');
      assert.ok(box.docW <= box.vw, tag + ' 가로 넘침 없음');
      await shot(pm, 'public-popup-' + tag);
      await pm.locator('.tcn-scroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
      await shot(pm, 'public-popup-' + tag + '-scrolled');
      await pm.click('#tcn-dismiss');
      await cm.close();
    }
    step('모바일 390×844·360×640: 창이 화면 안에, 제목 줄·아래 닫기 영역은 늘 보이고 본문만 스크롤, 가로 넘침 없음');

    // 공지 두 개: 자동 팝업은 하나만, 새 공지(새 id)는 다시 떠요
    const api = (body) => ap.request.post(ADM + '/api/notices', { data: body, headers: { 'X-TC-Admin': '1', Origin: ADM } });
    const created = await (await api({ action: 'create', data: { type: 'popup', style: 'plain', title: '[시험] 새 공지', body: '두 번째 공지 본문이에요.\n\n**굵게** 표시와 <b>태그</b>는 글자로.', priority: 9, link: { label: '회복·보호 보기', url: '?region=common&page=care' } } })).json();
    const pubd = await (await api({ action: 'publish', id: created.notice.id, rev: created.notice.rev })).json();
    assert.equal(pubd.notice.state, 'live');
    const p1d = await c1.newPage(); // 편지를 계속 숨긴 기기
    await p1d.goto(PUB + '/');
    await expectPopup(p1d, '[시험] 새 공지', '새 id 공지');
    assert.equal(await p1d.locator('#notice-dialog .tcn-text b').count(), 0, '본문 HTML은 글자로');
    assert.equal(await p1d.locator('#notice-dialog .tcn-text strong').count(), 1);
    assert.equal(await p1d.locator('#notice-dialog .tcn-link-row a').getAttribute('href'), '?region=common&page=care');
    await shot(p1d, 'public-popup-plain-pc');
    await p1d.keyboard.press('Escape');
    const c6 = await browser.newContext({ userAgent: UA });
    const p6 = await c6.newPage();
    await p6.goto(PUB + '/?region=common');
    await expectPopup(p6, '[시험] 새 공지', '우선순위·최근 시작 순');
    await p6.waitForTimeout(1500);
    assert.equal(await p6.locator('dialog[open]').count(), 1, '자동 팝업은 한 번에 하나');
    const flist = await p6.$$eval('.tcn-flink', b => b.length);
    assert.equal(flist, 2, '하단 공지사항에는 둘 다');
    step('게시 중인 팝업이 둘이면 하나만 떠요(우선순위·최근 시작 순) · 다른 공지는 하단 목록에 · 새 공지(새 id)는 편지를 숨긴 기기에도 떠요 · 본문 HTML은 글자로');

    // 내용 수정(같은 id)은 숨긴 기기에 다시 안 뜸 · 종료하면 사라짐
    const upd = await (await api({ action: 'update', id: created.notice.id, rev: pubd.notice.rev, data: { ...pubd.notice, body: '고친 본문이에요.' } })).json();
    const p1e = await c1.newPage();
    await p1e.goto(PUB + '/');
    await expectNoPopup(p1e, 2500, '같은 공지를 고쳐도 숨긴 기기에는 다시 뜨면 안 돼요');
    await api({ action: 'end', id: created.notice.id, rev: upd.notice.rev });
    const after = await (await anon.request.get(PUB + '/api/notices')).json();
    assert.deepEqual(after.notices.map(n => n.id), [letterId]);
    const c7 = await browser.newContext({ userAgent: UA });
    const p7 = await c7.newPage();
    await p7.goto(PUB + '/?region=common');
    await expectPopup(p7, LETTER, '종료 후 남은 공지');
    assert.equal(await p7.$$eval('.tcn-flink', b => b.length), 1, '종료한 공지는 하단 목록에서도 빠져요');
    step('게시 중인 공지를 고쳐도(같은 id) 숨긴 기기에는 다시 안 뜨고, 종료하면 공개 사이트에서 사라져요(재배포 없음)');

    // 예약 게시(KST): 시작 전에는 안 보임
    const sched = await (await api({ action: 'create', data: { type: 'general', title: '[시험] 예약 공지', body: '예약 본문', startAt: new Date(Date.now() + 2 * 3600e3).toISOString() } })).json();
    const sp = await (await api({ action: 'publish', id: sched.notice.id, rev: sched.notice.rev })).json();
    assert.equal(sp.notice.state, 'scheduled');
    assert.ok(!(await (await anon.request.get(PUB + '/api/notices')).json()).notices.some(n => n.id === sched.notice.id));
    step('예약 게시: 시작 시각 전에는 공개 API·화면에 나오지 않아요');

    // 저장소 장애: 화면·긴급 경로는 그대로, 공지만 없음
    await anon.request.get(PUB + '/__dev/store?mode=down');
    const c8 = await browser.newContext({ userAgent: UA });
    const p8 = await c8.newPage();
    watch(p8, 'public-down');
    await p8.goto(PUB + '/?region=seoul');
    await p8.waitForSelector('#main, main');
    await expectNoPopup(p8, 2500, '저장소 장애');
    assert.equal(await p8.evaluate(() => document.getElementById('notice-footer').innerHTML.trim()), '');
    assert.ok((await p8.textContent('body')).length > 500, '홈 내용이 그려져야 해요');
    await p8.evaluate(() => App.nav('proc'));
    await p8.waitForTimeout(300);
    assert.equal(await p8.evaluate(() => App.state.page), 'proc');
    const adminDown = await ap.request.get(ADM + '/api/notices');
    assert.equal(adminDown.status(), 503);
    await anon.request.get(PUB + '/__dev/store?mode=memory');
    step('저장소 장애: 공개 사이트 홈·대응 절차는 그대로, 공지만 안 보여요 · 운영자 API는 503 안내');

    // ── 운영자 화면 캡처: 대시보드·이용 분석·공지 목록·설정 (PC·모바일) ──
    await ap.goto(ADM + '/#/dashboard');
    await ap.waitForSelector('#dash-chart svg');
    const today = await ap.$eval('.tile .tile-value', el => el.textContent);
    assert.ok(/\d/.test(today), '오늘 방문자 수가 집계돼요(브라우저 점검 방문)');
    await shot(ap, 'admin-dashboard-pc', { fullPage: true });
    await ap.hover('#dash-chart svg', { position: { x: 600, y: 120 } });
    await shot(ap, 'admin-dashboard-pc-hover');
    await ap.goto(ADM + '/#/analytics');
    await ap.waitForSelector('#an-chart svg');
    await shot(ap, 'admin-analytics-pc', { fullPage: true });
    const [dl] = await Promise.all([ap.waitForEvent('download'), ap.click('[data-act="csv-daily"]')]);
    const csvText = fs.readFileSync(await dl.path(), 'utf8');
    assert.ok(csvText.startsWith('﻿날짜(KST)'), 'CSV(BOM·머리글)');
    await ap.goto(ADM + '/#/notices');
    await ap.waitForSelector('table.tbl');
    await shot(ap, 'admin-notices-pc', { fullPage: true });
    await ap.goto(ADM + '/#/settings');
    await ap.waitForSelector('.kv');
    await shot(ap, 'admin-settings-pc', { fullPage: true });
    step('운영자 화면: 대시보드·이용 분석(그래프·CSV 내려받기)·공지 목록·설정이 열려요');

    const am = await browser.newContext({ userAgent: UA_M, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await am.addCookies(cookies.map(c => ({ ...c })));
    const amp = await am.newPage();
    watch(amp, 'admin-mobile');
    await amp.goto(ADM + '/#/dashboard');
    await amp.waitForSelector('#dash-chart svg');
    assert.ok(await amp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '운영자 화면 모바일 가로 넘침 없음');
    await shot(amp, 'admin-dashboard-mobile', { fullPage: true });
    await amp.goto(ADM + '/#/notices/' + encodeURIComponent(letterId));
    await amp.waitForSelector('#f-title');
    await amp.frameLocator('#pv-frame').locator('#notice-dialog[open] #tcn-title').waitFor({ timeout: 6000 });
    assert.equal(await amp.getAttribute('[data-device="mobile"]', 'aria-pressed'), 'true', '좁은 화면에서는 모바일 미리보기부터');
    assert.ok(await amp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '편집 화면 모바일 가로 넘침 없음');
    await shot(amp, 'admin-editor-mobile', { fullPage: true });
    await amp.goto(ADM + '/#/notices');
    await amp.waitForSelector('table.tbl');
    await shot(amp, 'admin-notices-mobile', { fullPage: true });
    step('운영자 화면 모바일(390): 메뉴가 위로, 편집·미리보기가 위아래로 쌓이고 가로 넘침 없음');

    // 로그아웃
    await ap.goto(ADM + '/#/settings');
    await ap.waitForSelector('[data-act="logout"]');
    await ap.click('.page [data-act="logout"]');
    await ap.waitForSelector('#pw');
    assert.equal((await ap.request.get(ADM + '/api/notices')).status(), 401);
    step('로그아웃하면 운영자 API가 다시 막혀요');

    assert.deepEqual(errors, [], '화면 오류: ' + errors.join('\n'));
    step('공개 사이트·운영자 화면에 스크립트 오류·CSP 위반 없음');
    console.log(`\n공지·운영자 화면 브라우저 점검 ${results.length}개 통과`);
  } finally {
    await browser.close();
    server.kill();
  }
})().catch(e => { console.error('✗', e && e.stack || e); process.exit(1); });
