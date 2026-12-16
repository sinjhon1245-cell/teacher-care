// 운영자 ‘정보 관리’·‘운영 리포트’용 자료 만들기 — 저장소에 이미 있는 기록만 모아 admin/ops-info.json에 써요.
//   node tools/build-ops-info.js          → 파일 갱신
//   node tools/build-ops-info.js --check  → 지금 데이터와 다르면 실패(CI)
//
// 가져오는 곳(새로 판단하거나 고치지 않아요)
//   data/common.js·data/regions/*.js   확인일(verifiedAt·contactsVerifiedAt·areasVerifiedAt)·재확인일(reviewBy·areasReviewBy)·
//                                       확인 상태(reviewStatus)·공식 기간 마지막 날(validUntil)·근거 자료 갱신일(sourceUpdatedAt)
//   docs/audit/national-review-status.json  지역별 정기 점검(마지막 점검·다음 점검·결과 분류·남은 확인 사항·시행 예정 자료)
//   data/updates.js                    서비스 변경 이력(공개·내부 기록 그대로)
// ‘오늘’에 따라 달라지는 판단(기한 지남·오래됨)은 넣지 않아요. 운영자 화면이 열 때의 한국 날짜로 계산해요(파일이 날마다 바뀌지 않게).
// 저장소(Redis)에 넣지 않고 운영자 프로젝트의 정적 파일로만 배포해요(Vercel 계정 인증 뒤에서만 열려요).
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { loadSiteData, ROOT } = require('./lib/load-site-data');

const OUT = path.join(ROOT, 'admin', 'ops-info.json');
const REVIEW = path.join(ROOT, 'docs', 'audit', 'national-review-status.json');

const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined && o[k] !== null && o[k] !== '').map(k => [k, o[k]]));
const DATE_KEYS = ['verifiedAt', 'sourceUpdatedAt', 'contactsVerifiedAt', 'areasVerifiedAt', 'reviewBy', 'areasReviewBy', 'validUntil', 'reviewStatus'];

function loadUpdates() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data/updates.js'), 'utf8') + ';this.__U = UPDATES;', ctx);
  return ctx.__U.map(u => ({ id: u.id, date: u.date, type: u.type, title: u.title, ...(u.visibility ? { visibility: u.visibility } : {}) }));
}

function build() {
  const D = loadSiteData();
  const R = JSON.parse(fs.readFileSync(REVIEW, 'utf8'));
  const common = {
    benefits: D.BENEFITS.map(b => ({ id: b.id, label: b.t, ...pick(b, DATE_KEYS) })),
    sources: D.COMMON_PUBLIC_SOURCES.map(s => ({ id: s.id, label: s.title, ...pick(s, DATE_KEYS), ...(s.url ? { url: s.url } : {}) }))
  };
  const regions = D.REGION_ORDER.map(id => {
    const r = D.REGIONS[id];
    const rv = R.regions[id] || null;
    const sources = r.sources.map((s, i) => ({ i, label: s.title, ...pick(s, DATE_KEYS), ...(s.url ? { url: s.url } : {}) }));
    const programs = r.programs.map((p, i) => {
      const src = [].concat(p.source === undefined ? [] : p.source).map(n => r.sources[n]).filter(Boolean);
      // 이 항목을 확인한 뒤에 근거 자료가 바뀐 경우(게시·시행일이 확인일보다 늦음) — 오늘과 상관없는 사실이라 미리 계산해요
      const changedAfter = p.verifiedAt ? [...new Set(src.filter(s => s.sourceUpdatedAt && s.sourceUpdatedAt > p.verifiedAt).map(s => s.sourceUpdatedAt))].sort() : [];
      return { i, label: p.t, ...(p.area ? { area: [].concat(p.area).join('·') } : {}), ...pick(p, DATE_KEYS), ...(changedAfter.length ? { sourceChangedAfter: changedAfter } : {}) };
    });
    return {
      id, short: r.short || id,
      region: pick(r, DATE_KEYS),
      programs, sources,
      benefits: Object.entries(r.benefits || {}).map(([bid, d]) => ({ id: bid, label: (D.BENEFITS.find(b => b.id === bid) || {}).t || bid, ...pick(d, DATE_KEYS) })),
      review: rv ? {
        status: rv.status, lastScanAt: rv.lastScanAt, lastDetailReviewAt: rv.lastDetailReviewAt, nextCheckAt: rv.nextCheckAt,
        dataChanged: !!rv.dataChanged, unresolved: rv.unresolved || [],
        upcoming: (rv.sources || []).filter(s => s.effectiveAt).map(s => ({ title: s.title, effectiveAt: s.effectiveAt, ...(s.publishedAt ? { publishedAt: s.publishedAt } : {}), ...(s.result ? { result: s.result } : {}) }))
      } : null
    };
  });
  return {
    $comment: '자동 생성 파일 — 고치지 말고 node tools/build-ops-info.js 로 다시 만들어요(원본: data/*.js · docs/audit/national-review-status.json · data/updates.js)',
    freshnessDays: D.FRESHNESS_DAYS,
    reviewStatuses: D.REVIEW_STATUSES,
    nationalReview: { statuses: R.statuses, rounds: R.rounds, rotation: R.rotation },
    common, regions,
    updates: loadUpdates()
  };
}

const text = JSON.stringify(build(), null, 1) + '\n';
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== text) {
    console.error('admin/ops-info.json이 지금 데이터·점검 기록과 달라요. node tools/build-ops-info.js 를 실행해 주세요.');
    process.exit(1);
  }
  console.log('ops-info.json 최신');
} else {
  fs.writeFileSync(OUT, text);
  console.log('ops-info.json 갱신:', path.relative(ROOT, OUT), `(${Buffer.byteLength(text)}B)`);
}
