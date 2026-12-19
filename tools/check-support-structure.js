// 지원 카드 정보 구조 회귀 검사(2026-12-04 PR ②) — node tools/check-support-structure.js
// 설계·작성 원칙: docs/design-system.md ‘지원 카드 변경 안내·지원 기준’
//  1) 화면 함수(app.js의 changeNotice·criteriaBox·programChannels·actionButtons)를 가짜 데이터로 돌려요(실데이터 개수에 기대지 않음).
//     · 기준 이름은 세 가지 문구 그대로, 같은 기준의 행은 한 묶음, 현재 지원 기준 값만 굵게(CSS)
//     · 변경 안내는 제목에 정책 시행일, 날짜 줄에는 변경 확인일 · 전체 자료 확인일(check-phase-c1 J)
//     · 확인 전 번호(contactStatus: 'unverified')는 주 버튼이 아니고 ‘기존 번호(확인 필요)’로 맨 뒤에
//     · 새 필드가 없는 카드는 지금 모양 그대로(같은 HTML)
//  2) 실데이터: 이번에 구조를 바꾼 9장의 숫자·날짜·연락처가 하나도 빠지지 않았는지, 기존·개정 금액이 확정 금액처럼 보이지 않는지,
//     전체 자료 확인일(verifiedAt)을 최신 날짜로 바꾸지 않았는지 확인해요.
//     이 카드를 공식 자료로 다시 확인해 기준을 바꿀 때는(예: 경기 새 약관 원문 확인 → current) 이 검사의 기대값도 함께 고쳐요.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadSiteData } = require('./lib/load-site-data');
const ROOT = path.join(__dirname, '..');
const APP = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const CSS = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');

// app.js에서 최상위 함수·상수 하나를 그대로 떼어 와요(괄호 짝 맞추기)
function extract(kind, name) {
  const start = APP.indexOf(`\n${kind} ${name}${kind === 'function' ? '(' : ' ='}`);
  assert.ok(start >= 0, `app.js에 ${kind} ${name}이 없어요`);
  let depth = 0, i = start + 1, opened = false;
  for (; i < APP.length; i++) {
    const ch = APP[i];
    if ('{[('.includes(ch)) { depth++; opened = true; }
    else if ('}])'.includes(ch)) depth--;
    if (opened && depth === 0 && (kind === 'function' ? ch === '}' : ch === ';')) break;
    if (kind !== 'function' && opened && depth === 0 && ch === '\n') break;
  }
  return APP.slice(start, i + 1);
}
const FNS = ['changeNotice', 'criteriaBox', 'callout', 'fmtDate', 'programChannels', 'firstPhone', 'actionButtons', 'telHref'];
const CONSTS = ['CHANNEL_ORDER', 'CHANNEL_LABEL', 'CRITERIA_BASIS', 'CRITERIA_REPLACES'];
const ctx = vm.createContext({});
vm.runInContext([...CONSTS.map(n => extract('const', n)), ...FNS.map(n => extract('function', n))].join('\n') +
  `\nthis.F = { ${FNS.join(', ')}, ${CONSTS.join(', ')} };`, ctx);
const F = ctx.F;
const strip = html => html.replace(/<[^>]+>/g, '');

