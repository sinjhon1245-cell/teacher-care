// 공용 — tools/sync-admin-shared.js가 admin/api/_lib/shared/로 복사해요.
// 이용 통계 저장 형식 한 곳(수집 API가 쓰고, 운영자 통계 API가 읽어요).
// 개인을 알아볼 수 있는 값(IP·기기 식별값·쿠키·검색어·체크 내용·전체 주소)은 받지도 저장하지도 않아요.
// 하루(KST)마다 해시 하나: tc:{ns}:st:YYYYMMDD
//   pv|화면|지역      화면 조회(지역 = 사이트에서 고른 지역, 접속 위치 아님)
//   it|종류|id        항목 조회(제도·비교표·상황·지원 유형·대응 단계)
//   ss|기기|유입      방문(탭 세션 시작) — 기기 종류 · 유입 경로 범주
//   uv|기기           오늘 처음 온 기기(기기에 남긴 ‘마지막 방문 날짜’로만 판단, 식별값 없음)
// 형식 2(2026-12 추가 · 운영자가 켠 뒤에만 쌓여요: STATS_EVENTS_V2 — collect.js). 모두 한 가지 기준의 건수뿐이고,
// 지역과 항목·조건을 겹친 칸은 만들지 않아요(작은 수가 겹쳐 드러나지 않게)
//   hr|시             방문(세션)이 시작된 한국 시간 시(00~23) — 서버 시각으로 세요(기기는 시각을 보내지 않아요)
//   sr|검색창|결과    검색 사용: 상황별 도움·회복 제도·지원 찾기 검색창 × 결과 없음·1~5건·6건 이상(검색어는 받지 않아요)
//   fl|g번호|o번호    상황별 도움 조건 필터를 켠 횟수(FILTER_DEFS 순서 번호 · 지역 없음)
//   ol|종류           외부 기관 연결: 신청·상담·안내 링크, 전화 버튼(번호·주소는 받지 않아요)
//   oa|지역           외부 기관 연결이 일어난 화면의 선택 지역(종류와 겹치지 않은 따로 센 값)
//   ux|동작|화면      인쇄하기 · 링크 복사
//   nt|공지id|동작    공지 노출·재열람·닫기·7일간 보지 않기·다시 보지 않기
// 보존: 날짜별 집계는 영구 보존해요(만료 시간 없음 · 2026-12-16부터). 월별·연도별 요약(sm·sy)은 날짜별 집계에서
//       다시 만들 수 있는 사본일 뿐이고, 날짜별 집계를 지우거나 대신하지 않아요(admin/api/_lib/stats-store.js).
'use strict';

const CATALOG = require('./catalog.json');

const DEVICES = ['mobile', 'tablet', 'desktop'];
const REFERRERS = ['direct', 'search', 'kakao', 'sns', 'blog', 'community', 'edu', 'other'];
const ITEM_KINDS = ['benefit', 'compare', 'situ', 'type', 'step'];
const RETENTION = 'permanent';
const STATS_SCHEMA = 2;    // 날짜별 해시 필드 형식(1: pv·it·ss·uv · 2: + hr·sr·fl·ol·oa·ux·nt). 이전 형식도 계속 읽어요
const SEARCH_BOXES = ['guide', 'care', 'support'];
const SEARCH_BUCKETS = ['none', 'few', 'many'];     // 0건 · 1~5건 · 6건 이상
const OUTBOUND = ['apply', 'kakao', 'guide', 'office', 'officeGuide', 'phone', 'call112', 'source', 'feedback'];
const UX_ACTS = ['print', 'share'];
const NOTICE_ACTS = ['show', 'reopen', 'close', 'hide7', 'never'];
const NOTICE_ID = /^n-[a-z0-9-]{4,40}$/;
const HOUR = /^([01]\d|2[0-3])$/;
const EVENT_KINDS = ['hr', 'sr', 'fl', 'ol', 'oa', 'ux', 'nt'];
// 날짜별 해시에서 집계 값으로 인정하는 필드 모양(두 글자 종류 + 값 1~2개). 모르는 종류도 보존·백업·요약에는 그대로 따라가요
const RAW_FIELD = /^[a-z]{2}(\|[A-Za-z0-9_.-]{1,48}){1,2}$/;

