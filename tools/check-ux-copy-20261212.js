// 2026-12-12 UX·문구 교차감사 회귀 검사(Node 내장 모듈만 사용).
// 1) 고친 비문·조사 오류·반대로 읽히는 문장이 다시 들어오지 않는지
// 2) 지역 값을 끼워 넣은 공통 문장의 조사가 모든 지역에서 맞는지
// 3) 교사가 실제로 입력할 만한 검색어가 올바른 상황·제도로 이어지는지(app.js의 검색 함수를 그대로 사용)
// 4) 검색 0건 안내·출처 링크 접근 이름 같은 화면 문구가 유지되는지
// 정책 사실(금액·기한·연락처)은 다른 검사가 고정해요. 이 검사는 문장 형태와 검색 연결만 봐요.
'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

// index.html에 적힌 순서 그대로 지역 파일을 읽어요
const html = read('index.html');
const regionFiles = [...html.matchAll(/src="(data\/regions\/[a-z]+\.js)/g)].map(m => m[1]);
assert.equal(regionFiles.length, 16, '지역 파일 16개');
const code = read('data/common.js') + '\n' + regionFiles.map(read).join('\n') +
  '\nvar UX_QA = { SITUS, BENEFITS, FAQS, QUICK, REGIONS, REGION_ORDER, NEUTRAL_TERMS };';
const ctx = vm.createContext({ console });
vm.runInContext(code, ctx, { timeout: 3000 });
const { SITUS, BENEFITS, FAQS, QUICK, REGIONS, REGION_ORDER, NEUTRAL_TERMS } = ctx.UX_QA;
assert.equal(REGION_ORDER.length, 16);
assert.equal(Object.values(REGIONS).reduce((n, r) => n + r.programs.length, 0), 192, '지원 카드 192개 유지');
assert.equal(SITUS.length, 38, '상황 38개 유지');

// 화면에 보이는 모든 데이터 문자열(URL 제외)
const texts = [];
const walk = (v, key) => {
  if (v == null) return;
  if (typeof v === 'string') { if (key !== 'url' && key !== 'officeUrl') texts.push(v); return; }
  if (Array.isArray(v)) { v.forEach(x => walk(x, key)); return; }
  if (typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], k);
};
walk({ SITUS, BENEFITS, FAQS, QUICK, REGIONS });
const all = texts.join('\n');

// 1) 고친 문장이 되돌아오지 않아요
const banned = [
  ['설치와, 민원 과정에서', '명사구와 절이 대등하게 이어진 비문(대전·경북·세종)'],
  ['고등학교·특수학교도 교육지원청이에요', '대구 areaNote 주술 불일치'],
  ['확정되면 돌려받아요', '환수 문장이 교사가 돈을 받는 뜻으로 읽힘(부산)'],
  ['지원금을 돌려받아요', '환수 문장이 교사가 돈을 받는 뜻으로 읽힘(인천)'],
  ['특이민원을 공동 대응', '‘대응하다’ 조사 오류'],
  ['다친 상해치료비', '꾸밈 관계 오류'],
  ['교육지원청에 내 확인서', '‘내(나의) 확인서’로 읽힘'],
  ['112. 반복해서', '서술어 없는 문장'],
  ['침해 관련자와 즉시 분리', '목적어 누락'],
  ['비용 부담은 피해 교원 또는 학교장이', '주제-서술 불일치'],
  ['아동학대 신고를 받았어요', '신고의무자가 신고를 접수한 뜻으로도 읽힘'],
  ['아동학대 신고를 받으면', '신고의무자가 신고를 접수한 뜻으로도 읽힘'],
  ['지원하지 않아요(초과분만)', '지원하지 않는다는 뜻과 초과분 지원이 거꾸로 읽힘'],
  ['공립유,', '줄임말(공립 유치원)'],
  ['초·중·고·특·각종', '줄임말(특수)'],
  ['(교보위', '줄임말(지역교권보호위원회)'],
  ['원스톱 법률 동행', '강원 사업명은 ‘원스톱 변호사 법률지원’'],
  ['형사고소된(아동학대 고소 포함) 다음 교원:', '강원 대상 문장은 서술형(대상 범위 동일)'],
  ['1. 1.~12. 31.이에요', '공제기간은 ‘부터 … 까지예요’(대전·제주)'],
  ['현행 적용 여부가 확인되지 않았으니, 통지서를 받으면 바로', 'GN-17 통지 후 행동 안내 문장 분리'],
  ['공제 분쟁조정(초기 법률 자문·조정·손해액 검토)은 070-7848-0794로 신청하고', 'IC-16 공제 분쟁조정의 별도 서비스·제외 조건 주어 명확화'],
  ['마음충전(모든 교원)·심층치유(침해·트라우마로 어려운 교원, 1박 2일 또는 2박 3일 합숙)·힐링성장(침해 등으로 어려운 교원 중 희망자)은 소속 교육지원청 교권보호지원센터가', 'GG-07 프로그램별 대상·신청 경로 구조화'],
  ['세부 한도는 법률 지원 카드 참고', 'GG-10 실제 카드 제목 연결'],
];
for (const [phrase, why] of banned) assert.ok(!all.includes(phrase), `되돌아온 문구: ‘${phrase}’ — ${why}`);
assert.ok(all.includes('현행 적용 여부는 확인되지 않았어요. 통지서를 받으면 바로'), 'GN-17 안내 문장 분리 유지');
assert.ok(all.includes('이 중재와 별도로 교원보호공제 분쟁조정 서비스'), 'IC-16 별도 공제 분쟁조정 안내 유지');
assert.ok(all.includes('세 프로그램은 소속 교육지원청 경기교권보호지원센터'), 'GG-07 프로그램별 안내 유지');
assert.ok(all.includes('세부 한도는 ‘SOS! 경기교육법률지원단’ 항목을 참고하세요'), 'GG-10 실제 카드명 참조 유지');

// 2) {HOT2}를 끼워 넣은 FAQ 조사: 받침과 관계없는 ‘에’를 써요(‘…교육지원청로’, ‘…팀(…)로’ 방지)
const faq = FAQS.find(f => f.a.includes('{HOT2}'));
assert.ok(faq, '{HOT2}를 쓰는 FAQ');
assert.ok(faq.a.includes('{HOT2}에 문의할 수 있어요'), 'FAQ는 ‘{HOT2}에 문의할 수 있어요’ 형태');
for (const terms of [NEUTRAL_TERMS, ...REGION_ORDER.map(id => REGIONS[id].terms)]) {
  const rendered = faq.a.replace(/\{HOT2\}/g, terms.HOT2);
  assert.ok(!/[가-힣)]로 할 수 있어요/.test(rendered), '조사 오류: ' + rendered);
}

