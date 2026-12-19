// 2026 전남광주통합특별시 지역 확대: 기존 데이터 보존·관할·공식 신청 안내·과장 금지 확인.
'use strict';
const assert = require('node:assert/strict');
const { loadSiteData } = require('./lib/load-site-data');
const D=loadSiteData();
const R=D.REGIONS.jeonnamgwangju;
assert.ok(R,'integrated region must be registered');
assert.equal(R.name,'전남광주통합특별시');
assert.equal(R.office,'전남광주통합특별시교육청');
assert.equal(D.REGION_ORDER.length,16,'15 old regions plus one integrated region');
assert.equal(D.REGION_ORDER.filter(id=>id!=='jeonnamgwangju').reduce((n,id)=>n+D.REGIONS[id].programs.length,0),184,'existing 184 entries unchanged');
assert.equal(D.REGION_ORDER.reduce((n,id)=>n+D.REGIONS[id].programs.length,0),192);
assert.equal(R.programs.length,8);
assert.equal(R.offices.length,24,'22 Jeonnam and 2 Gwangju educational offices');
const areas=R.offices.flatMap(o=>o.areas);
assert.equal(areas.length,27);
assert.equal(new Set(areas).size,27,'every jurisdiction assigned once');
assert.equal(R.expectedAreas,27);
assert.equal(R.offices.filter(o=>o.name.startsWith('광주')).length,2);
assert.ok(R.offices.some(o=>o.name==='광주동부교육지원청'&&o.areas.join(',')==='동구,북구'));
assert.ok(R.offices.some(o=>o.name==='광주서부교육지원청'&&o.areas.join(',')==='서구,남구,광산구'));
assert.ok(R.offices.every(o=>o.url==='https://gen.go.kr/sub/page.php?page_code=introduce_06_02'),
  'unverified individual office domains must not be published');
assert.ok(R.programs.some(p=>p.t.startsWith('광주권'))&&R.programs.some(p=>p.t.startsWith('전남권')),'distinct service paths');
assert.ok(R.programs.every(p=>!p.amount),'no unverified grant or insurance limits');
assert.ok(!R.programs.some(p=>/1시간 이내 출동|2027.*시행 중|24시간.*상담/.test(p.sum||'')),'future response plans not present services');
// 2026-12-13: 2026. 11. 28.에 열리지 않던 전남권 원문 4건을 통합교육청 누리집(jge.go.kr)에서 다시 열어 같은 순서(3~6)에 연결했어요
assert.ok(R.sources.every(s=>s.region==='jeonnamgwangju'&&/^https:\/\//.test(s.url)&&!s.reviewStatus),'every source has a working official address');
assert.ok([3,4,5,6].every(i=>/^https:\/\/www\.jge\.go\.kr\/(jgethsupport|thsupport)\//.test(R.sources[i].url)&&R.sources[i].verifiedAt>='2026-12-13'&&!R.sources[i].title.includes('원문 열람 불가')),'restored Jeonnam originals are re-read on the integrated office site before being linked');
assert.equal(R.officeUrl,'https://www.jge.go.kr/','integrated office homepage, not the old Gwangju site');
assert.ok(R.programs.filter(p=>p.t.startsWith('전남권')).every(p=>p.channels.length===1 && p.channels[0].url===R.sources[0].url),'current contact fallback is the existing official education office directory');
assert.ok(!JSON.stringify(R).includes('www.jne.go.kr/thsupport'),'no known broken public address remains');
const gw=R.programs.find(p=>p.t==='광주권 교원보호공제(2026 약관·신청서)');
assert.ok(gw&&gw.reviewStatus==='review-needed'&&!gw.amount,'the new mutual aid must retain merger-terms caveat');
assert.equal(gw.contact,'062-380-4158');
assert.ok(gw.source.includes(10) && R.sources[10].url.includes('forteacher.jge.go.kr'));
// 2026-11-28 주간 점검: 전남권 구 주소 접근 불가, 이전 확인일 및 기존 근거 유지.
for (const p of R.programs.filter(p=>p.t.startsWith('전남권'))) {
  // 원문은 다시 열렸지만 번호 차이·통합 뒤 승계·광주권 적용 범위가 풀리지 않아 확인 필요로 남아요
  assert.equal(p.reviewStatus,'review-needed');
  assert.equal(p.status,'신청 전 확인');
  assert.ok(p.apply.includes('관할 교육지원청'));
  // 2026. 11. 28. 접속 불가와 2026. 12. 13. 원문 재확인은 늘 보이는 변경 안내(change) 한 곳에 — 접힌 주의 문구에 되풀이하지 않아요
  // 법률상담은 2026. 12. 19. 공식 안내 번호로 바꿔 변경 안내가 번호 변경으로 바뀌었어요
  if (/법률상담/.test(p.t)) assert.ok(p.change.checkedAt==='2026-12-19' && p.change.text.includes('061-260-0623'),'legal contact change is stated in the change notice');
  else assert.ok(p.change && p.change.checkedAt==='2026-12-13' && p.change.text.includes('2026. 11. 28.'),'access failure history and re-check date must stay visible in the change notice');
  assert.ok(p.source.every(i=>R.sources[i].verifiedAt>='2026-12-13'),'change re-check date is backed by re-read sources');
  assert.ok(!p.amount,'no limit is promoted to the amount field while succession is unverified');
  assert.ok(!String(p.caution||'').includes('2026. 11. 28.') && !String(p.sum).includes('2026. 11. 28.'),'access failure stated once');
  assert.ok(p.verifiedAt < '2026-11-28','카드 전체 확인일은 승계·번호 차이가 풀릴 때까지 갱신하지 않음');
}
assert.equal(R.programs.filter(p=>p.t.startsWith('전남권')).length,3);
assert.ok(R.hotSummary.includes('관할 교육지원청') && R.hotSummary.includes('061-260-0623') && !R.hotSummary.includes('0535'));
assert.ok(D.REGION_ORDER.includes('chungnam')&&D.REGIONS.chungnam.programs.length===4);
console.log('PASS integrated region: 16 regions / 192 entries; 24 educational offices / 27 jurisdictions; 8 source-linked entries, original 15 regions / 184 preserved');
