// 공용 — tools/sync-admin-shared.js가 admin/api/_lib/shared/로 복사해요.
// 저장 공간 구분: Vercel Production만 'prod', Preview·로컬은 'dev'.
// 검토용 미리보기에서 만든 시험 공지·통계가 운영 데이터와 섞이지 않아요(같은 저장소를 써도 키가 달라요).
'use strict';

function namespace() {
  return process.env.VERCEL_ENV === 'production' ? 'prod' : 'dev';
}

function key(...parts) {
  return ['tc', namespace(), ...parts].join(':');
}

// 한국 시간(KST, UTC+9 — 서머타임 없음) 날짜
function kstDate(ms = Date.now()) {
  return new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

module.exports = { namespace, key, kstDate };
