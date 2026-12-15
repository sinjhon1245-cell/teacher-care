// 이용 분석·데이터 관리(v1.1) 브라우저 점검(Playwright) — 로컬 개발 서버(메모리 저장소)에 3년 가까운 시험 집계를 넣고 실제 화면으로 확인해요
//   node tools/stats-browser-qa.js            (Playwright 필요: npm install --no-save playwright && npx playwright install chromium)
//   QA_SCREEN_DIR=폴더 를 주면 PC·모바일 화면을 저장해요
// 운영 저장소·공개 사이트에는 닿지 않아요. 시험 집계는 화면의 ‘복원’ API로 메모리 저장소에만 넣어요.
'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PUB_PORT = 4393;
const ADM_PORT = 4394;
const ADM = `http://localhost:${ADM_PORT}`;
const PASSWORD = 'qa-local-password-' + Date.now();
const SHOTS = process.env.QA_SCREEN_DIR || '';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA_M = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const SINCE = '2024-03-01';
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
    delete env.VERCEL; delete env.VERCEL_ENV; delete env.KV_REST_API_URL; delete env.KV_REST_API_TOKEN;
    const child = spawn(process.execPath, [path.join(ROOT, 'tools/dev-server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const timer = setTimeout(() => reject(new Error('개발 서버가 뜨지 않았어요: ' + out)), 20000);
    child.stdout.on('data', d => { out += d; if (out.includes(String(PUB_PORT)) && out.includes(String(ADM_PORT))) { clearTimeout(timer); resolve(child); } });
    child.stderr.on('data', d => { out += d; });
    child.on('exit', code => { clearTimeout(timer); reject(new Error('개발 서버 종료 ' + code + ': ' + out)); });
  });
}
const shift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
// 화면(admin.js)과 같은 규칙의 확인값
function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
const shaOf = doc => { const o = { ...doc }; delete o.integrity; return crypto.createHash('sha256').update(canonical(o)).digest('hex'); };
function parseCsv(text) { return text.replace(/^﻿/, '').trim().split(/\r\n/).map(l => l.split(',')); }

// 시험 집계(정해 둔 난수): 3년 가까이, 기록 없는 날도 섞어요
function seedDays(today) {
  let s = 11; const rnd = n => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; };
  const pages = ['home', 'proc', 'guide', 'care', 'support']; const regions = ['seoul', 'incheon', 'busan', 'gyeonggi'];
  const situ = ['physical-assault', 'verbal-abuse', 'defamation'];
  const days = {}; const sum = { visits: 0, uv: 0, pv: 0, it: 0, byYear: {} };
  for (let d = SINCE; d < today; d = shift(d, 1)) {
    if (rnd(9) === 0) continue;
    const h = {};
    const add = (f, n) => { if (n > 0) h[f] = (h[f] || 0) + n; };
    add('ss|mobile|direct', 1 + rnd(12)); add('ss|desktop|search', rnd(4)); add('uv|mobile', 1 + rnd(8)); add('uv|desktop', rnd(3));
    add(`pv|${pages[rnd(pages.length)]}|${regions[rnd(regions.length)]}`, 1 + rnd(15)); add('pv|landing|-', 1 + rnd(5));
    add(`it|situ|${situ[rnd(situ.length)]}`, rnd(7)); add('it|benefit|special-leave', rnd(3));
    days[d.replace(/-/g, '')] = h;
    const y = d.slice(0, 4);
    sum.byYear[y] = sum.byYear[y] || 0;
    for (const [k, v] of Object.entries(h)) {
      if (k.startsWith('ss|')) { sum.visits += v; sum.byYear[y] += v; }
      if (k.startsWith('uv|')) sum.uv += v;
      if (k.startsWith('pv|')) sum.pv += v;
      if (k.startsWith('it|')) sum.it += v;
    }
  }
  return { days, sum };
}

