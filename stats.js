// 선생님 곁에 — 이용 통계(집계형, 개인 식별 없음)
// 화면·항목을 볼 때마다 ‘어느 화면을 봤다’는 건수 하나만 /api/collect로 보내요. 서버는 날짜별 건수만 더해요.
// 보내는 값: 화면 id · 사이트에서 고른 지역 id · 펼친 항목 id(제도·비교표·상황·지원 유형·대응 단계)
//           + 탭을 처음 열 때 한 번: 기기 종류(PC·모바일·태블릿) · 유입 경로 범주 · 이 기기의 오늘 첫 방문 여부
// 보내지 않는 값: 검색어, 체크 내용, 교육지원청 선택, 전체 주소·이전 페이지 주소, 쿠키, 기기 식별값
// 이 기기에 남기는 값: 오늘 날짜(오늘 첫 방문인지 알기 위해) · 이번 탭에서 방문을 이미 셌는지
// 브라우저의 추적 거부(Global Privacy Control·Do Not Track)를 켠 경우와 파일로 연 화면에서는 보내지 않아요.
(function () {
  'use strict';

  const ENDPOINT = '/api/collect';
  const STORE_DAY = 'teacher-care-stat-day-v1';
  const STORE_SESSION = 'teacher-care-stat-session-v1';

  const enabled = /^https?:$/.test(location.protocol)
    && typeof navigator.sendBeacon === 'function'
    && navigator.globalPrivacyControl !== true
    && navigator.doNotTrack !== '1' && window.doNotTrack !== '1';

  let started = false;
  let lastView = null;
  let lastItem = null;

  function send(obj) {
    try { navigator.sendBeacon(ENDPOINT, new Blob([JSON.stringify(obj)], { type: 'text/plain' })); } catch (e) { /* 통계는 잃어도 괜찮아요 */ }
  }

  function kstToday() { return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); }

  function device() {
    const ua = navigator.userAgent || '';
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const short = Math.min(screen.width || 0, screen.height || 0);
    if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'tablet';
    if (/Mobi|iPhone|iPod|Android/i.test(ua)) return 'mobile';
    if (coarse && short > 0 && short < 600) return 'mobile';
    if (coarse && short >= 600 && short <= 1100) return 'tablet';
    return 'desktop';
  }

  // 이전 페이지 주소는 보내지 않고, 사이트 이름으로 범주만 정해요
  function referrer() {
    if (/KAKAOTALK/i.test(navigator.userAgent || '')) return 'kakao';
    let h = '';
    try { h = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : ''; } catch (e) { h = ''; }
    if (!h || h === location.hostname) return 'direct';
    const is = re => re.test(h);
    if (is(/(^|\.)kakao\.com$|(^|\.)kakaocdn\.net$/)) return 'kakao';
    if (is(/(^|\.)(search\.naver\.com|search\.daum\.net|search\.zum\.com)$|(^|\.)google\.[a-z.]+$|(^|\.)bing\.com$|(^|\.)duckduckgo\.com$|(^|\.)yahoo\.com$|^(m\.)?naver\.com$|^(www\.|m\.)?daum\.net$/)) return 'search';
    if (is(/(^|\.)blog\.naver\.com$|(^|\.)tistory\.com$|(^|\.)brunch\.co\.kr$|(^|\.)velog\.io$|(^|\.)blog\.daum\.net$/)) return 'blog';
    if (is(/(^|\.)cafe\.naver\.com$|(^|\.)cafe\.daum\.net$|(^|\.)band\.us$|(^|\.)indischool\.com$|(^|\.)clien\.net$|(^|\.)dcinside\.com$/)) return 'community';
    if (is(/(^|\.)(facebook|instagram|threads|youtube|linkedin|x|twitter)\.(com|net)$|^t\.co$|^lm\.facebook\.com$/)) return 'sns';
    if (is(/\.(go|or|ac|hs|ms|es|sc|re)\.kr$/)) return 'edu';
    return 'other';
  }

  // 탭 하나 = 방문 한 번. 오늘 처음 온 기기인지는 이 기기에 남긴 날짜로만 판단해요
  function startSession() {
    if (started) return;
    started = true;
    try { if (sessionStorage.getItem(STORE_SESSION) === '1') return; sessionStorage.setItem(STORE_SESSION, '1'); } catch (e) { /* 저장이 막혀도 한 번 셈 */ }
    const today = kstToday();
    let first = 1;
    try { first = localStorage.getItem(STORE_DAY) === today ? 0 : 1; localStorage.setItem(STORE_DAY, today); } catch (e) { first = 1; }
    send({ t: 'ss', d: device(), f: referrer(), n: first });
  }

  function itemOf(S) {
    if (S.page === 'care' && S.benefit) return { k: 'benefit', id: S.benefit };
    if (S.page === 'care' && S.compare) return { k: 'compare', id: S.compare };
    if (S.page === 'guide' && typeof S.situ === 'string' && S.situ.startsWith('situ:')) return { k: 'situ', id: S.situ.slice(5) };
    if (S.page === 'support' && S.supportType && S.supportType !== 'all' && S.supportType !== 'related') return { k: 'type', id: S.supportType };
    if (S.page === 'proc' && Number.isInteger(S.step)) return { k: 'step', id: String(S.step + 1) };
    return null;
  }

  window.TCStats = {
    // app.js render()가 끝날 때마다: 화면(또는 지역)이 바뀌었을 때 한 번, 새 항목을 펼쳤을 때 한 번 세요
    view(S) {
      if (!enabled) return;
      startSession();
      const page = S.onboarding ? 'landing' : S.page;
      const region = S.onboarding ? '-' : (S.regionId || 'common');
      const v = page + '|' + region;
      if (v !== lastView) {
        lastView = v;
        lastItem = null;
        send({ t: 'pv', p: page, r: region });
      }
      if (S.onboarding) return;
      const it = itemOf(S);
      const ik = it ? it.k + '|' + it.id : null;
      if (ik && ik !== lastItem) send({ t: 'it', k: it.k, id: it.id });
      lastItem = ik;
    }
  };
})();
