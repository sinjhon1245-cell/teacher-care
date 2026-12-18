// 운영센터(v2.0: 대시보드·상세 이용 분석·운영 리포트·정보 관리·데이터 관리·운영 설정) 브라우저 점검(Playwright) — 로컬 개발 서버(메모리 저장소)에 3년 가까운 시험 집계를 넣고 실제 화면으로 확인해요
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
    if (d >= shift(today, -12)) add('it|type|counsel', 4); // 최근에만 늘어난 항목(급상승 확인용)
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
    const navLabels = ['대시보드', '상세 이용 분석', '운영 리포트', '공지 관리', '정보 관리', '데이터 관리', '운영 설정'];
    for (const l of navLabels) assert.ok(navText.includes(l), l);
    assert.equal(await ap.locator('.nav-links a').count(), navLabels.length, '메뉴 7개');
    step('운영센터 메뉴 7개: 대시보드·상세 이용 분석·운영 리포트·공지 관리·정보 관리·데이터 관리·운영 설정');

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

    // ── 대시보드 ──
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
    step('대시보드: 오늘·어제·7일·30일·전체 기간 5칸, 전체 기간 = 수집 시작일부터 일별 방문자 합계, 수집·보존 상태(백업 알림)');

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
    assert.equal(await ap.locator('[data-compare="yoy"]').count(), 0, '연도별은 ‘전년’ 하나만(전년 같은 기간과 같은 범위)');
    await ap.click('[data-compare="prev"]');
    await settle();
    const sub = await ap.locator('.tiles .tile').nth(1).textContent();
    assert.ok(sub.includes('전년') && sub.includes('일부만 수집') && sub.includes('증감률 없음') && !/%/.test(sub), sub);
    const trendCard = ap.locator('.card:has(h2:text("급상승 콘텐츠"))');
    assert.ok((await trendCard.textContent()).includes('같은 기준으로 비교할 수 없어 계산하지 않아요'), '비교 기간이 일부만 수집되면 급상승을 계산하지 않아요');
    assert.equal(await trendCard.locator('table').count(), 0);
    await ap.selectOption('#r-year', '2026');
    await settle();
    const sub26 = await ap.locator('.tiles .tile').nth(1).textContent();
    assert.ok(sub26.includes('전년') && /%/.test(sub26), '2026 vs 2025(같은 날까지)는 증감률 표시: ' + sub26);
    assert.ok(await ap.locator('.rank-value small').count() > 0, '순위에 변화 표시');
    await ap.click('[data-period="30"]');
    await settle();
    await ap.click('[data-compare="yoy"]');
    await settle();
    assert.ok((await ap.locator('.tiles .tile').nth(1).textContent()).includes('전년 같은 기간'));
    await ap.click('[data-compare=""]');
    await settle();
    await ap.click('[data-period="custom"]');
    await ap.fill('#r-from', '2024-06-01');
    await ap.fill('#r-to', '2026-06-30');
    await ap.click('#range-form button[type="submit"]');
    await settle();
    assert.ok((await meta()).startsWith('2024.06.01 ~ 2026.06.30'), await meta());
    step('연도별(2025 대 전년: 일부만 수집 → 증감률·급상승 없음, 2026 대 전년: 증감률·순위 변화)·30일 전년 같은 기간 비교·사용자 지정(2년, 길이 제한 없음)');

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

    // ── 운영센터 v2.0: 대시보드 타일 → 상세 분석, 월별·전월 비교, 급상승 기준 ──
    await ap.goto(ADM + '/#/dashboard');
    await ap.reload();
    await ap.waitForSelector('#dash-chart svg');
    for (const t of ['인기 콘텐츠 TOP 5', '급상승 콘텐츠', '정보 재확인']) assert.ok(await ap.locator(`.card-title:text("${t}")`).count() > 0, '대시보드 카드: ' + t);
    assert.equal(await ap.locator('a.tile-link').count(), 5, '대시보드 타일 5개는 모두 상세 분석으로 가요');
    await ap.locator('a.tile-link').nth(3).click();
    await ap.waitForSelector('#an-chart svg');
    assert.ok(ap.url().endsWith('#/analytics'));
    assert.equal(await ap.getAttribute('[data-period="30"]', 'aria-pressed'), 'true', '30일 타일 → 30일 분석');
    step('대시보드: 인기 TOP 5·급상승·정보 재확인 카드, 타일을 누르면 같은 기간의 상세 이용 분석으로 이동');

    await ap.click('[data-period="month"]');
    await settle();
    const lastMonth = shift(today.slice(0, 7) + '-01', -1).slice(0, 7);
    await ap.selectOption('#r-month', lastMonth);
    await settle();
    const lmEnd = shift(shift(today.slice(0, 7) + '-01', 0), -1);
    assert.ok((await meta()).startsWith(`${lastMonth.replace('-', '.')}.01 ~ ${lmEnd.replace(/-/g, '.')}`), await meta());
    await ap.click('[data-compare="prev"]');
    await settle();
    assert.ok((await ap.locator('.tiles .tile').nth(1).textContent()).includes('전월'));
    // 급상승 규칙: 서버 응답을 직접 확인(이번 기간 10회 이상 · 5회 이상 증가 · 증가율은 비교값 10회 이상일 때만)
    const tr = await ap.evaluate(async q => (await fetch('/api/stats?' + q, { headers: { 'X-TC-Admin': '1' } })).json(), `from=${shift(today, -29)}&to=${today}&compare=prev`);
    assert.ok(tr.trending && Array.isArray(tr.trending.rows), JSON.stringify(tr.trending));
    for (const r of tr.trending.rows) {
      assert.ok(r.count >= 10 && r.gain >= 5, JSON.stringify(r));
      if (r.rate != null) assert.ok(r.prev >= 10, '증가율은 비교값 10회 이상일 때만: ' + JSON.stringify(r));
      if (r.prevSmall) assert.equal(r.prev, null, '작은 비교값은 숨겨요');
    }
    assert.ok(tr.trending.rows.some(r => r.kind === 'type' && r.id === 'counsel'), '최근에 늘어난 항목이 급상승에 올라요');
    await ap.click('[data-period="30"]');
    await settle();
    await ap.click('[data-compare="prev"]');
    await settle();
    assert.ok(await ap.locator('.card:has(h2:text("급상승 콘텐츠")) table.trend tbody tr').count() >= 1, '급상승 표');
    step(`월별(${lastMonth}) 범위·전월 비교, 30일 급상승 ${tr.trending.rows.length}개(최근에 늘어난 항목 포함) 모두 최소 건수·최소 증가 기준을 지킴`);

    // ── 운영 리포트 ──
    await ap.goto(ADM + '/#/reports');
    await ap.waitForSelector('#rp-title');
    const rpSettle = () => ap.waitForFunction(() => document.querySelector('#rp-title') && !document.querySelector('.page.is-loading'));
    await ap.click('[data-rtype="year"]');
    await rpSettle();
    await ap.selectOption('#rp-year', '2025');
    await rpSettle();
    assert.ok((await ap.textContent('#rp-title')).includes('2025'), await ap.textContent('#rp-title'));
    assert.equal(await ap.locator('.report-sec').count(), 10, '리포트 10개 항목');
    const rpText = await ap.textContent('.report');
    assert.ok(rpText.includes(sum.byYear['2025'].toLocaleString('ko-KR')), '연간 방문 합계가 원본과 같아요');
    assert.ok(rpText.includes('수집 기준과 해석상 한계'));
    const [rdl] = await Promise.all([ap.waitForEvent('download'), ap.click('[data-rp="csv"]')]);
    const rcsv = fs.readFileSync(await rdl.path(), 'utf8');
    assert.ok(/\.csv$/.test(rdl.suggestedFilename()) && rcsv.includes('2025'), rdl.suggestedFilename());
    assert.ok(!/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(rcsv), 'CSV에 IP 형태 값 없음');
    await shot(ap, 'v2-report-pc', { fullPage: true });
    await ap.emulateMedia({ media: 'print' });
    assert.equal(await ap.isVisible('.nav'), false, '인쇄할 때 메뉴는 숨겨요');
    assert.equal(await ap.isVisible('[data-rp="print"]'), false, '인쇄할 때 단추는 숨겨요');
    assert.equal(await ap.isVisible('.report'), true);
    await ap.emulateMedia({ media: 'screen' });
    for (const k of ['week', 'month', 'all']) { await ap.click(`[data-rtype="${k}"]`); await rpSettle(); assert.equal(await ap.locator('.report-sec').count(), 10, k); }
    step('운영 리포트: 연간(2025) 방문 합계가 원본과 같고 10개 항목, 주간·월간·전체 기간 전환, CSV 내려받기, 인쇄 화면에서 메뉴·단추 숨김');

    // ── 정보 관리 ──
    const ops = JSON.parse(fs.readFileSync(path.join(ROOT, 'admin/ops-info.json'), 'utf8'));
    const all = [...ops.common.benefits, ...ops.common.sources, ...ops.regions.flatMap(r => [r.region, ...r.programs, ...r.benefits])];
    const overdue = all.reduce((n, it) => n + (it.reviewBy && it.reviewBy <= today ? 1 : 0) + (it.areasReviewBy && it.areasReviewBy <= today ? 1 : 0), 0);
    await ap.goto(ADM + '/#/info');
    await ap.waitForSelector('.tiles-6');
    assert.equal(await ap.locator('.tiles-6 .tile').count(), 6);
    assert.equal(num(await ap.locator('.tiles-6 .tile-value').first().textContent()), overdue, '재확인 기한 지남 = 점검 기록 기준');
    assert.equal(await ap.locator('#in-regions >> xpath=ancestor::section >> tbody tr').count(), 16, '16개 시·도');
    const infoText = await ap.textContent('.page');
    assert.ok(infoText.includes('재확인 필요는 오류가 아니에요'));
    const latestRound = ops.nationalReview.rounds[0].date.replace(/-/g, '.');
    assert.ok(infoText.includes('마지막 전국 정기 점검 ' + latestRound), '마지막 정기 점검은 가장 최근 회차(rounds[0], 최신순)');
    assert.ok(!/<button[^>]*>(수정|고치기|자동 수정)/.test(await ap.innerHTML('.page')), '지원 정보를 고치는 단추 없음');
    await shot(ap, 'v2-info-pc', { fullPage: true });
    step(`정보 관리: 6칸 요약(재확인 기한 지남 ${overdue}건 = 점검 기록), 16개 시·도 현황, 오류와 재확인 필요를 구분, 고치는 단추 없음`);

    // ── 운영 설정 · 데이터 관리 v2 ──
    await ap.goto(ADM + '/#/settings');
    await ap.waitForFunction(() => /서비스 상태/.test(document.querySelector('.page') && document.querySelector('.page').textContent));
    const setText = await ap.textContent('.page');
    for (const t of ['운영 설정', '서비스 상태', '공개 홈페이지', '수집 API', '무료 이용량', '장애 대응']) assert.ok(setText.includes(t), '운영 설정: ' + t);
    assert.ok(!/\d+(\.\d+)?\s*%\s*사용/.test(setText), '무료 이용량을 지어낸 숫자로 보이지 않아요');
    await shot(ap, 'v2-settings-pc', { fullPage: true });
    await ap.goto(ADM + '/#/data');
    await ap.waitForSelector('#dm-keep');
    const dm2 = await ap.textContent('.page');
    for (const t of ['장기 저장 용량 예상', '수집·지표 기준 변경 기록', '20년']) assert.ok(dm2.includes(t), '데이터 관리: ' + t);
    step('운영 설정: 서비스 상태(공개 홈페이지·수집 API 등)·무료 이용량(공식 콘솔 안내)·장애 대응, 데이터 관리: 1~20년 저장 예상·기준 변경 기록');

    // ── 운영자 대시보드 v1.1: 공개 화면 이벤트(형식 2) → 상세 이용 분석 · 자동 백업 ──
    const PUB = `http://localhost:${PUB_PORT}`;
    const pubCtx = await browser.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 } });
    // 외부 사이트로는 나가지 않아요(새 창 링크는 막아요)
    await pubCtx.route('**/*', r => (/^http:\/\/localhost:/.test(r.request().url()) ? r.continue() : r.abort()));
    await pubCtx.addInitScript(() => {
      window.__beacons = [];
      const orig = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = (u, b) => { window.__beacons.push(b); return orig(u, b); };
      window.print = () => {};
      window.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'); if (a) e.preventDefault(); }); // 링크를 실제로 열지 않아요
    });
    const pp = await pubCtx.newPage();
    pp.on('pageerror', e => errors.push('public pageerror: ' + e.message)); // 외부 주소는 일부러 막아 ‘불러오기 실패’ 콘솔은 세지 않아요
    const beacons = async () => (await pp.evaluate(async () => Promise.all(window.__beacons.map(b => (b && b.text ? b.text() : String(b)))))).map(t => JSON.parse(t));
    await pp.goto(PUB + '/?region=incheon&page=care');
    await pp.waitForSelector('#care-search');
    await pp.fill('#care-search', '학부모 악성 민원 상담');
    await pp.waitForTimeout(2000);
    await pp.fill('#care-search', 'zzzqqq없는말');
    await pp.waitForTimeout(2000);
    await pp.fill('#care-search', '');
    const ol = pp.locator('a[data-ol]:visible').first();
    const olKind = await ol.getAttribute('data-ol');
    await ol.click();
    await pp.evaluate(() => { const a = document.querySelector('a[href^="tel:"]'); if (a) a.click(); });
    const pre = await beacons();   // 다른 주소로 가면 기록이 비어서 먼저 받아 둬요
    await pp.goto(PUB + '/?region=incheon&page=care&benefit=special-leave');
    await pp.locator('button.tool-btn[onclick*="printTarget"]:visible').first().click();
    const bs = [...pre, ...(await beacons())];
    const raw = JSON.stringify(bs);
    assert.ok(!raw.includes('학부모') && !raw.includes('zzzqqq'), '검색어를 보내지 않아요');
    assert.ok(!/https?:\/\/(?!localhost)|tel:|\d{3,4}-\d{3,4}/.test(raw), '링크 주소·전화번호를 보내지 않아요');
    const sr = bs.filter(b => b.t === 'sr');
    assert.deepEqual(sr.map(b => Object.keys(b).sort().join()), ['b,n,t', 'b,n,t'], '검색은 검색창·결과 구간만');
    assert.equal(sr[1].n, 'none', '결과 없음 구간');
    assert.ok(bs.some(b => b.t === 'ol' && b.k === olKind && b.r === 'incheon'), '도움 연결: 종류·선택 지역');
    assert.ok(bs.some(b => b.t === 'ol' && (b.k === 'phone' || b.k === 'call112')), '전화 버튼: 종류만');
    assert.ok(bs.some(b => b.t === 'ux' && b.a === 'print' && b.p === 'care'), '인쇄하기');
    // 상황별 도움: 조건 필터를 켤 때만(끌 때는 세지 않아요)
    await pp.goto(PUB + '/?region=incheon&page=guide');
    const chip = pp.locator('button.chip[onclick*="toggleFilter"]:not([disabled])').first();
    await chip.waitFor();
    const n0 = (await beacons()).filter(b => b.t === 'fl').length;
    await chip.click();
    await pp.locator('button.chip[aria-pressed="true"][onclick*="toggleFilter"]').first().click();
    const fl = (await beacons()).filter(b => b.t === 'fl');
    assert.equal(fl.length - n0, 1, '켤 때 한 번');
    assert.deepEqual(Object.keys(fl[fl.length - 1]).sort(), ['g', 'o', 't']);
    // 추적 거부(GPC)를 켠 브라우저는 아무것도 보내지 않아요
    const gpc = await browser.newContext({ userAgent: UA });
    await gpc.addInitScript(() => { Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => true }); window.__b = 0; const o = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = (u, b) => { window.__b++; return o(u, b); }; });
    const gp = await gpc.newPage();
    await gp.goto(PUB + '/?region=incheon&page=care');
    await gp.waitForSelector('#care-search');
    await gp.fill('#care-search', '상담');
    await gp.waitForTimeout(1800);
    assert.equal(await gp.evaluate(() => window.__b), 0, 'GPC면 보내지 않아요');
    await gpc.close();
    step('공개 화면 형식 2: 검색은 결과 구간만(검색어 없음)·도움 연결은 종류·지역만(주소·번호 없음)·인쇄·필터는 켤 때만, GPC면 보내지 않음');

    // 5회 이상이 되도록 같은 형식으로 더 보내고 상세 이용 분석에서 확인
    await pp.evaluate(async () => {
      const s = b => fetch('/api/collect', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(b) });
      for (let i = 0; i < 6; i++) { await s({ t: 'sr', b: 'care', n: 'none' }); await s({ t: 'ol', k: 'apply', r: 'incheon' }); await s({ t: 'ux', a: 'share', p: 'support' }); await s({ t: 'ss', d: 'desktop', f: 'direct', n: 0 }); }
    });
    await pubCtx.close();
    {
      await ap.goto(ADM + '/#/analytics');
      await ap.reload();
      await ap.waitForSelector('#an-chart svg');
      await ap.click('[data-period="7"]');
      await ap.waitForSelector('#ev-search');
      const t = await ap.textContent('.page');
      for (const s of ['시간대별 방문', '검색', '상황 조건 필터', '도움 연결', '인쇄 · 링크 복사', '공지 반응', '상세 이용 분석으로 새로 세는 지표']) assert.ok(t.includes(s), '분석 카드: ' + s);
      const evs = await ap.textContent("section[aria-labelledby=ev-search]"); assert.ok(/결과 없음\s*(\d[\d,]*|5회 미만)회?/.test(evs), "결과 없음 건수: " + evs);
      assert.ok((await ap.textContent("section[aria-labelledby=ev-out]")).includes('신청'), '도움 연결 종류');
      assert.ok(!(await ap.textContent('.page')).includes('학부모'), '검색어 없음');
      const [edl] = await Promise.all([ap.waitForEvent('download'), ap.click('[data-act="csv-events"]')]);
      const ecsv = fs.readFileSync(await edl.path(), 'utf8');
      assert.ok(ecsv.includes('도움 연결(종류)') && ecsv.includes('시간대별 방문') && !ecsv.includes('학부모'));
      await ap.click('[data-period="today"]');
      await ap.waitForFunction(() => /7일 이상 기간에서만/.test(document.body.textContent));
      await shot(ap, 'v11-analytics-events-pc', { fullPage: true });
      step('상세 이용 분석: 시간대·검색·필터(하루 기간은 숨김)·도움 연결·인쇄/복사·공지 반응 카드, 이벤트 CSV(검색어 없음)');
    }

    // 자동 백업(메모리 Blob): 지금 백업 → 파일 목록 → .json.gz 내려받기 → 복원 점검 화면에 그대로 넣기
    await ap.goto(ADM + '/#/data');
    await ap.reload();
    await ap.waitForSelector('#dm-auto');
    await ap.click('[data-dm="auto-run"]');
    await ap.waitForFunction(() => /백업했어요|백업하지 못했어요/.test(document.getElementById('dm-auto-msg').textContent), null, { timeout: 60000 });
    assert.ok((await ap.textContent('#dm-auto-msg')).includes('검증 통과'), await ap.textContent('#dm-auto-msg'));
    await ap.waitForFunction(() => { const c = document.querySelector('section[aria-labelledby="dm-auto"]'); return c && /켜져 있어요/.test(c.textContent); }, null, { timeout: 30000 });
    assert.ok(!(await ap.textContent('.page')).includes('자동 백업이 아직 한 번도'), '36시간 경고 사라짐');
    await ap.click('[data-dm="auto-check"]');
    await ap.waitForFunction(() => /복원 점검 (통과|실패)/.test(document.getElementById('dm-auto-msg').textContent), null, { timeout: 60000 });
    assert.ok((await ap.textContent('#dm-auto-msg')).includes('통과'), await ap.textContent('#dm-auto-msg'));
    await ap.waitForFunction(() => { const c = document.querySelector('section[aria-labelledby="dm-auto"]'); return c && /통과/.test(c.textContent) && !document.getElementById('dm-auto-msg').textContent; }, null, { timeout: 30000 });
    await ap.click('[data-dm="auto-files"]');
    await ap.waitForSelector('#dm-auto-files [data-dm="auto-download"]');
    const [gzdl] = await Promise.all([ap.waitForEvent('download'), ap.locator('#dm-auto-files [data-dm="auto-download"]').first().click()]);
    assert.match(gzdl.suggestedFilename(), /\.json\.gz$/);
    const gzPath = path.join(path.dirname(await gzdl.path()), 'auto.json.gz');
    fs.copyFileSync(await gzdl.path(), gzPath);
    const gzDoc = JSON.parse(require('zlib').gunzipSync(fs.readFileSync(gzPath)).toString('utf8'));
    assert.equal(gzDoc.integrity.sha256, shaOf(gzDoc), '자동 백업 파일도 같은 확인값 규칙');
    await ap.setInputFiles('#dm-file', gzPath);
    await ap.waitForSelector('#dm-file-info .box-info');
    await ap.click('[data-dm="restore-check"]');
    await ap.waitForFunction(() => /점검 결과/.test(document.getElementById('dm-restore-msg').textContent));
    assert.ok((await ap.textContent('#dm-restore-msg')).includes('바꿀 것이 없어요'), await ap.textContent('#dm-restore-msg'));
    await shot(ap, 'v11-data-auto-pc', { fullPage: true });
    step('자동 백업(메모리 Blob): 지금 백업·검증 통과·복원 점검 통과·파일 목록·.json.gz 내려받기 → 복원 화면이 압축 파일을 풀어 확인(바꿀 것 없음)');

    // ── 모바일 390 ──
    const am = await browser.newContext({ userAgent: UA_M, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await am.addCookies(await admin.cookies());
    const mp = await am.newPage();
    watch(mp, 'admin-mobile');
    for (const [hash, sel, name] of [['#/dashboard', '#dash-chart svg', 'v11-dashboard-mobile'], ['#/analytics', '#an-chart svg', 'v11-analytics-mobile'], ['#/data', '#dm-auto', 'v11-data-mobile'],
      ['#/reports', '#rp-title', 'v2-report-mobile'], ['#/info', '.tiles-6', 'v2-info-mobile'], ['#/settings', '.kv', 'v2-settings-mobile']]) {
      await mp.goto(ADM + '/' + hash);
      await mp.waitForSelector(sel);
      assert.ok(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' 가로 넘침 없음');
      await shot(mp, name, { fullPage: true });
    }
    step('모바일 390: 대시보드·상세 이용 분석·데이터 관리·운영 리포트·정보 관리·운영 설정 가로 넘침 없음');

    assert.deepEqual(errors, [], '화면 오류: ' + errors.join('\n'));
    step('스크립트 오류·CSP 위반 없음');
    console.log(`\n운영센터 브라우저 점검 ${results.length}개 통과`);
  } finally {
    await browser.close();
    server.kill();
  }
})().catch(e => { console.error('✗', e && e.stack || e); process.exit(1); });