const LABELS = {
  devices: { mobile: '모바일', tablet: '태블릿', desktop: 'PC' },
  referrers: { direct: '직접 방문·북마크', search: '검색', kakao: '카카오톡', sns: 'SNS', blog: '블로그', community: '카페·커뮤니티', edu: '교육청·학교 사이트', other: '기타 사이트' },
  kinds: { benefit: '회복·보호 제도', compare: '제도 비교표', situ: '상황별 도움', type: '지원 유형', step: '대응 절차 단계' },
  searchBoxes: { guide: '상황별 도움 검색', care: '회복·보호 제도 검색', support: '지원 찾기 검색' },
  searchBuckets: { none: '결과 없음', few: '1~5건', many: '6건 이상' },
  outbound: { apply: '온라인 신청', kakao: '카카오톡 상담', guide: '공식 안내', office: '교육지원청 홈페이지', officeGuide: '교육활동보호 안내', phone: '전화 걸기', call112: '112 신고 전화', source: '근거 자료(공식 출처)', feedback: '의견 양식' },
  ux: { print: '인쇄하기', share: '링크 복사' },
  noticeActs: { show: '자동으로 보임(노출)', reopen: '공지사항에서 다시 열어 봄', close: '닫기(다시 열어 본 창)', hide7: '닫기 · 7일간 보지 않기', never: '다시 보지 않기' }
};

const dayKey = date => date.replace(/-/g, '');

function validPage(p) { return Object.prototype.hasOwnProperty.call(CATALOG.pages, p); }
function validRegion(r) { return Object.prototype.hasOwnProperty.call(CATALOG.regions, r); }
function validItem(kind, id) { return ITEM_KINDS.includes(kind) && !!CATALOG[kind] && Object.prototype.hasOwnProperty.call(CATALOG[kind], id); }
function validFilter(g, o) {
  const grp = CATALOG.filters && Object.prototype.hasOwnProperty.call(CATALOG.filters, g) ? CATALOG.filters[g] : null;
  return !!grp && Object.prototype.hasOwnProperty.call(grp.opts, o);
}

// 해시 필드 하나 → { kind, ... } (모르는 필드는 null)
function parseField(field) {
  const [t, a, b] = String(field).split('|');
  if (t === 'pv' && validPage(a) && (validRegion(b) || b === '-')) return { t, page: a, region: b };
  if (t === 'it' && validItem(a, b)) return { t, kind: a, id: b };
  if (t === 'ss' && DEVICES.includes(a) && REFERRERS.includes(b)) return { t, device: a, ref: b };
  if (t === 'uv' && DEVICES.includes(a)) return { t, device: a };
  if (b === undefined) {
    if (t === 'hr' && HOUR.test(a)) return { t, hour: a };
    if (t === 'ol' && OUTBOUND.includes(a)) return { t, type: a };
    if (t === 'oa' && validRegion(a)) return { t, region: a };
    return null;
  }
  if (t === 'sr' && SEARCH_BOXES.includes(a) && SEARCH_BUCKETS.includes(b)) return { t, box: a, bucket: b };
  if (t === 'fl' && validFilter(a, b)) return { t, group: a, opt: b };
  if (t === 'ux' && UX_ACTS.includes(a) && validPage(b) && b !== 'landing') return { t, act: a, page: b };
  if (t === 'nt' && NOTICE_ID.test(a) && NOTICE_ACTS.includes(b)) return { t, id: a, act: b };
  return null;
}

module.exports = {
  CATALOG, DEVICES, REFERRERS, ITEM_KINDS, RETENTION, STATS_SCHEMA, RAW_FIELD, LABELS,
  SEARCH_BOXES, SEARCH_BUCKETS, OUTBOUND, UX_ACTS, NOTICE_ACTS, NOTICE_ID, HOUR, EVENT_KINDS,
  dayKey, validPage, validRegion, validItem, validFilter, parseField
};
