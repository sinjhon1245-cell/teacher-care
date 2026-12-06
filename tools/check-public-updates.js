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
// 정기점검은 한 줄(날짜 · 정기점검 · 제목)로 보이고, 요약·상세는 그 줄을 누르면 열려요(기본 접힘)
assert.ok(dialog.includes(`<li class="update-item is-review" data-history-kind="review" data-history-date="${WEEKLY_REVIEWS[0].checkedAt}"><details class="update-review-details"><summary><time datetime="${WEEKLY_REVIEWS[0].checkedAt}">`),'정기점검 한 줄 요약');
// 3개월보다 오래된 기록 달별 접기: 오늘을 바꿔 가며 실제 이력으로 확인해요
const realToday = UpdateUI.today;
const monthBlocks = html => html.split('<li class="update-month">').slice(1).map(b => {
  const label = (b.match(/<summary>([\s\S]*?)<\/summary>/) || [])[1].replace(/<[^>]+>/g, ' ');
  const kinds = [...b.matchAll(/data-history-kind="(update|review)" data-history-date="([0-9-]+)"/g)].map(m => ({ kind: m[1], date: m[2] }));
  return { label, kinds };
});
const orderOf = html => [...html.matchAll(/data-history-kind="(update|review)" data-history-date="([0-9-]+)"/g)].map(m => m[1] + ':' + m[2]).join();
const minus3 = t => { const [y, m, d] = t.split('-').map(Number); return new Date(Date.UTC(y, m - 1 - 3, d)).toISOString().slice(0, 10); };
for (const t of ['2026-12-04', '2027-01-04', '2027-03-15', '2027-12-01', '2029-06-30']) {
  UpdateUI.today = () => t;
  const html = UpdateUI.dialogHtml();
  assert.equal(orderOf(html), UpdateUI.history().map(h => h.kind + ':' + h.date).join(), `${t}: 접어도 통합 최신순·빠짐없음`);
  const blocks = monthBlocks(html);
  assert.equal((html.match(/<li class="update-month">/g) || []).length, (html.match(/<details class="update-month-details">/g) || []).length, `${t}: 달마다 접기 하나`);
  for (const b of blocks) {
    const u = b.kinds.filter(k => k.kind === 'update').length, r = b.kinds.length - u;
    assert.ok(b.kinds.length && (!u || b.label.includes(`정보 변경 ${u}건`)) && (!r || b.label.includes(`정기점검 ${r}건`)), `${t}: 달 요약 건수 일치 ${b.label}`);
    assert.ok(b.kinds.every(k => k.date < minus3(t)), `${t}: 3개월보다 오래된 기록만 접음`);
    assert.equal(new Set(b.kinds.map(k => k.date.slice(0, 7))).size, 1, `${t}: 한 달씩 묶음`);
  }
  const firstMonth = html.indexOf('<li class="update-month">');
  if (firstMonth !== -1) {
    assert.ok(html.indexOf(`data-history-date="${UpdateUI.latest().date}"`) < firstMonth, `${t}: 최신 정보 변경은 접지 않음`);
    assert.ok(html.indexOf(`data-history-kind="review" data-history-date="${UpdateUI.latestReview().checkedAt}"`) < firstMonth, `${t}: 최신 정기점검은 접지 않음`);
  }
  if (t === '2026-12-04') assert.equal(blocks.length, 0, '공개 이력이 모두 최근 3개월이면 접지 않음');
  // 12월 정기점검이 최신이므로 3월 15일에는 11월·10월이 모두 3개월보다 오래된 달로 접혀요.
  if (t === '2027-03-15') assert.deepEqual(blocks.map(b => b.label.replace(/\s+/g, ' ').trim().split(' 정보')[0]), ['2026년 11월', '2026년 10월'], '2027-03-15: 최신 정기점검(12월)이 든 달은 펼치고 그 이전 달은 접음');
  if (t === '2027-01-04') assert.equal(blocks.length, 0, '2027-01-04: 첫 공개(10. 4.)가 든 10월은 아직 3개월이 안 된 날짜가 있어 펼쳐 둠');
}
// 정기점검은 최근인데 정보 변경은 오래된 경우: 최신 정보 변경이 든 달(2026년 12월)은 펼치고, 그 앞 달은 최신순으로 하나씩 접어요
const realReviews = UpdateUI.reviews;
UpdateUI.today = () => '2027-12-01';
UpdateUI.reviews = () => [Object.assign({}, WEEKLY_REVIEWS[0], { id: '2027-11-30-weekly-review', checkedAt: '2027-11-30', followUpAt: undefined, followUpDetails: undefined })];
{
  const html = UpdateUI.dialogHtml();
  assert.equal(orderOf(html), UpdateUI.history().map(h => h.kind + ':' + h.date).join(), '오래된 달이 여럿이어도 통합 최신순 유지');
  assert.deepEqual(monthBlocks(html).map(b => b.label.replace(/\s+/g, ' ').trim().split(' 정보')[0]), ['2026년 11월', '2026년 10월'], '최신 정보 변경이 든 달은 펼치고 그 앞 달만 최신순으로 접음');
  assert.ok(html.indexOf(`data-history-date="${UpdateUI.latest().date}"`) < html.indexOf('<li class="update-month">'), '오래된 최신 정보 변경도 접지 않음');
}
UpdateUI.reviews = realReviews;
UpdateUI.today = realToday;
savedId = UpdateUI.latest().id;
assert.equal(UpdateUI.unread(),false);
assert.equal(UpdateUI.strip(),'','정기점검만으로 새 업데이트 알림을 띄우지 않음');
if(WEEKLY_REVIEWS[0].checkedAt>UpdateUI.latest().date) assert.ok(UpdateUI.chip().includes('정기점검 '+UpdateUI.day(WEEKLY_REVIEWS[0].checkedAt).short));

console.log(`PASS public updates: ${UPDATES.length} source · ${publicUpdates.length} public · latest ${UpdateUI.latest().date} · read-state/backward compatibility · review one-line · month folds checked at 5 dates`);
