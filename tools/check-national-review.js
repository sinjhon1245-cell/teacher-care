// 전국 지역별 점검 현황 검사 — node tools/check-national-review.js
// 운영 지침: docs/maintenance/information-review-guide.md
// docs/audit/national-review-status.json이 16개 지역을 빠짐없이, 같은 기준으로 기록하는지 확인해요(Node 기본 모듈만 사용).
//  · 지역 id가 사이트 지역(REGION_ORDER)과 정확히 같아요(빠짐·추가 없음), 4주 순환표가 16개 지역을 한 번씩 담아요
//  · 상태 값은 지침의 7개 중에서만, 날짜는 실제 날짜이고 오늘(KST) 이후가 아니에요
//  · 상세 원문 확인일은 전국 탐색일보다 늦을 수 없고, 다음 확인 예정일은 탐색일보다 뒤예요
//  · ‘미점검(not-reviewed)’ 지역은 그 회차 날짜로 탐색일을 적지 않아요(완료로 표시하지 않음)
//  · ‘원문 확인·변경 확인(confirmed·changed)’은 열람 수준 (c) 자료가 하나 이상 있어야 해요
//  · 데이터를 고쳤다고 적은 지역(dataChanged)은 changed 또는 partial 상태여야 해요
//  · 등록 사업 수가 사이트 데이터와 같아요
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSiteData } = require('./lib/load-site-data');
const { isRealDate, kstToday } = require('./lib/freshness');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'docs', 'audit', 'national-review-status.json');
const S = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const D = loadSiteData(ROOT);
const today = process.env.CHECK_TODAY || kstToday();
const STATUSES = ['confirmed', 'changed', 'partial', 'no-change-found', 'source-unavailable', 'conflict', 'not-reviewed'];
const LEVELS = ['a', 'b', 'c'];
const date = (v, what) => { assert.ok(isRealDate(v), `${what}: 날짜 형식 오류 ${v}`); assert.ok(v <= today, `${what}: 오늘(${today}) 이후 날짜 ${v}`); };

assert.deepEqual(S.statuses, STATUSES, '상태 값은 운영 지침의 7개 그대로');
assert.ok(Array.isArray(S.rounds) && S.rounds.length, '점검 회차 기록');
S.rounds.forEach((r, i) => {
  date(r.date, `rounds[${i}]`);
  assert.ok(r.report && fs.existsSync(path.join(ROOT, r.report)), `rounds[${i}]: 감사 보고서 파일이 없어요 ${r.report}`);
  if (i) assert.ok(S.rounds[i - 1].date >= r.date, '회차는 최신순');
});
const latestRound = S.rounds[0].date;

// 4주 순환
assert.ok(isRealDate(S.rotation.startWeekOf), '순환 시작일');
assert.equal(S.rotation.weeks.length, 4, '4주 순환');
const rotated = S.rotation.weeks.flat();
assert.deepEqual([...rotated].sort(), [...D.REGION_ORDER].sort(), '순환표에 16개 지역이 한 번씩');

// 지역
const ids = Object.keys(S.regions);
assert.deepEqual([...ids].sort(), [...D.REGION_ORDER].sort(), '현황의 지역이 사이트 지역과 같아요(빠짐·추가 없음)');
let programs = 0;
for (const id of ids) {
  const r = S.regions[id];
  const tag = `[${id}]`;
  assert.equal(r.short, D.REGIONS[id].short, `${tag} 지역 이름`);
  assert.equal(r.programs, D.REGIONS[id].programs.length, `${tag} 등록 사업 수가 데이터와 달라요`);
  programs += r.programs;
  assert.ok(Array.isArray(r.status) && r.status.length, `${tag} 상태`);
  r.status.forEach(s => assert.ok(STATUSES.includes(s), `${tag} 알 수 없는 상태 ${s}`));
  assert.equal(new Set(r.status).size, r.status.length, `${tag} 상태 중복`);
  if (r.status.includes('not-reviewed')) {
    assert.equal(r.status.length, 1, `${tag} 미점검은 다른 상태와 함께 쓰지 않아요`);
    assert.ok(!r.lastScanAt || r.lastScanAt < latestRound, `${tag} 미점검 지역에 이번 회차 탐색일을 적지 않아요`);
  } else {
    date(r.lastScanAt, `${tag} lastScanAt`);
  }
  if (r.lastDetailReviewAt != null) {
    date(r.lastDetailReviewAt, `${tag} lastDetailReviewAt`);
    assert.ok(!r.lastScanAt || r.lastDetailReviewAt <= r.lastScanAt, `${tag} 상세 원문 확인일은 전국 탐색일보다 늦을 수 없어요`);
  }
  assert.ok(isRealDate(r.nextCheckAt), `${tag} 다음 확인 예정일`);
  assert.ok(!r.lastScanAt || r.nextCheckAt > r.lastScanAt, `${tag} 다음 확인 예정일은 탐색일 뒤`);
  assert.ok(Array.isArray(r.institutions), `${tag} 확인한 기관 목록`);
  assert.ok(Array.isArray(r.sources), `${tag} 자료 목록`);
  r.sources.forEach((s, i) => {
    assert.ok(s.title && s.result, `${tag} sources[${i}] 제목·결과`);
    assert.ok(s.url === null || /^https?:\/\//.test(s.url), `${tag} sources[${i}] URL 형식(없으면 null)`);
    assert.ok(LEVELS.includes(s.level), `${tag} sources[${i}] 열람 수준은 a·b·c`);
    for (const k of ['publishedAt', 'effectiveAt']) if (s[k] != null) assert.ok(isRealDate(s[k]), `${tag} sources[${i}].${k}`);
  });
  if (r.status.some(s => s === 'confirmed' || s === 'changed')) {
    assert.ok(r.sources.some(s => s.level === 'c'), `${tag} 원문 확인·변경 확인 상태는 열람 수준 (c) 자료가 있어야 해요`);
    assert.ok(r.lastDetailReviewAt, `${tag} 원문 확인·변경 확인 상태는 상세 원문 확인일이 있어야 해요`);
  }
  assert.equal(typeof r.dataChanged, 'boolean', `${tag} dataChanged`);
  if (r.dataChanged) assert.ok(r.status.includes('changed') || r.status.includes('partial'), `${tag} 데이터를 고쳤다면 changed 또는 partial`);
  assert.ok(Array.isArray(r.unresolved), `${tag} 미해결 사항 목록`);
}
const total = D.REGION_ORDER.reduce((n, id) => n + D.REGIONS[id].programs.length, 0);
assert.equal(programs, total, '현황의 사업 수 합계가 사이트 데이터와 같아요');
const counts = STATUSES.map(s => `${s} ${ids.filter(id => S.regions[id].status.includes(s)).length}`).join(' · ');
console.log(`PASS national review status: ${ids.length} regions / ${total} programs · latest round ${latestRound} · ${counts}`);
