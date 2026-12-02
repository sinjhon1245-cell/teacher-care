// 공개 업데이트 정책 회귀 검사: node tools/check-public-updates.js
// Node 기본 vm으로 실제 data/updates.js와 app.js의 UpdateUI 객체를 불러와 검증합니다.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.resolve(__dirname, '..');
const updates = fs.readFileSync(path.join(ROOT, 'data/updates.js'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const start = app.indexOf('const UpdateUI = {');
const end = app.indexOf('\n};', start);
assert.ok(start >= 0 && end > start, 'app.js UpdateUI 객체를 찾지 못했습니다');
const uiSource = app.slice(start, end + 3);
let savedId = null;
const context = vm.createContext({
  STORAGE_UPDATE_SEEN: 'teacher-care-update-seen',
  STORAGE_UPDATE_BANNER: 'teacher-care-update-banner-closed',
  storeGet: key => key === 'teacher-care-update-seen' ? savedId : null,
  storeSet: () => {},
  authorCredit: () => '',
  REGION_ORDER: Array(16).fill(null),
  console
});
vm.runInContext(updates + '\n' + uiSource + '\nvar TEST = { UPDATES, WEEKLY_REVIEWS, UpdateUI };', context, { timeout: 1000 });
const { UPDATES, WEEKLY_REVIEWS, UpdateUI } = context.TEST;

const publicUpdates = UPDATES.filter(u => u.visibility !== 'internal' && u.type !== '기능 개선');
assert.equal(UPDATES.filter(u => u.visibility === 'internal').length, 2, '기존 두 UI 변경은 내부 이력에 보존해야 합니다');
assert.equal(UpdateUI.list().length, publicUpdates.length, '공개 목록이 원본의 공개 항목과 같아야 합니다');
assert.equal(UpdateUI.latest().id, publicUpdates[0].id);
assert.ok(publicUpdates.some(u => u.id === '2026-10-26-12-region-accuracy-audit'));
assert.ok(publicUpdates.some(u => u.id === '2026-11-21-law-and-incheon-review'),'prior public change must stay visible');
assert.ok(WEEKLY_REVIEWS.some(r=>r.checkedAt==='2026-11-28'),'actual weekly review must stay visible');
assert.ok(UpdateUI.list().every(u => u.visibility !== 'internal' && u.type !== '기능 개선'));
assert.ok(UpdateUI.list().some(u => u.type === '지역 확대'), '지역 확대 이력은 공개되어야 합니다');
const latestDay = UpdateUI.day(UpdateUI.latest().date);
assert.ok(UpdateUI.chip().includes('업데이트 ' + latestDay.short));
assert.ok(UpdateUI.footerBlock().includes(latestDay.full));
assert.ok(UpdateUI.footerBlock().includes('지원 정보 변경 내역 보기'));
const dialog = UpdateUI.dialogHtml();
assert.ok(dialog.includes('지원 정보 변경 내역'));
assert.ok(dialog.includes('12개 지역 지원 정보 정정'));
assert.ok(!dialog.includes('지역 선택과 화면 읽기 다듬기'));
assert.ok(!dialog.includes('홈에서 다른 지역 안내 보기'));

savedId = '2026-10-27-design-refine';
assert.equal(UpdateUI.unread(), UpdateUI.latest().date > '2026-10-27', '지난 UI 소식을 읽었을 때 새 실제 정보 변경이 있으면 알리고, 과거 소식은 다시 알리지 않습니다');
savedId = '2026-10-23-daejeon';
assert.equal(UpdateUI.unread(), true, '기존 공개 변경을 읽지 않은 이용자는 새 소식을 받아야 합니다');
savedId = null;
assert.equal(UpdateUI.unread(), true, '첫 방문자는 공개 최신 내용을 새 소식으로 인식해야 합니다');

// 정기점검 이력은 실제 변경 기록과 분리합니다.
assert.ok(WEEKLY_REVIEWS.length > 0);
const reviewIds = new Set();
for (const [i,r] of WEEKLY_REVIEWS.entries()) {
  assert.match(r.checkedAt, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(r.checkedAt <= UpdateUI.today() && new Date(r.checkedAt+'T00:00:00Z').toISOString().slice(0,10)===r.checkedAt);
  assert.ok(!reviewIds.has(r.id) && r.id.startsWith(r.checkedAt)); reviewIds.add(r.id);
  assert.ok(r.title && r.summary && r.details.length);
  if(r.followUpAt) {
    assert.match(r.followUpAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(r.followUpAt >= r.checkedAt && r.followUpAt <= UpdateUI.today());
    assert.ok(new Date(r.followUpAt+'T00:00:00Z').toISOString().slice(0,10)===r.followUpAt);
    assert.ok(Array.isArray(r.followUpDetails) && r.followUpDetails.length);
  }
  if(i>0) assert.ok(WEEKLY_REVIEWS[i-1].checkedAt > r.checkedAt,'정기점검 최신순·중복 금지');
  assert.ok(!UPDATES.some(u=>u.id===r.id));
}
assert.equal(UpdateUI.latestReview().id,WEEKLY_REVIEWS[0].id);
assert.ok(UpdateUI.footerBlock().includes('최근 정기점검') && UpdateUI.footerBlock().includes(UpdateUI.day(WEEKLY_REVIEWS[0].checkedAt).full));
assert.ok(dialog.includes('주간 정기점검') && dialog.includes('실제 지원 정보 변경') && dialog.includes(WEEKLY_REVIEWS[0].summary));
const history = UpdateUI.history();
assert.equal(history.length, publicUpdates.length + WEEKLY_REVIEWS.length);
assert.equal(new Set(history.map(h=>h.entry.id)).size, history.length);
for(let i=1;i<history.length;i++) {
  assert.ok(history[i-1].date >= history[i].date, '통합 이력 날짜 최신순');
  if(history[i-1].date===history[i].date) assert.ok(!(history[i-1].kind==='review' && history[i].kind==='update'),'같은 날짜 실제 변경 우선');
}
const rendered = [...dialog.matchAll(/data-history-kind="(update|review)" data-history-date="([0-9-]+)"/g)].map(m=>m[1]+':'+m[2]);
assert.equal(rendered.join(','), history.map(h=>h.kind+':'+h.date).join(','),'실제 화면 순서가 통합 이력과 일치');
assert.ok(dialog.includes('<details class="update-review-details">'),'정기점검 상세 기본 접힘');
assert.ok(dialog.indexOf('data-history-date="2026-12-02"') < dialog.indexOf('data-history-date="2026-11-28"') && dialog.indexOf('data-history-date="2026-11-28"') < dialog.indexOf('data-history-date="2026-11-21"'));
const dec2 = UPDATES.find(u=>u.id==='2026-12-02-regional-support-review');
assert.ok(dec2.details[0].startsWith('인천:') && dec2.details[1].startsWith('경기:'));
assert.ok(dec2.details.some(d=>d.includes('대전')),'실제 수정된 대전 안내 누락 방지');
assert.equal(dec2.date,'2026-12-02','문구 변경으로 공개일을 바꾸지 않음');
assert.ok(dec2.details[0].includes('학교장이 보호조치가 필요하다고 인정') && dec2.details[0].includes('교육활동보호담당관에 확인'));
assert.ok(dec2.details[1].includes('보도') && dec2.details[1].includes('공제회에 확인'),'경기 미확인 개정 조건을 확정하지 않음');
assert.ok(dec2.details.some(d=>d.startsWith('충남:') && d.includes('신청 기한과 지원 금액') && d.includes('확인')),'충남 조건 미확인 안내 유지');
assert.ok(dialog.includes('당시 기준'),'과거 이력이 최신 조건으로 오인되지 않도록 안내');
assert.ok(!dec2.details.some(d=>/원문 확보|원문 재확인|선반영|자료 간 차이|종전 기준과 개정 보도를 구분/.test(d)),'내부 검증 표현 대신 이용자가 취할 행동을 안내');
savedId = UpdateUI.latest().id;
assert.equal(UpdateUI.unread(),false);
assert.equal(UpdateUI.strip(),'','정기점검만으로 새 업데이트 알림을 띄우지 않음');
if(WEEKLY_REVIEWS[0].checkedAt>UpdateUI.latest().date) assert.ok(UpdateUI.chip().includes('정기점검 '+UpdateUI.day(WEEKLY_REVIEWS[0].checkedAt).short));

console.log(`PASS public updates: ${UPDATES.length} source · ${publicUpdates.length} public · latest ${UpdateUI.latest().date} · read-state/backward compatibility`);