// 3) 검색: app.js의 검색 함수를 그대로 꺼내 써요
const app = read('app.js');
const grab = name => {
  const start = app.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'app.js 함수 ' + name);
  let depth = 0, i = app.indexOf('{', start);
  for (; i < app.length; i++) { if (app[i] === '{') depth++; else if (app[i] === '}' && --depth === 0) break; }
  return app.slice(start, i + 1);
};
const searchCtx = vm.createContext({});
vm.runInContext(['normalizeGuideSearch', 'guideSearchTerms', 'matchesGuideSearch', 'matchesBenefit'].map(grab).join('\n') +
  '\nvar Q = { guideSearchTerms, matchesGuideSearch, matchesBenefit };', searchCtx);
const { guideSearchTerms, matchesGuideSearch, matchesBenefit } = searchCtx.Q;
const situHits = q => SITUS.filter(s => matchesGuideSearch(s, q)).map(s => s.title);
const careHits = q => BENEFITS.filter(b => matchesBenefit(b, guideSearchTerms(q))).map(b => b.id);
const threat = '나나 가족을 해치겠다는 구체적인 협박을 받았어요';
for (const q of ['가만두지 않겠다', '학부모 협박', '보호자 협박', '협박']) assert.ok(situHits(q).includes(threat), `상황 검색 ‘${q}’ → 협박 상황`);
for (const q of ['악성민원', '악성 민원']) assert.ok(situHits(q).includes('이미 처리한 같은 민원을 계속 제기해요'), `상황 검색 ‘${q}’ → 반복 민원`);
for (const q of ['아동학대 신고', '아동학대신고', '아동학대']) assert.ok(situHits(q).includes('아동학대로 신고됐어요'), `상황 검색 ‘${q}’ → 피신고 상황`);
for (const q of ['며칠', '출근 못', '결근', '침해 휴가', '특별휴가', '쉬고 싶']) assert.ok(careHits(q).includes('special-leave'), `제도 검색 ‘${q}’ → 특별휴가`);
for (const q of ['결근', '출근 못']) assert.ok(careHits(q).includes('sick-leave'), `제도 검색 ‘${q}’ → 병가`);

// 4) 화면 문구
assert.ok(/id="guide-empty"[^']*App\.nav\(\\'support\\'\)[^']*지원 찾기/.test(app), '상황 0건 안내에 지원 찾기 연결');
assert.ok(app.includes('aria-label="${escapeAttr(`근거 자료${arr.length > 1 ?'), '출처 링크 접근 이름에 자료 제목');
assert.ok(!app.includes('우선입니다'), '랜딩 112 안내 해요체');
assert.ok(!app.includes('알려주세요'), '‘알려 주세요’ 띄어쓰기 통일');
assert.ok(app.includes('aria-label="지원 정보 변경 내역 닫기"'), '업데이트 창 닫기 이름 = 창 제목');
assert.ok(!app.includes('>지원 방법 보기<'), '홈 연락처 패널 버튼은 메뉴 이름(지원 찾기)과 같게');

console.log(`PASS UX copy 2026-12-12: ${banned.length} reverted-phrase guards · HOT2 particle ${REGION_ORDER.length + 1} term sets · guide/care search synonyms · empty-state & source link names`);
