// 공용 — tools/sync-admin-shared.js가 admin/api/_lib/shared/로 복사해요.
// 이용 통계 저장 형식 한 곳(수집 API가 쓰고, 운영자 통계 API가 읽어요).
// 개인을 알아볼 수 있는 값(IP·기기 식별값·쿠키·검색어·체크 내용·전체 주소)은 받지도 저장하지도 않아요.
// 하루(KST)마다 해시 하나: tc:{ns}:st:YYYYMMDD
//   pv|화면|지역      화면 조회(지역 = 사이트에서 고른 지역, 접속 위치 아님)
//   it|종류|id        항목 조회(제도·비교표·상황·지원 유형·대응 단계)
//   ss|기기|유입      방문(탭 세션 시작) — 기기 종류 · 유입 경로 범주
//   uv|기기           오늘 처음 온 기기(기기에 남긴 ‘마지막 방문 날짜’로만 판단, 식별값 없음)
// 보존: 날짜별 집계는 영구 보존해요(만료 시간 없음 · 2026-12-16부터). 월별·연도별 요약(sm·sy)은 날짜별 집계에서
//       다시 만들 수 있는 사본일 뿐이고, 날짜별 집계를 지우거나 대신하지 않아요(admin/api/_lib/stats-store.js).
'use strict';

const CATALOG = require('./catalog.json');

const DEVICES = ['mobile', 'tablet', 'desktop'];
const REFERRERS = ['direct', 'search', 'kakao', 'sns', 'blog', 'community', 'edu', 'other'];
const ITEM_KINDS = ['benefit', 'compare', 'situ', 'type', 'step'];
const RETENTION = 'permanent';
const STATS_SCHEMA = 1;    // 날짜별 해시 필드 형식(pv·it·ss·uv). 바꾸면 이전 형식도 계속 읽을 수 있어야 해요
// 날짜별 해시에서 집계 값으로 인정하는 필드 모양(두 글자 종류 + 값 1~2개). 모르는 종류도 보존·백업·요약에는 그대로 따라가요
const RAW_FIELD = /^[a-z]{2}(\|[A-Za-z0-9_.-]{1,48}){1,2}$/;

const LABELS = {
  devices: { mobile: '모바일', tablet: '태블릿', desktop: 'PC' },
  referrers: { direct: '직접 방문·북마크', search: '검색', kakao: '카카오톡', sns: 'SNS', blog: '블로그', community: '카페·커뮤니티', edu: '교육청·학교 사이트', other: '기타 사이트' },
  kinds: { benefit: '회복·보호 제도', compare: '제도 비교표', situ: '상황별 도움', type: '지원 유형', step: '대응 절차 단계' }
};

const dayKey = date => date.replace(/-/g, '');

function validPage(p) { return Object.prototype.hasOwnProperty.call(CATALOG.pages, p); }
function validRegion(r) { return Object.prototype.hasOwnProperty.call(CATALOG.regions, r); }
function validItem(kind, id) { return ITEM_KINDS.includes(kind) && !!CATALOG[kind] && Object.prototype.hasOwnProperty.call(CATALOG[kind], id); }

// 해시 필드 하나 → { kind, ... } (모르는 필드는 null)
function parseField(field) {
  const [t, a, b] = String(field).split('|');
  if (t === 'pv' && validPage(a) && (validRegion(b) || b === '-')) return { t, page: a, region: b };
  if (t === 'it' && validItem(a, b)) return { t, kind: a, id: b };
  if (t === 'ss' && DEVICES.includes(a) && REFERRERS.includes(b)) return { t, device: a, ref: b };
  if (t === 'uv' && DEVICES.includes(a)) return { t, device: a };
  return null;
}

module.exports = { CATALOG, DEVICES, REFERRERS, ITEM_KINDS, RETENTION, STATS_SCHEMA, RAW_FIELD, LABELS, dayKey, validPage, validRegion, validItem, parseField };