(async () => {
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  const watch = (page, tag) => {
    page.on('pageerror', e => errors.push(`${tag} pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource: the server responded with a status of (401|404)/.test(m.text())) errors.push(`${tag} console: ${m.text()}`); });
  };
  const num = t => Number(String(t).replace(/[^\d]/g, ''));
  try {
    const admin = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const ap = await admin.newPage();
    watch(ap, 'admin');
    await ap.goto(ADM + '/');
    await ap.waitForSelector('#pw');
    await ap.fill('#pw', PASSWORD);
    await ap.click('#login-btn');
    await ap.waitForSelector('.nav-links');
    const navText = await ap.textContent('.nav-links');
    for (const l of ['한눈에 보기', '상세 이용 분석', '공지 관리', '데이터 관리', '설정']) assert.ok(navText.includes(l), l);
    step('운영자 메뉴: 한눈에 보기·상세 이용 분석·공지 관리·데이터 관리·설정');

    // ── 시험 집계 넣기(화면의 복원 API · 메모리 저장소) ──
    const today = kstToday();
    const { days, sum } = seedDays(today);
    const entries = Object.entries(days);
    for (let i = 0; i < entries.length; i += 300) {
      const r = await ap.evaluate(async body => (await fetch('/api/data', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-TC-Admin': '1' }, body: JSON.stringify(body) })).json(),
        { action: 'restore', source: 'dev', days: Object.fromEntries(entries.slice(i, i + 300)) });
      assert.ok(r.newDays > 0, JSON.stringify(r));
    }
    step(`시험 집계 ${entries.length}일(${SINCE}부터, 기록 없는 날 섞음)을 메모리 저장소에 복원`);

    // ── 한눈에 보기 ──
    await ap.goto(ADM + '/#/dashboard');
    await ap.reload(); // 같은 주소(#)로는 다시 그리지 않아서 새로 불러요
    await ap.waitForSelector('#dash-chart svg');
    assert.equal(await ap.locator('.tiles-5 .tile').count(), 5);
    const allTile = ap.locator('.tiles-5 .tile').nth(4);
    assert.ok((await allTile.textContent()).includes('전체 기간'));
    assert.equal(num(await allTile.locator('.tile-value').textContent()), sum.uv, '전체 기간 일별 방문자 합계');
    assert.ok((await allTile.textContent()).includes(SINCE.replace(/-/g, '.')));
    const keep = await ap.textContent('#dash-keep >> xpath=ancestor::section');
    assert.ok(keep.includes('영구 보존') && keep.includes('백업할 때예요'), keep);
    await shot(ap, 'v11-dashboard-pc', { fullPage: true });
    step('한눈에 보기: 오늘·어제·7일·30일·전체 기간 5칸, 전체 기간 = 수집 시작일부터 일별 방문자 합계, 수집·보존 상태(백업 알림)');

    // ── 상세 이용 분석: 기간·비교·CSV ──
    await ap.goto(ADM + '/#/analytics');
    await ap.waitForSelector('#an-chart svg');
    const settle = async () => { await ap.waitForFunction(() => !document.querySelector('.page.is-loading') && document.querySelector('#an-chart svg')); };
    const meta = () => ap.textContent('.page-meta');
    const tileNum = async i => num(await ap.locator('.tiles .tile .tile-value').nth(i).textContent());
    const expect = { today: [today, today], yesterday: [shift(today, -1), shift(today, -1)], 7: [shift(today, -6), today], 30: [shift(today, -29), today], 90: [shift(today, -89), today], 365: [shift(today, -364), today] };
    for (const [k, [f, t]] of Object.entries(expect)) {
      await ap.click(`[data-period="${k}"]`);
      await settle();
      assert.ok((await meta()).includes(`${f.replace(/-/g, '.')} ~ ${t.replace(/-/g, '.')}`), `${k}: ${await meta()}`);
    }
    await ap.click('[data-period="all"]');
    await settle();
    assert.ok((await meta()).startsWith(`${SINCE.replace(/-/g, '.')} ~ ${today.replace(/-/g, '.')}`), await meta());
    assert.equal((await ap.textContent('.card .card-title >> nth=0')).trim(), '월별 추이', '400일 넘으면 월별');
    assert.equal(await tileNum(1), sum.visits, '전체 기간 방문 합계');
    assert.equal(await tileNum(2), sum.pv);
    assert.equal(await ap.locator('[data-compare]').count(), 0, '전체 기간에는 비교 없음');
    const yearRows = await ap.locator('.card:has(h2:text("연도별 · 월별 합계")) .table-scroll >> nth=0 >> tbody tr').count();
    assert.equal(yearRows, Number(today.slice(0, 4)) - 2024 + 1);
    await shot(ap, 'v11-analytics-all-pc', { fullPage: true });
    // CSV 4종
    const grab = async act => { const [dl] = await Promise.all([ap.waitForEvent('download'), ap.click(`[data-act="${act}"]`)]); return { name: dl.suggestedFilename(), text: fs.readFileSync(await dl.path(), 'utf8') }; };
    const daily = await grab('csv-daily');
    const dRows = parseCsv(daily.text);
    assert.equal(dRows[0][0], '날짜(KST)');
    const span = Math.round((Date.parse(today) - Date.parse(SINCE)) / DAY) + 1;
    assert.equal(dRows.filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r[0])).length, span, '전체 기간 일별 CSV는 날마다 한 줄');
    assert.equal(dRows.filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r[0])).reduce((a, r) => a + Number(r[2] || 0), 0), sum.visits);
    const monthly = parseCsv((await grab('csv-monthly')).text);
    assert.equal(monthly[0][0], '월(KST)');
    assert.equal(monthly.filter(r => /^\d{4}-\d{2}$/.test(r[0])).reduce((a, r) => a + Number(r[2] || 0), 0), sum.visits, '월별 합 = 전체');
    const yearly = parseCsv((await grab('csv-yearly')).text);
    for (const [y, v] of Object.entries(sum.byYear)) assert.equal(Number(yearly.find(r => r[0] === y)[2]), v, '연도별 ' + y);
    const items = parseCsv((await grab('csv-rank')).text);
    items.filter(r => r[0] && r[0].includes('펼친 횟수') && !String(r[1]).includes('5회 미만')).forEach(r => assert.ok(Number(r[2]) >= 5, '이름이 보이는 항목은 5회 이상: ' + r.join(',')));
    step('상세 이용 분석: 오늘·어제·7·30·90일·1년 범위, 전체 기간(수집 시작일부터 · 월별 추이), CSV 일별(날마다 한 줄)·월별·연도별 합계가 원본과 같고 항목 CSV는 5회 미만 숨김');

    await ap.click('[data-period="year"]');
    await settle();
    await ap.selectOption('#r-year', '2025');
    await settle();
    assert.ok((await meta()).startsWith('2025.01.01 ~ 2025.12.31'), await meta());
    assert.equal(await tileNum(1), sum.byYear['2025']);
    assert.equal((await ap.textContent('.card .card-title >> nth=0')).trim(), '일별 추이');
    await ap.click('[data-compare="yoy"]');
    await settle();
    const sub = await ap.locator('.tiles .tile').nth(1).textContent();
    assert.ok(sub.includes('전년 같은 기간') && sub.includes('일부만 수집됨'), sub);
    await ap.click('[data-compare="prev"]');
    await settle();
    assert.ok((await ap.locator('.tiles .tile').nth(1).textContent()).includes('이전 기간'));
    assert.ok(await ap.locator('.rank-value small').count() > 0, '순위에 변화 표시');
    await ap.click('[data-compare=""]');
    await settle();
    await ap.click('[data-period="custom"]');
    await ap.fill('#r-from', '2024-06-01');
    await ap.fill('#r-to', '2026-06-30');
    await ap.click('#range-form button[type="submit"]');
    await settle();
    assert.ok((await meta()).startsWith('2024.06.01 ~ 2026.06.30'), await meta());
    step('연도별(2025)·전년 같은 기간 비교(일부만 수집됨 표시)·이전 기간 비교(순위 변화)·사용자 지정(2년, 길이 제한 없음)');

    // ── 데이터 관리 ──
    await ap.goto(ADM + '/#/data');
    await ap.waitForSelector('#dm-keep');
    const dmText = await ap.textContent('.page');
    assert.ok(dmText.includes('영구 보존 · 자동 삭제 없음'));
    assert.ok(dmText.includes(`기록이 있는 날 ${entries.length.toLocaleString('ko-KR')}일`), '기록이 있는 날');
    assert.ok(/만료가 남은 기록\s*없음/.test(dmText));
    assert.ok(!/삭제|지우기/.test(await ap.locator('button').allTextContents().then(a => a.join(' '))), '지우는 단추 없음');
    await ap.click('[data-dm="verify"]');
    await ap.waitForFunction(() => /확인했어요/.test(document.getElementById('dm-check-msg').textContent));
    assert.ok((await ap.textContent('#dm-check-msg')).includes('모두 원본과 같아요'));
    await shot(ap, 'v11-data-pc', { fullPage: true });
    step('데이터 관리: 영구 보존·기록이 있는 날·만료 없음 표시, 지우는 단추 없음, 요약 검증 모두 일치');

    const [bdl] = await Promise.all([ap.waitForEvent('download'), ap.click('[data-dm="backup"]')]);
    const bpath = await bdl.path();
    const doc = JSON.parse(fs.readFileSync(bpath, 'utf8'));
    assert.equal(doc.format, 'teacher-care-backup');
    assert.equal(doc.integrity.sha256, shaOf(doc), 'SHA-256 확인값');
    assert.equal(doc.summary.days, entries.length);
    assert.equal(doc.summary.visits, sum.visits);
    assert.deepEqual(doc.stats.days['20240301'] || doc.stats.days[entries[0][0]], days['20240301'] || entries[0][1]);
    assert.ok(Array.isArray(doc.notices.items) && Array.isArray(doc.notices.log));
    await ap.waitForFunction(() => /내려받았어요/.test(document.getElementById('dm-backup-msg').textContent));
    await ap.click('[data-act="refresh"]');
    await ap.waitForSelector('#dm-keep');
    assert.ok(!(await ap.textContent('.page')).includes('아직 백업한 적이 없어요'));
    step('전체 백업(JSON): 날짜별 원본 전부·공지·이력, SHA-256이 같은 규칙으로 다시 계산해도 맞고, 마지막 백업이 기록돼요');

    // 같은 파일 → 바꿀 것 없음
    const tmp = path.join(path.dirname(bpath), 'qa-backup');
    fs.mkdirSync(tmp, { recursive: true });
    const same = path.join(tmp, 'same.json');
    fs.writeFileSync(same, JSON.stringify(doc));
    await ap.setInputFiles('#dm-file', same);
    await ap.waitForSelector('#dm-file-info .box-info');
    await ap.click('[data-dm="restore-check"]');
    await ap.waitForFunction(() => /점검 결과/.test(document.getElementById('dm-restore-msg').textContent));
    assert.ok((await ap.textContent('#dm-restore-msg')).includes('바꿀 것이 없어요'));
    assert.equal(await ap.isDisabled('[data-dm="restore-apply"]'), true);
    // 손상된 파일 → 거절
    const bad = JSON.parse(JSON.stringify(doc));
    bad.stats.days[entries[0][0]]['ss|mobile|direct'] = 999;
    const badPath = path.join(tmp, 'bad.json');
    fs.writeFileSync(badPath, JSON.stringify(bad));
    await ap.setInputFiles('#dm-file', badPath);
    await ap.waitForSelector('#dm-file-info .box-danger');
    assert.ok((await ap.textContent('#dm-file-info')).includes('확인값(SHA-256)이 맞지 않아요'));
    assert.equal(await ap.isHidden('#dm-restore-actions'), true);
    // 지난 하루가 더 있는 백업 → 점검 → 복원 → 수집 시작일이 앞당겨져요
    const more = JSON.parse(JSON.stringify(doc));
    more.stats.days['20231231'] = { 'ss|mobile|direct': 4, 'uv|mobile': 4, 'pv|home|seoul': 5 };
    more.summary = { ...more.summary, days: more.summary.days + 1, fields: more.summary.fields + 3, visits: more.summary.visits + 4, pageviews: more.summary.pageviews + 5, visitorsDailySum: more.summary.visitorsDailySum + 4 };
    more.integrity = { ...more.integrity, sha256: shaOf(more) };
    const morePath = path.join(tmp, 'more.json');
    fs.writeFileSync(morePath, JSON.stringify(more));
    await ap.setInputFiles('#dm-file', morePath);
    await ap.waitForSelector('#dm-file-info .box-info');
    await ap.click('[data-dm="restore-check"]');
    await ap.waitForFunction(() => /점검 결과/.test(document.getElementById('dm-restore-msg').textContent));
    assert.ok((await ap.textContent('#dm-restore-msg')).includes('새로 생기는 날 1일'), await ap.textContent('#dm-restore-msg'));
    await ap.click('[data-dm="restore-apply"]');
    await ap.waitForSelector('#confirm[open]');
    await ap.click('#confirm-ok');
    await ap.waitForFunction(() => /복원했어요/.test(document.getElementById('dm-restore-msg').textContent));
    await ap.click('[data-act="refresh"]');
    await ap.waitForSelector('#dm-keep');
    assert.ok((await ap.textContent('.page')).includes('2023.12.31'), '수집 시작일이 복원한 날로');
    // 다시 복원해도 늘지 않아요
    await ap.setInputFiles('#dm-file', morePath);
    await ap.waitForSelector('#dm-file-info .box-info');
    await ap.click('[data-dm="restore-check"]');
    await ap.waitForFunction(() => /점검 결과/.test(document.getElementById('dm-restore-msg').textContent));
    assert.ok((await ap.textContent('#dm-restore-msg')).includes('바꿀 것이 없어요'));
    step('백업 파일 확인·복원: 같은 파일은 바꿀 것 없음, 손상 파일은 거절, 없는 날만 채우고(확인 창) 두 번째 복원은 그대로');

    // ── 모바일 390 ──
    const am = await browser.newContext({ userAgent: UA_M, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await am.addCookies(await admin.cookies());
    const mp = await am.newPage();
    watch(mp, 'admin-mobile');
    for (const [hash, sel, name] of [['#/dashboard', '#dash-chart svg', 'v11-dashboard-mobile'], ['#/analytics', '#an-chart svg', 'v11-analytics-mobile'], ['#/data', '#dm-keep', 'v11-data-mobile']]) {
      await mp.goto(ADM + '/' + hash);
      await mp.waitForSelector(sel);
      assert.ok(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' 가로 넘침 없음');
      await shot(mp, name, { fullPage: true });
    }
    step('모바일 390: 한눈에 보기·상세 이용 분석·데이터 관리 가로 넘침 없음');

    assert.deepEqual(errors, [], '화면 오류: ' + errors.join('\n'));
    step('스크립트 오류·CSP 위반 없음');
    console.log(`\n이용 분석·데이터 관리 브라우저 점검 ${results.length}개 통과`);
  } finally {
    await browser.close();
    server.kill();
  }
})().catch(e => { console.error('✗', e && e.stack || e); process.exit(1); });
