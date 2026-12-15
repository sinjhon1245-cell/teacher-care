// 이용 통계용 목록(catalog) 만들기 — data/*.js의 화면·지역·제도·상황·지원 유형 id와 이름만 뽑아
// api/_lib/shared/catalog.json에 써요. 통계 수집 API는 이 목록에 있는 id만 세고(엉뚱한 값이 쌓이지 않게),
// 운영자 화면은 id를 이름으로 바꿔 보여 줘요.
//   node tools/build-catalog.js          → 파일 갱신(그다음 node tools/sync-admin-shared.js)
//   node tools/build-catalog.js --check  → 지금 데이터와 다르면 실패(CI)
'use strict';

const fs = require('fs');
const path = require('path');
const { loadSiteData, ROOT } = require('./lib/load-site-data');

const OUT = path.join(ROOT, 'api', '_lib', 'shared', 'catalog.json');

function build() {
  const D = loadSiteData();
  const pick = (list, label) => Object.fromEntries(list.map(x => [x.id, label(x)]));
  return {
    pages: { landing: '지역 선택 첫 화면', ...Object.fromEntries(D.PAGES.map(([id, label]) => [id, label])) },
    regions: { common: '공통 안내(지역 선택 안 함)', ...Object.fromEntries(D.REGION_ORDER.map(id => [id, D.REGIONS[id].short])) },
    benefit: pick(D.BENEFITS, b => b.t),
    compare: pick(D.COMPARISONS, c => c.t),
    situ: pick(D.SITUS, s => s.title),
    type: pick(D.SUPPORT_TYPES, t => t.label),
    step: Object.fromEntries(D.STEPS.map((s, i) => [String(i + 1), `${i + 1}단계 ${s.title}`]))
  };
}

const text = JSON.stringify(build(), null, 1) + '\n';
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== text) {
    console.error('api/_lib/shared/catalog.json이 지금 데이터와 달라요. node tools/build-catalog.js && node tools/sync-admin-shared.js 를 실행해 주세요.');
    process.exit(1);
  }
  console.log('catalog.json 최신');
} else {
  fs.writeFileSync(OUT, text);
  console.log('catalog.json 갱신:', path.relative(ROOT, OUT));
}
