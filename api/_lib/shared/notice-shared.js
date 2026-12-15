// 공용 — tools/sync-admin-shared.js가 admin/api/_lib/shared/로 복사해요.
// 공지의 공개 규칙 한 곳: 어떤 공지를 언제 공개하고, 공개 응답에 어떤 칸만 담는지.
// 운영자 화면(쓰기)은 게시 상태 공지만 공개 묶음(snapshot)에 넣고, 공개 API(읽기)는 요청 시각으로 게시 기간을 판정해요(예약용 스케줄러 없음).
'use strict';

const LIMITS = { title: 60, body: 3000, author: 40, linkLabel: 24, url: 500 };
const TYPES = ['popup', 'general'];        // 첫 화면 팝업 · 일반 공지(하단 공지사항에서만)
const STYLES = ['letter', 'plain'];        // 편지형 · 일반형
// 삽화는 사이트에 들어 있는 파일만 고를 수 있어요(임의 주소 금지). notice.js의 NOTICE_IMAGES와 같아야 해요(tools/check-admin.js가 확인)
const IMAGES = ['', 'tea'];

// 링크 버튼: 사이트 안의 공유 주소(?region=…&page=…) 또는 공공기관·학교·공공단체 등 허용한 https 주소만
// (정부·교육청 go.kr, 공공단체 or.kr, 연구기관 re.kr, 대학 ac.kr, 학교 hs·ms·es·sc.kr + 이 사이트·제작자 블로그·설문)
const LINK_HOSTS = ['go.kr', 'or.kr', 're.kr', 'ac.kr', 'hs.kr', 'ms.kr', 'es.kr', 'sc.kr', 'teacher-care.vercel.app', 'blog.naver.com', 'forms.gle', 'docs.google.com'];

function allowedLink(raw) {
  const url = String(raw || '').trim();
  if (!url || url.length > LIMITS.url) return null;
  // 사이트 안 이동: ?로 시작하는 공유 주소만(경로·스크립트·다른 사이트로 가는 상대 주소는 받지 않아요)
  if (/^\?[A-Za-z0-9=&_\-.%]*$/.test(url)) return url;
  let u;
  try { u = new URL(url); } catch (e) { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (/^[\d.]+$/.test(host) || host.includes(':')) return null;
  const okHost = LINK_HOSTS.some(h => host === h || host.endsWith('.' + h));
  return okHost ? u.toString() : null;
}

function ms(iso) {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : null;
}

// 공개 묶음에 넣는 칸(초안 상태·이력·작성/수정 기록·내부 메모는 넣지 않아요)
function toPublicRecord(n) {
  const link = n.link && allowedLink(n.link.url) && n.link.label ? { label: String(n.link.label).slice(0, LIMITS.linkLabel), url: allowedLink(n.link.url) } : null;
  return {
    id: n.id,
    type: TYPES.includes(n.type) ? n.type : 'popup',
    style: STYLES.includes(n.style) ? n.style : 'plain',
    title: String(n.title || '').slice(0, LIMITS.title),
    body: String(n.body || '').slice(0, LIMITS.body),
    author: String(n.author || '').slice(0, LIMITS.author),
    image: IMAGES.includes(n.image) ? n.image : '',
    link,
    startAt: n.startAt || null,
    endAt: n.endAt || null,
    keepInList: !!n.keepInList,
    priority: Number.isInteger(n.priority) ? n.priority : 0
  };
}

// 공개 API 응답: 지금 시각에 공개할 공지만. popup=true는 ‘자동으로 띄울 수 있음’(첫 화면 팝업 유형 + 게시 기간 안)
// - 게시 시작 전(예약): 빼요
// - 게시 기간 안: 목록 + (팝업 유형이면) 자동 표시 후보
// - 게시 기간 끝: ‘목록에 계속 두기’면 목록에만, 아니면 빼요
function publicView(snapshot, now = Date.now()) {
  if (!Array.isArray(snapshot)) return [];
  const out = [];
  for (const raw of snapshot) {
    if (!raw || typeof raw !== 'object' || !/^n-[a-z0-9-]{4,40}$/.test(String(raw.id))) continue;
    const n = toPublicRecord(raw);
    const start = ms(n.startAt);
    const end = ms(n.endAt);
    if (start === null || start > now) continue;
    const live = end === null || now < end;
    if (!live && !n.keepInList) continue;
    if (!n.title || !n.body) continue;
    out.push({
      id: n.id, type: n.type, style: n.style, title: n.title, body: n.body, author: n.author,
      image: n.image, link: n.link, date: n.startAt, priority: n.priority,
      popup: n.type === 'popup' && live
    });
  }
  return out.sort((a, b) => (b.priority - a.priority) || String(b.date).localeCompare(String(a.date)));
}

module.exports = { LIMITS, TYPES, STYLES, IMAGES, LINK_HOSTS, allowedLink, toPublicRecord, publicView, ms };
