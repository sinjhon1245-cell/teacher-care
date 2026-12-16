// 선생님 곁에 — 운영자 공지(첫 화면 팝업 · 하단 ‘공지사항’)
// 공지는 운영자 화면에서 쓰고 게시해요(코드 수정·재배포 없음). 이 파일은 /api/notices에서 ‘지금 공개할 공지’만 받아 보여 줘요.
// - 화면을 그리는 일(app.js)은 이 파일을 기다리지 않아요. 공지 API가 느리거나 실패하면 아무것도 띄우지 않을 뿐이에요.
// - 자동 팝업: 지역 선택 첫 화면에서는 띄우지 않고, 이번 접속에서 처음 본 화면이 홈일 때 한 번만, 공지 하나만 띄워요.
//   세부 화면 공유 주소(?page=…)로 들어온 접속, 메뉴 이동·다시 그리기·뒤로가기·지역 변경·새로고침에서는 다시 띄우지 않아요.
// - 닫기(×·Esc·‘7일간 보지 않기’)는 그 공지를 이 기기에서 7일 숨기고, ‘이 공지 다시 보지 않기’를 고르고 닫으면 계속 숨겨요.
//   숨김은 공지 id별로 이 기기(localStorage)에만 저장해요. 새 공지는 새 id라 다시 보여요. 하단 ‘공지사항’에서 읽는 것은 숨김을 바꾸지 않아요.
// - 운영자 화면의 미리보기도 이 파일의 같은 그리기 함수를 써요(admin/preview/에 같은 복사본, tools/sync-admin-shared.js).
// - 이용 통계(stats.js가 있을 때만): 공지 id와 동작(노출·재열람·닫기·7일간 보지 않기·다시 보지 않기) 건수만 알려요. 미리보기는 세지 않아요.
(function () {
  'use strict';

  const API = '/api/notices';
  const STORE_HIDE = 'teacher-care-notice-hidden-v1';   // { 공지id: { u: 숨김 끝(ms) } | { f: 1 } }
  const STORE_SESSION = 'teacher-care-notice-session-v1'; // 이번 탭 접속에서 자동 팝업을 이미 띄웠는지
  const HIDE_MS = 7 * 24 * 3600 * 1000;
  const HOME_WINDOW_MS = 12000;   // 홈에 들어온 뒤 이 시간 안에 공지를 받았을 때만 자동으로 띄워요(늦게 뜨며 읽기를 끊지 않게)
  const FETCH_TIMEOUT_MS = 6000;
  // 삽화는 사이트에 들어 있는 파일만(서버 notice-shared.js의 IMAGES와 같아야 해요)
  const NOTICE_IMAGES = { tea: { src: 'assets/notice/tea.svg', width: 96, height: 72 } };
  const LINK_HOSTS = ['go.kr', 'or.kr', 're.kr', 'ac.kr', 'hs.kr', 'ms.kr', 'es.kr', 'sc.kr', 'teacher-care.vercel.app', 'blog.naver.com', 'forms.gle', 'docs.google.com'];

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ── 본문: 안전한 제한 서식 ──
  // 빈 줄 = 문단, 줄바꿈 = 줄바꿈, **굵게**, ‘> ’로 시작하는 문단 = 차분한 강조 문단. 그 밖의 HTML·스크립트·링크·이미지는 글자 그대로 보여요
  function bodyHtml(text) {
    const paras = String(text || '').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
    return paras.map(p => {
      const quote = /^>/.test(p);
      const raw = quote ? p.split('\n').map(l => l.replace(/^>\s?/, '')).join('\n') : p;
      const html = esc(raw).replace(/\*\*(\S(?:[^*\n]*?\S)?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
      return quote ? `<p class="tcn-quote">${html}</p>` : `<p>${html}</p>`;
    }).join('');
  }

  // 링크 버튼 주소: 사이트 안 공유 주소(?…) 또는 허용한 https 주소만(서버와 같은 규칙으로 한 번 더 확인)
  function safeLink(link) {
    if (!link || typeof link !== 'object' || !link.label) return null;
    const url = String(link.url || '').trim();
    if (/^\?[A-Za-z0-9=&_\-.%]*$/.test(url)) return { label: String(link.label), url, internal: true };
    let u;
    try { u = new URL(url); } catch (e) { return null; }
    const host = u.hostname.toLowerCase();
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    if (!LINK_HOSTS.some(h => host === h || host.endsWith('.' + h))) return null;
    return { label: String(link.label), url: u.toString(), internal: false };
  }

  function fmtDate(iso) {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return '';
    const d = new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 10).split('-');
    return `${d[0]}.${d[1]}.${d[2]}`;
  }

  // ── 공지 창 내용(공개 화면·운영자 미리보기 공용) ──
  // mode: 'auto'(자동 팝업: 숨김 선택이 있어요) | 'manual'(하단 공지사항에서 연 창: 닫기만)
  function cardHtml(n, mode) {
    const letter = n.style === 'letter';
    const img = NOTICE_IMAGES[n.image];
    const link = safeLink(n.link);
    const date = !letter && fmtDate(n.date);
    const linkHtml = link ? `<p class="tcn-link-row"><a class="tcn-btn tcn-btn-secondary" href="${esc(link.url)}"${link.internal ? '' : ' target="_blank" rel="noopener noreferrer"'}>${esc(link.label)}${link.internal ? '' : '<span class="tcn-sr"> (새 창)</span> <span aria-hidden="true">↗</span>'}</a></p>` : '';
    const foot = mode === 'auto'
      ? `<div class="tcn-foot">
          <label class="tcn-never" for="tcn-never"><input type="checkbox" id="tcn-never" data-tcn="never"><span>이 공지 다시 보지 않기</span></label>
          <button type="button" class="tcn-btn tcn-btn-primary tcn-dismiss" id="tcn-dismiss" data-tcn="dismiss">7일간 보지 않기</button>
        </div>`
      : `<div class="tcn-foot tcn-foot-manual"><button type="button" class="tcn-btn tcn-btn-primary" data-tcn="close">닫기</button></div>`;
    return `<div class="tcn${letter ? ' tcn-letter' : ''}">
      <div class="tcn-head">
        <p class="tcn-kicker">${letter ? '제작자의 편지' : '공지사항'}</p>
        <button type="button" class="tcn-x" data-tcn="${mode === 'auto' ? 'dismiss' : 'close'}" aria-label="${mode === 'auto' ? '공지 닫기(7일간 보지 않기)' : '공지 닫기'}"><span aria-hidden="true">×</span></button>
      </div>
      <div class="tcn-scroll" tabindex="0" role="region" aria-labelledby="tcn-title">
        ${img ? `<img class="tcn-illust" src="${img.src}" alt="" width="${img.width}" height="${img.height}">` : ''}
        <h2 class="tcn-title" id="tcn-title" tabindex="-1">${esc(n.title)}</h2>
        ${date ? `<p class="tcn-date"><time datetime="${esc(n.date)}">${date}</time></p>` : ''}
        <div class="tcn-text">${bodyHtml(n.body)}</div>
        ${signHtml(n.author)}
        ${linkHtml}
      </div>
      ${foot}
    </div>`;
  }

  // 서명: 줄을 바꾼 만큼 나눠 보여요(최대 3줄). 글자는 그대로 이스케이프해요
  function signHtml(author) {
    const lines = String(author || '').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 3);
    return lines.length ? `<p class="tcn-sign">${lines.map(esc).join('<br>')}</p>` : '';
  }

  // ── 이 기기의 숨김 설정(저장이 막힌 브라우저에서는 이번 접속 동안만 기억해요) ──
  let memHide = {};
  let memSession = false;
  function readHide() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE_HIDE) || '{}');
      return v && typeof v === 'object' && !Array.isArray(v) ? { ...v, ...memHide } : { ...memHide };
    } catch (e) { return { ...memHide }; }
  }
  function isHidden(id, now = Date.now()) {
    const h = readHide()[id];
    return !!h && (h.f === 1 || (typeof h.u === 'number' && h.u > now));
  }
  function hide(id, forever) {
    const now = Date.now();
    const all = readHide();
    all[id] = forever ? { f: 1 } : { u: now + HIDE_MS };
    // 끝난 7일 숨김은 지우고, 너무 많이 쌓이지 않게 최근 50개만 남겨요
    const kept = Object.entries(all).filter(([, h]) => h && (h.f === 1 || h.u > now)).slice(-50);
    memHide = Object.fromEntries(kept);
    try { localStorage.setItem(STORE_HIDE, JSON.stringify(memHide)); } catch (e) { /* 이번 접속 동안만 */ }
  }
  function sessionShown() {
    if (memSession) return true;
    try { return sessionStorage.getItem(STORE_SESSION) === '1'; } catch (e) { return false; }
  }
  function markSession() {
    memSession = true;
    try { sessionStorage.setItem(STORE_SESSION, '1'); } catch (e) { /* 메모리로 */ }
  }

  // ── 받은 공지 확인(서버가 이미 걸렀지만, 모양이 다른 값은 화면에 넣지 않아요) ──
  function clean(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(n => n && /^n-[a-z0-9-]{4,40}$/.test(String(n.id)) && typeof n.title === 'string' && n.title && typeof n.body === 'string' && n.body)
      .slice(0, 20)
      .map(n => ({
        id: String(n.id), type: n.type === 'general' ? 'general' : 'popup', style: n.style === 'letter' ? 'letter' : 'plain',
        title: n.title.slice(0, 80), body: n.body.slice(0, 4000), author: typeof n.author === 'string' ? n.author.slice(0, 60) : '',
        image: typeof n.image === 'string' ? n.image : '', link: n.link || null, date: typeof n.date === 'string' ? n.date : '',
        popup: n.popup === true
      }));
  }

  const R = {
    data: null,        // 받은 공지(없으면 null)
    autoDone: false,   // 이번 페이지에서 자동 팝업을 이미 판단했는지
    homeAt: 0,         // 이번 접속에서 처음 홈을 그린 시각
    page: null, onboarding: true,
    timer: 0, mode: null, openId: null, trigger: null, preview: false
  };

  function busy() {
    return !!document.querySelector('dialog[open]') || document.body.classList.contains('region-sheet-open');
  }

  function tryAuto() {
    clearTimeout(R.timer);
    if (R.autoDone || !R.data || !R.homeAt) return;
    if (R.page !== 'home' || R.onboarding || Date.now() - R.homeAt > HOME_WINDOW_MS) { R.autoDone = true; return; }
    if (busy()) { R.timer = setTimeout(tryAuto, 800); return; }
    R.autoDone = true;
    const pick = R.data.find(n => n.popup && !isHidden(n.id));
    if (!pick) return;
    markSession();
    open(pick, 'auto');
  }

  function dialogEl() {
    let d = document.getElementById('notice-dialog');
    if (d) return d;
    d = document.createElement('dialog');
    d.id = 'notice-dialog';
    d.className = 'tcn-dialog';
    d.setAttribute('aria-labelledby', 'tcn-title');
    d.addEventListener('click', e => {
      const btn = e.target.closest('[data-tcn]');
      if (!btn) return;
      const act = btn.getAttribute('data-tcn');
      if (act === 'dismiss' || act === 'close') close(act);
    });
    d.addEventListener('change', e => {
      if (e.target.id !== 'tcn-never') return;
      const b = document.getElementById('tcn-dismiss');
      if (b) b.textContent = e.target.checked ? '다시 보지 않기' : '7일간 보지 않기';
    });
    // Esc: 브라우저 기본 닫기 대신 우리 닫기(7일 숨김 포함)로
    d.addEventListener('cancel', e => { e.preventDefault(); if (!R.preview) close('esc'); });
    d.addEventListener('close', afterClose);
    document.body.appendChild(d);
    return d;
  }

  function stat(id, act) {
    try { if (!R.preview && window.TCStats && typeof window.TCStats.notice === 'function') window.TCStats.notice(id, act); } catch (e) { /* 무시 */ }
  }

  function open(n, mode, trigger) {
    stat(n.id, mode === 'auto' ? 'show' : 'reopen');
    const d = dialogEl();
    R.mode = mode;
    R.openId = n.id;
    R.trigger = trigger || document.activeElement;
    d.innerHTML = cardHtml(n, mode);
    d.classList.toggle('is-letter', n.style === 'letter');
    if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    const scroller = d.querySelector('.tcn-scroll');
    if (scroller) scroller.scrollTop = 0;
    const title = document.getElementById('tcn-title');
    if (title) title.focus({ preventScroll: true });
  }

  // 닫기: 자동 팝업이면 이 공지를 숨겨요(체크하면 계속, 아니면 7일). 하단에서 연 창은 숨김을 바꾸지 않아요
  function close(reason) {
    const d = document.getElementById('notice-dialog');
    if (!d || !d.open) return;
    if (R.preview) return;
    if (R.mode === 'auto' && R.openId) {
      const never = document.getElementById('tcn-never');
      hide(R.openId, !!(never && never.checked));
      stat(R.openId, never && never.checked ? 'never' : 'hide7');
    } else if (R.openId) stat(R.openId, 'close');
    if (typeof d.close === 'function') d.close(); else { d.removeAttribute('open'); afterClose(); }
  }

  // 닫은 뒤 초점은 창을 열기 전 자리(하단 공지 버튼 등)로, 그 자리가 사라졌으면 본문으로
  function afterClose() {
    const trigger = R.trigger;
    R.mode = null; R.openId = null; R.trigger = null;
    setTimeout(() => {
      if (trigger && trigger.isConnected && trigger.offsetParent !== null && trigger !== document.body) { trigger.focus({ preventScroll: true }); return; }
      const main = document.getElementById('main');
      if (main) { main.setAttribute('tabindex', '-1'); main.focus({ preventScroll: true }); }
    }, 0);
  }

  // ── 하단 ‘공지사항’(지금 공개 중인 공지 목록. 공지가 없으면 아무것도 그리지 않아요) ──
  function footerHtml() {
    const list = (R.data || []).slice(0, 6);
    if (!list.length) return '';
    return `<div class="footer-notice">
      <p class="footer-side-title">공지사항</p>
      <ul class="tcn-flist">${list.map(n => `<li><button type="button" class="tcn-flink" data-id="${esc(n.id)}" aria-haspopup="dialog" onclick="TCNotice.openManual(this.dataset.id, this)">${n.style === 'letter' ? '<span class="tcn-ftag">제작자의 편지</span>' : ''}<span class="tcn-ftitle">${esc(n.title)}</span></button></li>`).join('')}</ul>
    </div>`;
  }
  function refreshFooter() {
    const slot = document.getElementById('notice-footer');
    if (slot) slot.innerHTML = footerHtml();
  }

  window.TCNotice = {
    // 공용 그리기(운영자 미리보기도 사용)
    bodyHtml, cardHtml, safeLink, signHtml,

    // app.js init()에서 한 번: 공지를 받기 시작해요(화면 그리기를 막지 않아요). deepLink: 세부 화면 공유 주소로 들어온 접속
    start(opts) {
      if (opts && opts.deepLink) R.autoDone = true;
      if (sessionShown()) R.autoDone = true;
      if (!/^https?:$/.test(location.protocol) || typeof fetch !== 'function') return;
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = setTimeout(() => ctrl && ctrl.abort(), FETCH_TIMEOUT_MS);
      // credentials 'same-origin'(기본값): 공개 사이트는 쿠키를 쓰지 않아 보내는 것이 없어요.
      // Vercel 로그인이 필요한 Preview 배포에서는 그 보호 쿠키가 붙어야 공지를 받아요(서버는 쿠키를 읽지 않아요)
      fetch(API, { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: ctrl ? ctrl.signal : undefined })
        .then(r => (r.ok ? r.json() : null))
        .then(j => {
          R.data = clean(j && j.notices);
          refreshFooter();
          tryAuto();
        })
        .catch(() => { R.data = null; })
        .finally(() => clearTimeout(timer));
    },

    // app.js render()가 끝날 때마다: 지금 화면을 알려 줘요. 자동 팝업은 처음 본 홈 화면에서만 판단해요
    afterRender(S) {
      R.page = S.page;
      R.onboarding = !!S.onboarding;
      if (R.autoDone || R.onboarding) return;
      if (!R.homeAt) {
        if (S.page !== 'home') { R.autoDone = true; return; } // 이번 접속의 첫 화면이 홈이 아니면 띄우지 않아요
        R.homeAt = Date.now();
      }
      clearTimeout(R.timer);
      R.timer = setTimeout(tryAuto, 450);
    },

    footerHtml,

    openManual(id, trigger) {
      const n = (R.data || []).find(x => x.id === id);
      if (n) open(n, 'manual', trigger);
    },

    close,

    // 운영자 미리보기: 같은 창 내용을 저장·숨김 없이 그려요.
    // 모달로 열지 않아(초점 이동 없음) 운영자가 글을 쓰는 동안 입력 칸의 초점을 빼앗지 않아요. 위치·배경은 admin/preview.css가 맞춰요
    preview(n, mode) {
      R.preview = true;
      const d = dialogEl();
      const item = clean([{ ...n, id: n.id || 'n-preview' }])[0];
      if (!item) { d.innerHTML = ''; d.removeAttribute('open'); return false; }
      const scroller = d.querySelector('.tcn-scroll');
      const keep = scroller ? scroller.scrollTop : 0;
      const never = document.getElementById('tcn-never');
      const wasNever = !!(never && never.checked);
      d.innerHTML = cardHtml(item, mode === 'manual' ? 'manual' : 'auto');
      d.classList.toggle('is-letter', item.style === 'letter');
      d.classList.add('tcn-preview');
      if (!d.open) d.setAttribute('open', '');
      const next = d.querySelector('.tcn-scroll');
      if (next) next.scrollTop = keep;
      const box = document.getElementById('tcn-never');
      if (box && wasNever) { box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); }
      return true;
    }
  };
})();