// ── 1) 화면 함수 ──────────────────────────────────────────────
assert.deepEqual({ ...F.CRITERIA_BASIS }, { current: '현재 지원 기준', prior: '기존 지원 기준', revision: '개정 안내(세부 조건 확인 필요)' }, '기준 이름 세 가지(승인 문구 그대로)');
const box = F.criteriaBox([
  { basis: 'current', label: '대상 A', value: '200만 원 이내' },
  { basis: 'prior', label: '지원 한도', value: '300만 원 한도', ref: '2026. 4. 30. 고시 기준' },
  { basis: 'prior', label: '지원 대상', value: '위원회 인정 교원' },
  { basis: 'revision', label: '치료비', value: '사고당 300만 원', ref: '11. 30. 보도' }
]);
assert.equal((box.match(/class="criteria-group /g) || []).length, 3, '같은 기준의 행은 한 묶음(현재 1 · 기존 1 · 개정 1)');
assert.deepEqual([...box.matchAll(/<p class="support-amount-label">([^<]+)<\/p>/g)].map(m => m[1]), ['현재 지원 기준', '기존 지원 기준', '개정 안내(세부 조건 확인 필요)'], '묶음 제목은 기준 이름 그대로, 데이터 순서대로');
assert.match(box, /^<div class="support-amount support-criteria">/, '지원 범위 상자와 같은 바탕(기존 토큰)');
assert.match(box, /<div class="criteria-group is-prior"><p class="support-amount-label">기존 지원 기준<\/p><dl class="criteria-rows"><div><dt>지원 한도<\/dt><dd>300만 원 한도<span class="criteria-ref">2026\. 4\. 30\. 고시 기준<\/span><\/dd><\/div>/, '행은 dt(항목)·dd(값) + 근거(작게)');
assert.ok(!/확인하세요|확인해 주세요/.test(strip(box)), '지원 기준 상자는 확인 요청 문구를 만들지 않아요(변경 안내 한 곳에)');
// 굵기: 현재 지원 기준 값만 굵게, 기존·개정 안내 값은 보통 굵기(확정 금액처럼 보이지 않게)
assert.match(CSS, /\.support-criteria\s*\{\s*font-weight:\s*400;\s*\}/, '지원 기준 상자는 보통 굵기에서 시작');
assert.match(CSS, /\.criteria-group\.is-current dd\s*\{\s*font-weight:\s*600;\s*\}/, '현재 지원 기준 값만 굵게');
assert.ok(!/\.criteria-group\.is-(prior|revision)[^{]*\{[^}]*font-weight:\s*[6-9]00/.test(CSS), '기존·개정 안내 값을 굵게 만들지 않아요');
assert.ok(!/<(b|strong)>/.test(box), '값에 굵은 글씨 태그를 쓰지 않아요');

const n1 = F.changeNotice({ label: '개정 고시', effectiveAt: '2026-11-26', checkedAt: '2026-12-02', text: '세부 기준은 담당관에 확인하세요.' });
assert.equal(n1, '<div class="callout callout-caution support-change"><p class="callout-title">개정 고시 · 2026. 11. 26. 시행</p><p>세부 기준은 담당관에 확인하세요.</p></div>', '변경 안내: 기존 ‘주의’ 안내 상자, 제목에 정책 시행일');
const n2 = F.changeNotice({ label: '안내 페이지 접속 불가', checkedAt: '2026-12-02', text: '현재 신청 방법은 전화로 확인해 주세요.' });
assert.match(n2, /<p class="callout-title">안내 페이지 접속 불가<\/p>/, '시행일이 없으면 제목에 날짜를 만들지 않아요(확인일은 날짜 줄에)');
assert.ok(!/2026\. 12\. 2\./.test(n2), '변경 확인일을 안내 상자에 되풀이하지 않아요');

const card = { contact: '061-000-0000(기존 번호)', contactStatus: 'unverified', channels: [{ type: 'guide', label: '교육지원청 목록', url: 'https://example.go.kr/list' }] };
const btns = F.actionButtons(F.programChannels(card));
const order = [...btns.matchAll(/<a class="([^"]+)" href="([^"]+)"/g)].map(m => ({ cls: m[1], href: m[2] }));
assert.equal(order.length, 2);
assert.equal(order[0].href, 'https://example.go.kr/list', '권하는 경로가 첫 버튼');
assert.equal(order[0].cls, 'btn btn-primary', '권하는 경로가 주 버튼');
assert.equal(order[1].cls, 'btn btn-secondary btn-unverified btn-call', '확인 전 번호는 점선 보조 버튼(전화 버튼 모양은 유지)');
assert.match(order[1].href, /^tel:0610000000/, '번호와 전화 걸기는 그대로');
assert.match(strip(btns), /기존 번호\(확인 필요\) 061-000-0000/, '버튼 글자로도 ‘확인 필요’를 알려요(색만으로 구분하지 않음)');
assert.match(CSS, /\.btn-unverified\s*\{\s*border-style:\s*dashed;\s*\}/, '점선 테두리');
// 같은 카드에 다른 경로가 많아도 확인 전 번호는 주 버튼이 되지 않아요
const many = F.actionButtons(F.programChannels({ ...card, channels: [] }));
assert.ok(!/btn-primary/.test(many) && /btn-unverified/.test(many), '번호만 남아도 주 버튼으로 올리지 않아요');
// 새 필드가 없는 카드: 버튼 모양·순서·글자가 그대로(주 버튼 = 우선순위 첫 경로, 전화는 ‘전화 문의’)
const plain = F.actionButtons(F.programChannels({ contact: '032-1395(1번)', channels: [{ type: 'guide', url: 'https://example.go.kr/g' }, { type: 'apply', url: 'https://example.go.kr/a' }] }));
assert.deepEqual([...plain.matchAll(/<a class="([^"]+)" href="([^"]+)"/g)].map(m => m[1] + ' ' + m[2]),
  ['btn btn-primary https://example.go.kr/a', 'btn btn-secondary btn-call tel:0321395', 'btn btn-secondary https://example.go.kr/g'], '기존 카드 버튼 순서·모양 그대로');
assert.match(strip(plain), /☎ 전화 문의 032-1395공식 안내/, '기존 전화 버튼 글자 그대로');
assert.ok(!/btn-unverified|확인 필요/.test(plain), '기존 카드에 확인 전 표시가 생기지 않아요');

// 렌더링 자리: 새 필드가 없는 카드는 같은 HTML(같은 줄에 붙여 빈 줄·공백이 생기지 않게)
const tpl = (APP.match(/renderSupport\(\) \{[\s\S]*?const items = programs\.map\(p => `([\s\S]*?)`\)\.join\(''\);/) || [])[1];
assert.ok(tpl, 'renderSupport 카드 템플릿을 찾지 못했어요');
assert.match(tpl, /'support-period'\) : ''\}\$\{p\.change \? changeNotice\(p\.change\) : ''\}\r?\n/, '변경 안내는 기간 안내 바로 뒤, 제목·배지 바로 아래 한 곳');
assert.match(tpl, /\$\{p\.criteria \? criteriaBox\(p\.criteria\) : p\.amount \? `<p class="support-amount">/, '지원 기준이 있으면 지원 범위 문장 대신(한 곳에만)');
assert.ok(tpl.indexOf('changeNotice') < tpl.indexOf('${p.sum}') && tpl.indexOf('criteriaBox') > tpl.indexOf('${p.sum}'), '순서: 제목·배지 → 변경 안내 → 요약 → 지원 기준');
assert.ok(!/<details[\s\S]*changeNotice/.test(tpl), '변경 안내는 접힌 상자 안에 두지 않아요');

// ── 2) 실데이터 ───────────────────────────────────────────────
const D = loadSiteData(ROOT);
const fmt = d => { const [y, m, dd] = d.split('-').map(Number); return `${y}. ${m}. ${dd}.`; };
// 화면에 보이는 글(접힌 상세 포함): 지원 기준이 대신하는 항목은 빼요(app.js supportDetail과 같은 규칙)
function shown(p) {
  const moved = new Set((p.criteria || []).map(r => F.CRITERIA_REPLACES[r.label]).filter(Boolean));
  return [p.t, p.sum, p.change && `${p.change.label} ${p.change.effectiveAt ? fmt(p.change.effectiveAt) + ' 시행' : ''} ${p.change.text}`,
    ...(p.criteria || []).map(r => `${r.label} ${r.value} ${r.ref || ''}`), p.criteria ? '' : p.amount, p.apply, p.contact,
    moved.has('eligibility') ? '' : p.eligibility || p.target, moved.has('timing') ? '' : p.timing, p.documents, p.caution, p.org].filter(Boolean).join(' ');
}
const squash = s => s.replace(/\s+/g, '');
// 이번에 구조를 바꾼 9장: [지역, 제목, 전체 자료 확인일(그대로), 수정 전 화면의 숫자·날짜·연락처(eec782b에서 뽑음)]
const TARGETS = [
  ['incheon', '심리 상담 지원', '2026-10-23', ['2026.5.', '2027.2.', '300만원', '11.26.', '200만원', '2026.9.1.', '1년', '032-1395']],
  ['incheon', '보호조치 비용(치료비·약제비·상담비)', '2026-10-03', ['2026.11.26.', '4.30.', '300만원', '1회', '11.26.', '30일', '15일', '032-1395']],
  ['incheon', '치유·회복 프로그램', '2026-10-23', ['11월', '2026.5.', '2027.2.', '2일', '2026.4.', '6월', '1회', '3회', '2026.11.', '2026년', '032-1395']],
  ['gyeonggi', '보호조치 비용·교원보호공제 치료비', '2026-12-13', ['12.1.', '200만원', '11.30.', '300만원', '1년', 'ggssia77@ssif.or.kr', '1600-8787', '14일']],
  ['gyeonggi', '교원보호공제', '2026-12-13', ['2026.3.1.', '2027.2.28.', '12.1.', '2억5천만원', '1억원', '7,000만원', '1,200만원', '200만원', '30만원', '2026.4.1.', '300만원', '14일', '100만원', '500만원', '11.30.', 'ggssia77@ssif.or.kr', '1600-8787', '1588-5255']],
  ['daejeon', '교육활동보호관 법률상담(교권전담변호사·우리학교 변호사)', '2026-10-23', ['38명', '2026.9.', '12월', '2일', '042-616-8239']],
  ['jeonnamgwangju', '전남권 권역별 교육활동보호 전담변호사 법률상담', '2026-11-03', ['09:30', '17:30', '061-260-0623']],
  ['jeonnamgwangju', '전남권 교육활동보호센터 개인상담·심리치료 신청 안내', '2026-11-07', ['6개월', '2026.11.28.', '2026.10.15.', '2026년']],
  ['jeonnamgwangju', '전남권 교원보호공제 기존 안내·신청 경로 확인', '2026-11-03', ['2026.4.3.', '2026.11.28.', '2026.7.1.']]
];
const card9 = {};
for (const [id, t, verifiedAt, tokens] of TARGETS) {
  const p = D.REGIONS[id].programs.find(x => x.t === t);
  assert.ok(p, `[${id}] ${t}: 카드가 없어요(이름 변경·통합·삭제라면 이 검사의 기대값도 고쳐요)`);
  card9[`${id}:${t}`] = p;
  assert.equal(p.verifiedAt, verifiedAt, `[${id}] ${t}: 전체 자료 확인일(verifiedAt)을 최신 날짜로 바꾸지 않아요(바뀐 내용만 확인한 날은 change.checkedAt)`);
  assert.ok(p.change, `[${id}] ${t}: 변경 안내(change)가 있어요`);
  const text = squash(shown(p));
  for (const tok of tokens) assert.ok(text.includes(squash(tok)), `[${id}] ${t}: 수정 전 화면의 ‘${tok}’가 빠졌어요`);
}
const rows = (p, basis) => (p.criteria || []).filter(r => r.basis === basis).map(r => `${r.label} ${r.value} ${r.ref || ''}`).join(' | ');
// 경기: 2026-12-13 공제회 자료실의 「교원보호공제 약관」(2026. 12. 1. 시행) 원문으로 치료비 사고당 300만 원을 확인해 현재 지원 기준으로 옮겼어요.
// 종전 200만 원은 ‘기존 지원 기준’(2026. 4. 1. 약관, 11. 30.까지)으로만 남고, 두 금액이 같은 기준 묶음에 섞이지 않아요.
// 약관에 부칙(경과규정)이 없어 12. 1. 전 사고의 적용 한도는 정해지지 않았으므로 변경 안내(change)와 확인할 곳(공제회)은 유지해요.
// 보도(2차 자료)에만 있던 ‘확인서’ 같은 표현이 현재 기준에 들어오지 않고, 개정 안내(revision) 행도 더는 없어요(원문으로 대체).
for (const t of ['보호조치 비용·교원보호공제 치료비', '교원보호공제']) {
  const p = card9['gyeonggi:' + t];
  assert.match(rows(p, 'current'), /치료비[^|]*300만 원[^|]*2026\. 12\. 1\. 시행 약관/, `[경기] ${t}: 치료비 300만 원은 12. 1. 시행 약관 원문 근거의 현재 지원 기준`);
  assert.match(rows(p, 'prior'), /치료비[^|]*200만 원[^|]*2026\. 4\. 1\. 약관/, `[경기] ${t}: 치료비 200만 원은 4. 1. 약관 기준의 기존 지원 기준`);
  assert.ok(!/300만 원/.test(rows(p, 'prior')) && !/치료비[^|]*200만 원/.test(rows(p, 'current')), `[경기] ${t}: 기존·현재 금액이 섞이지 않아요`);
  assert.equal(rows(p, 'revision'), '', `[경기] ${t}: 원문 확인 뒤에는 보도 기준(개정 안내) 행이 남지 않아요`);
  assert.ok(!/보도/.test(p.change.label) && !/확인서/.test(rows(p, 'current')), `[경기] ${t}: 원문 확인 뒤에는 보도 기준 표현을 현재 기준에 쓰지 않아요`);
  assert.equal(p.change.effectiveAt, '2026-12-01');
  assert.equal(p.change.checkedAt, '2026-12-13');
  assert.match(p.change.text, /12\. 1\. 전에 생긴 사고/, `[경기] ${t}: 12. 1. 전 사고의 적용 한도가 미확정임을 알려요`);
  assert.match(p.change.text, /공제회에 확인/, `[경기] ${t}: 확인할 곳은 변경 안내 한 곳에`);
  assert.ok(p.source.includes(D.REGIONS.gyeonggi.sources.findIndex(s => /2026\. 12\. 1\. 시행/.test(s.title) && /gessia\.or\.kr\/compe\/dataroom/.test(s.url))), `[경기] ${t}: 12. 1. 시행 약관 원문을 출처로 연결`);
}
assert.equal(card9['gyeonggi:보호조치 비용·교원보호공제 치료비'].reviewStatus, 'review-needed', '[경기] 치료비: 교육청 안내(1인당 200만 원)와 약관(사고당 300만 원) 차이가 풀릴 때까지 확인 필요 유지');
// 인천: 개정 고시 제2026-477호 원문(2026. 12. 13. 대조)으로 확인한 대상·한도·범위·경과조치는 현재 지원 기준, 고시에 없는 청구 방식만 기존 지원 기준
{
  const p = card9['incheon:보호조치 비용(치료비·약제비·상담비)'];
  const src = D.REGIONS.incheon.sources.findIndex(s => /제2026-477호/.test(s.title) && /nttSn=3389771/.test(s.url));
  assert.ok(src >= 0 && D.REGIONS.incheon.sources[src].verifiedAt >= '2026-12-13', '[인천] 개정 고시 원문 출처는 원문 대조일 이후로 확인');
  assert.ok(p.source.includes(src), '[인천] 보호조치 비용 카드는 개정 고시 원문을 출처로 연결');
  assert.match(rows(p, 'current'), /지원 대상 [^|]*학교장이[^|]*2026\. 11\. 26\. 개정 고시 제2조/, '[인천] 학교장 인정 교원은 고시 원문 제2조 근거의 현재 지원 기준');
  assert.match(rows(p, 'current'), /지원 한도 1인당 300만 원 한도[^|]*2026\. 11\. 26\. 개정 고시 제5조/, '[인천] 300만 원 한도는 고시 원문 제5조 근거의 현재 지원 기준');
  assert.match(rows(p, 'current'), /지원 범위 [^|]*상해진단서·진단서·소견서 발급비[^|]*제6조/, '[인천] 발급비 포함은 고시 원문 제6조 근거');
  assert.match(rows(p, 'current'), /경과조치 [^|]*종전 고시[^|]*부칙 제2조/, '[인천] 경과조치는 고시 부칙 근거');
  assert.match(rows(p, 'prior'), /청구 방식 1회 청구[^|]*수정 계획/, '[인천] 고시에 없는 1회 청구는 수정 계획 기준의 기존 지원 기준');
  assert.ok(!/300만 원/.test(rows(p, 'prior')), '[인천] 300만 원 한도를 기존 기준에 되풀이하지 않아요');
  assert.equal(rows(p, 'revision'), '', '[인천] 원문 대조 뒤에는 개정 안내(세부 조건 확인 필요) 행이 남지 않아요');
  assert.equal(p.change.effectiveAt, '2026-11-26');
  assert.equal(p.change.checkedAt, '2026-12-18');
  assert.match(p.change.text, /시행일은 보도자료 기준/, '[인천] 고시 부칙의 시행일이 빈칸이라 시행일 근거(보도자료)를 밝혀요');
  assert.equal(p.reviewStatus, 'review-needed', '[인천] 시행일 표기 차이가 풀릴 때까지 확인 필요 유지');
  assert.equal(p.eligibility, undefined, '[인천] 대상은 지원 기준 행 한 곳에(접힌 상세에 되풀이하지 않음)');
  const q = card9['incheon:심리 상담 지원'];
  assert.match(rows(q, 'current'), /200만 원 이내/, '[인천] 아동학대 피신고·소진 교원 200만 원은 현행 자료로 확인한 기준');
  assert.match(rows(q, 'current'), /침해 피해 교원 [^|]*300만 원[^|]*2026\. 11\. 26\. 개정 고시 제5조/, '[인천] 침해 피해 교원 300만 원은 개정 고시 원문으로 확인한 현재 기준');
  assert.equal(rows(q, 'revision'), '', '[인천] 심리 상담 카드에도 개정 안내 행이 남지 않아요');
  assert.equal(q.change.checkedAt, '2026-12-13');
}
// 전남권 법률상담: 2026-12-19 공식 안내의 061-260-0623으로 바꿔 확인 전 번호 표시를 뗐어요. 표시 규칙(확인 전 번호는 보조 버튼)은 사본으로 계속 확인해요
{
  const p = card9['jeonnamgwangju:전남권 권역별 교육활동보호 전담변호사 법률상담'];
  assert.equal(p.contactStatus, undefined);
  assert.match(p.contact, /^061-260-0623/, '[전남권] 공식 안내에 적힌 본청 총괄 번호');
  const b = F.actionButtons(F.programChannels({ ...p, contactStatus: 'unverified' }));
  assert.match(b, /^<div class="channel-row"><a class="btn btn-primary" href="https:\/\/gen\.go\.kr\//, '[전남권] 교육지원청 목록이 주 버튼');
  assert.match(strip(b), /기존 번호\(확인 필요\) 061-260-0623/);
  assert.match(p.change.text, /061-260-0623.*061-260-0535/, '[전남권] 새 안내 번호와 예전 번호는 변경 안내에서 함께 보여요');
  assert.equal(p.reviewStatus, 'review-needed', '[전남권] 여수권 번호 표기 차이·통합 뒤 담당 재배정이 풀릴 때까지 확인 필요');
  const flagged = D.REGION_ORDER.flatMap(id => D.REGIONS[id].programs.filter(x => x.contactStatus).map(x => `${id}:${x.t}`));
  assert.deepEqual([...flagged], [], '확인 전 번호 표시는 근거가 있는 카드에만(다른 지역 번호 버튼은 그대로)');
}
// 전 카드: 새 필드가 없는 카드는 지원 범위 문장·버튼이 그대로, 새 필드가 있는 카드는 규칙대로
let plainCards = 0, newCards = 0;
for (const id of D.REGION_ORDER) for (const p of D.REGIONS[id].programs) {
  const html = F.actionButtons(F.programChannels(p));
  if (!p.change && !p.criteria && !p.contactStatus) {
    plainCards++;
    assert.ok(!/btn-unverified/.test(html), `[${id}] ${p.t}: 기존 카드 버튼이 바뀌었어요`);
    if (html) assert.match(html, /^<div class="channel-row"><a class="btn btn-primary[ "]/, `[${id}] ${p.t}: 첫 버튼은 주 버튼`);
    continue;
  }
  newCards++;
  if (p.criteria) assert.equal(p.amount, undefined, `[${id}] ${p.t}: 지원 범위는 한 곳에만`);
}
assert.equal(plainCards + newCards, D.REGION_ORDER.reduce((n, id) => n + D.REGIONS[id].programs.length, 0));
console.log(`PASS support structure: render functions (3 basis labels, grouping, weight, change title, unverified contact) · ${Object.keys(card9).length} restructured cards keep every number/date/contact and verifiedAt · ${plainCards} cards without new fields unchanged`);
