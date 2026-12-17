// 선생님 곁에 — 운영센터(대시보드 · 상세 이용 분석 · 운영 리포트 · 공지 관리 · 정보 관리 · 데이터 관리 · 운영 설정)
// - 모든 데이터는 같은 주소의 /api/*(서버 인증·요청 위조 검사)에서 받아요. 이 파일에는 비밀값이 없어요.
// - 시간은 모두 한국 시간(KST, UTC+9) 기준으로 보여 주고 입력받아요(이 컴퓨터의 시간대와 상관없어요).
// - 수치는 서버가 집계한 값만 보여 줘요. 수집 전 날짜는 0이 아니라 ‘데이터 없음’이에요.
// - 정보 관리·서비스 변경 이력은 저장소의 기존 점검 기록에서 만든 ops-info.json(정적 파일, tools/build-ops-info.js)을 읽기만 해요.
(function () {
  'use strict';

  // ───────────────────────── 기본 도구 ─────────────────────────
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtN = v => (v == null ? '–' : Number(v).toLocaleString('ko-KR'));
  const KST_MS = 9 * 3600 * 1000;
  const DAY_MS = 86400000;
  const WD = ['일', '월', '화', '수', '목', '금', '토'];

  function kstToday() { return new Date(Date.now() + KST_MS).toISOString().slice(0, 10); }
  function shiftDate(date, n) { return new Date(Date.parse(date + 'T00:00:00Z') + n * DAY_MS).toISOString().slice(0, 10); }
  function dayLabel(date) {
    const t = Date.parse(date + 'T00:00:00Z');
    const d = new Date(t);
    const y = d.getUTCFullYear() !== Number(kstToday().slice(0, 4)) ? `${d.getUTCFullYear()}년 ` : '';
    return `${y}${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WD[d.getUTCDay()]})`;
  }
  function monthLabel(ym) { const [y, m] = ym.split('-'); return `${y}년 ${Number(m)}월`; }
  const pad2 = n => String(n).padStart(2, '0');
  function lastDayOf(ym) { const [y, m] = ym.split('-').map(Number); return `${ym}-${pad2(new Date(Date.UTC(y, m, 0)).getUTCDate())}`; }
  function prevMonth(ym) { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${pad2(m - 1)}`; }
  function daysOf(from, to) { return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / DAY_MS) + 1; }
  function weekStart(date) { return shiftDate(date, -((new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7)); } // 월요일 시작
  // 1년 전 같은 날(2월 29일은 28일로) — 서버(admin/api/stats.js)와 같은 규칙
  function yearAgo(date) { const [y, m, d] = date.split('-').map(Number); return `${y - 1}-${pad2(m)}-${pad2(m === 2 && d === 29 ? 28 : d)}`; }
  // 같은 종류의 앞 기간. 진행 중인 기간은 같은 날까지만 비교해요(이번 달 1~16일 ↔ 지난달 1~16일). 끝난 달·해는 앞 달·해 전체와 비교해요
  function equivPrev(type, from, to) {
    if (type === 'week') return { from: shiftDate(from, -7), to: shiftDate(to, -7) };
    if (type === 'month') {
      const pm = prevMonth(from.slice(0, 7));
      const full = to === lastDayOf(to.slice(0, 7));
      const last = lastDayOf(pm);
      return { from: `${pm}-01`, to: full ? last : `${pm}-${pad2(Math.min(Number(to.slice(8)), Number(last.slice(8))))}` };
    }
    if (type === 'year') { const y = Number(from.slice(0, 4)) - 1; return { from: `${y}-01-01`, to: to.slice(5) === '12-31' ? `${y}-12-31` : yearAgo(to) }; }
    const n = daysOf(from, to);
    return { from: shiftDate(from, -n), to: shiftDate(from, -1) };
  }
  function monthShort(ym) { const [y, m] = ym.split('-'); return `${y.slice(2)}.${m}`; }
  const dotDate = d => (d ? d.replace(/-/g, '.') : '');
  function shortDay(date) { const [, m, d] = date.split('-'); return `${Number(m)}.${Number(d)}`; }
  function fmtKst(iso, opts) {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return '';
    const s = new Date(t + KST_MS).toISOString();
    const date = `${s.slice(0, 4)}.${s.slice(5, 7)}.${s.slice(8, 10)}`;
    return opts && opts.dateOnly ? date : `${date} ${s.slice(11, 16)}`;
  }
  // datetime-local 값(한국 시간으로 적은 것) ↔ ISO(UTC)
  function isoToInput(iso) {
    const t = Date.parse(iso || '');
    return Number.isFinite(t) ? new Date(t + KST_MS).toISOString().slice(0, 16) : '';
  }
  function inputToIso(v) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(String(v || ''));
    if (!m) return null;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - KST_MS).toISOString();
  }

  // ───────────────────────── 서버 요청 ─────────────────────────
  class ApiError extends Error {
    constructor(message, status, body) { super(message); this.status = status; this.body = body; }
  }
  async function api(path, opts) {
    const o = opts || {};
    const init = { method: o.body !== undefined ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } };
    if (o.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.headers['X-TC-Admin'] = '1'; // 운영자 화면에서 보낸 요청 표시(다른 사이트의 위조 요청은 이 머리글을 붙일 수 없어요)
      init.body = JSON.stringify(o.body);
    }
    let res;
    try { res = await fetch(path, init); } catch (e) { throw new ApiError('서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.', 0, null); }
    let j = null;
    try { j = await res.json(); } catch (e) { j = null; }
    if (res.status === 401 && !o.allow401) {
      S.auth = null;
      showLogin('로그인이 끝났어요. 다시 로그인해 주세요.');
      throw new ApiError('로그인이 필요해요.', 401, j);
    }
    if (res.status === 503 && j && j.error === 'protection_unconfirmed' && !o.allow401) {
      S.auth = null;
      showLocked(j.message);
      throw new ApiError(j.message, 503, j);
    }
    if (!res.ok) {
      const msg = (j && (j.message || (Array.isArray(j.errors) && j.errors.join(' ')))) || `요청을 처리하지 못했어요(${res.status}).`;
      throw new ApiError(msg, res.status, j);
    }
    return j;
  }

  // ───────────────────────── 알림·확인 창 ─────────────────────────
  let toastTimer = 0;
  function toast(msg, isError) {
    const t = $('#toast');
    clearTimeout(toastTimer);
    t.textContent = '';
    t.classList.toggle('is-error', !!isError);
    t.setAttribute('role', isError ? 'alert' : 'status');
    // 같은 문구도 다시 읽히도록 한 박자 뒤에 넣어요
    setTimeout(() => { t.textContent = msg; }, 30);
    toastTimer = setTimeout(() => { t.textContent = ''; }, isError ? 8000 : 4500);
  }
  function confirmBox(title, messageHtml, okLabel, danger) {
    const d = $('#confirm');
    $('#confirm-title').textContent = title;
    $('#confirm-msg').innerHTML = messageHtml;
    const ok = $('#confirm-ok');
    ok.textContent = okLabel || '확인';
    ok.className = 'btn ' + (danger ? 'btn-danger-solid' : 'btn-primary');
    const back = document.activeElement;
    return new Promise(resolve => {
      const done = () => {
        d.removeEventListener('close', done);
        resolve(d.returnValue === 'ok');
        if (back && back.isConnected) back.focus({ preventScroll: true });
      };
      d.returnValue = 'cancel';
      d.addEventListener('close', done);
      d.showModal();
      $('#confirm-cancel').focus();
    });
  }

  // ───────────────────────── 상태 ─────────────────────────
  const S = {
    auth: null,            // GET /api/auth 결과
    route: '',
    stats: null,           // 마지막 통계 응답
    statsAt: null,
    notices: null,         // 마지막 공지 목록
    an: { period: '30', year: null, month: null, from: null, to: null, compare: '', cfrom: null, cto: null, metric: 'visitors' },
    rp: { type: 'month', month: null, week: null, year: null, from: null, to: null },
    ops: null,             // ops-info.json(정보 관리·서비스 변경 이력)
    since: null,           // 수집 시작일(마지막으로 받은 값)
    dashMetric: 'visitors',
    listTab: 'active',
    ed: null,              // 편집 중 공지 상태
    pv: { device: window.matchMedia && window.matchMedia('(max-width: 860px)').matches ? 'mobile' : 'pc', mode: 'auto' }
  };

  const STATE_LABEL = {
    draft: '임시 저장', scheduled: '예약', live: '게시 중', 'expired-listed': '기간 끝남 · 목록에만', expired: '기간 끝남 · 비공개',
    paused: '게시 중지', ended: '종료', archived: '보관함'
  };
  const TYPE_LABEL = { popup: '첫 화면 팝업', general: '공지사항 목록만' };
  const LOG_LABEL = { create: '새로 씀', update: '수정', publish: '게시', pause: '게시 중지', end: '종료', archive: '보관함으로 옮김', restore: '보관함에서 되돌림', duplicate: '복제해 만듦', purge: '영구 삭제', 'restore-backup': '백업에서 되살림(보관함)' };
  const badge = st => `<span class="badge st-${esc(st)}">${esc(STATE_LABEL[st] || st)}</span>`;
  const metricLabel = { visitors: '방문자', visits: '방문', pageviews: '화면 조회' };
  const metricUnit = { visitors: '명', visits: '회', pageviews: '회' };

  // ───────────────────────── 뼈대·메뉴 ─────────────────────────
  const ICONS = {
    dashboard: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    analytics: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    notices: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H8l-4 4z"/><path d="M8 9h8M8 12h5"/></svg>',
    settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
  };
  ICONS.reports = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/></svg>';
  ICONS.info = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M8.5 11l2 2 3.5-4"/></svg>';
  ICONS.data = '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>';
  const NAV = [['dashboard', '대시보드'], ['analytics', '상세 이용 분석'], ['reports', '운영 리포트'], ['notices', '공지 관리'], ['info', '정보 관리'], ['data', '데이터 관리'], ['settings', '운영 설정']];

  function shell() {
    const ns = S.auth && S.auth.namespace;
    $('#app').innerHTML = `<div class="shell">
      <aside class="nav" aria-label="운영자 메뉴">
        <div class="brand"><img src="assets/brand/logo-symbol.png" alt="" width="32" height="32"><div><span class="brand-name">선생님 곁에</span><span class="brand-sub">운영센터</span></div></div>
        <nav class="nav-links">${NAV.map(([k, l]) => `<a href="#/${k}" data-nav="${k}">${ICONS[k]}<span>${l}</span></a>`).join('')}</nav>
        <div class="nav-foot">
          <span class="env-chip ${ns === 'prod' ? 'env-prod' : 'env-dev'}" title="${ns === 'prod' ? '운영 데이터' : '검토용 데이터(운영과 분리)'}">${ns === 'prod' ? '운영' : '검토용 저장 공간'}</span>
          ${S.auth && S.auth.mode === 'vercel'
            ? '<span class="nav-user">Vercel 계정으로 접속 중</span>'
            : `<span class="nav-user">${S.auth && S.auth.expiresAt ? '로그인 유지 ~ ' + esc(fmtKst(S.auth.expiresAt).slice(5)) : ''}</span>
          <button type="button" class="btn btn-secondary btn-sm" data-act="logout">로그아웃</button>`}
        </div>
      </aside>
      <main class="main" id="main" tabindex="-1"></main>
    </div>`;
  }

  function setNav(key) {
    $$('[data-nav]').forEach(a => { if (a.dataset.nav === key) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }

  // ───────────────────────── 로그인 ─────────────────────────
  function showLogin(message) {
    closeEditorGuards();
    const a = S.auth || {};
    const problem = a.configured === false
      ? '운영자 인증 설정이 올바르지 않아요(ADMIN_PASSWORD_HASH·ADMIN_SESSION_SECRET 값을 확인하거나, 비밀번호 없이 쓰려면 두 변수를 지우세요). 설정 안내(docs/admin-operations.md)를 확인해 주세요.'
      : a.store && a.store !== 'ok' ? '저장소가 연결되지 않았거나 응답하지 않아요. 로그인할 수 없어요.' : '';
    $('#app').innerHTML = `<div class="login"><div class="login-card">
      <div class="brand"><img src="assets/brand/logo-symbol.png" alt="" width="32" height="32"><div><span class="brand-name">선생님 곁에</span><span class="brand-sub">운영자 화면</span></div></div>
      <h1>운영자 로그인</h1>
      ${problem ? `<div class="box box-caution">${esc(problem)}</div>` : ''}
      ${message ? `<div class="box box-info" role="status">${esc(message)}</div>` : ''}
      <form id="login-form" novalidate>
        <div class="field"><label for="pw">운영자 비밀번호</label>
          <input class="input" id="pw" name="password" type="password" autocomplete="current-password" required maxlength="200"></div>
        <p class="errors" id="login-err" hidden></p>
        <button type="submit" class="btn btn-primary" id="login-btn">로그인</button>
      </form>
      <p class="help">운영자 전용 화면이에요. 로그인은 90일 동안 유지되고, 비밀번호를 여러 번 틀리면 잠시 막혀요.</p>
    </div></div>`;
    const pw = $('#pw');
    pw.focus();
    $('#login-form').addEventListener('submit', async e => {
      e.preventDefault();
      const err = $('#login-err');
      err.hidden = true;
      if (!pw.value) { err.textContent = '비밀번호를 적어 주세요.'; err.hidden = false; pw.focus(); return; }
      const btn = $('#login-btn');
      btn.disabled = true;
      try {
        await api('/api/auth', { body: { action: 'login', password: pw.value }, allow401: true });
        pw.value = '';
        await boot();
      } catch (ex) {
        err.textContent = ex.message;
        err.hidden = false;
        pw.select();
      } finally { btn.disabled = false; }
    });
  }

  // Vercel 계정 방식에서 접속 보호가 확인되지 않을 때: 비밀번호 칸 없이 잠금 안내만 보여요
  function showLocked(message) {
    closeEditorGuards();
    $('#app').innerHTML = `<div class="login"><div class="login-card">
      <div class="brand"><img src="assets/brand/logo-symbol.png" alt="" width="32" height="32"><div><span class="brand-name">선생님 곁에</span><span class="brand-sub">운영자 화면</span></div></div>
      <h1>운영자 기능을 잠갔어요</h1>
      <div class="box box-caution" role="alert">${esc(message || '접속 보호를 확인하지 못했어요.')}</div>
      <button type="button" class="btn btn-secondary" id="locked-retry">다시 확인</button>
      <p class="help">이 화면은 Vercel 계정 인증으로만 열려요. 보호가 확인되면 바로 다시 쓸 수 있어요.</p>
    </div></div>`;
    $('#locked-retry').addEventListener('click', () => location.reload());
  }

  // ───────────────────────── 라우팅 ─────────────────────────
  function parseRoute(h) {
    const p = String(h || '').replace(/^#\/?/, '').split('/').filter(Boolean);
    if (!p.length) return { page: 'dashboard' };
    if (p[0] === 'notices' && p[1]) return { page: 'editor', id: p[1] === 'new' ? null : decodeURIComponent(p[1]) };
    if (['dashboard', 'analytics', 'reports', 'notices', 'info', 'data', 'settings'].includes(p[0])) return { page: p[0] };
    return { page: 'dashboard' };
  }

  async function route() {
    if (!S.auth || !S.auth.authenticated) return;
    const r = parseRoute(location.hash);
    S.route = location.hash || '#/dashboard';
    if (!$('#main')) shell();
    setNav(r.page === 'editor' ? 'notices' : r.page);
    const main = $('#main');
    closeEditorGuards();
    main.onclick = null; // 앞 화면의 단추 처리기를 지워요
    try {
      if (r.page === 'dashboard') await pageDashboard(main);
      else if (r.page === 'analytics') await pageAnalytics(main);
      else if (r.page === 'reports') await pageReports(main);
      else if (r.page === 'info') await pageInfo(main);
      else if (r.page === 'notices') await pageNotices(main);
      else if (r.page === 'editor') await pageEditor(main, r.id);
      else if (r.page === 'data') await pageData(main);
      else if (r.page === 'settings') await pageSettings(main);
    } catch (e) {
      if (e && e.status === 401) return;
      main.innerHTML = `<div class="page"><div class="box box-danger" role="alert"><p><strong>화면을 불러오지 못했어요.</strong></p><p>${esc(e.message || e)}</p></div>
        <p><button type="button" class="btn btn-secondary" data-act="reload">다시 시도</button></p></div>`;
    }
  }

  // 편집 중 저장 안 한 내용이 있으면 다른 화면으로 가기 전에 물어봐요
  let lastHash = location.hash;
  async function onHashChange() {
    const next = location.hash;
    if (S.ed && S.ed.dirty() && !S.ed.leaving) {
      history.replaceState(null, '', lastHash); // 일단 원래 주소로(hashchange 없음)
      const ok = await confirmBox('저장하지 않은 내용이 있어요', '<p>이 화면을 떠나면 고친 내용이 사라져요. 떠날까요?</p>', '저장하지 않고 떠나기', true);
      if (!ok) return;
      S.ed.leaving = true;
      history.replaceState(null, '', next);
    }
    lastHash = location.hash;
    route();
  }
  function beforeUnload(e) { if (S.ed && S.ed.dirty()) { e.preventDefault(); e.returnValue = ''; } }
  function closeEditorGuards() { if (S.ed && S.ed.cleanup) S.ed.cleanup(); S.ed = null; }

  // ───────────────────────── 통계 계산 ─────────────────────────
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // 오래된 기간의 월별 요약을 서버가 만드는 중(202)이면 잠시 뒤 다시 불러요(요약은 날짜별 원본에서 계산한 사본)
  async function loadPending(path) {
    for (let i = 0; i < 40; i++) {
      const j = await api(path);
      if (!j || !j.pending) return j;
      const b = $('.boot'); if (b) b.textContent = j.message || '요약을 만드는 중이에요…';
      await sleep(350);
    }
    throw new ApiError('요약을 만드는 데 시간이 오래 걸려요. 잠시 뒤 다시 열어 주세요.', 202, null);
  }
  async function fetchStats(params) {
    const q = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => { if (v) q.set(k, v); });
    return loadPending('/api/stats?' + q.toString());
  }
  async function loadStats(params) {
    const j = await fetchStats(params);
    S.stats = j;
    S.statsAt = new Date().toISOString();
    if (j.since) S.since = j.since;
    return j;
  }
  async function loadDataStatus() { return loadPending('/api/data?status=1'); }
  // 정보 관리 자료(정적 파일). 한 번 받으면 이 화면을 닫을 때까지 다시 받지 않아요
  async function loadOps() {
    if (S.ops) return S.ops;
    let res;
    try { res = await fetch('ops-info.json', { credentials: 'same-origin', cache: 'no-store' }); } catch (e) { throw new ApiError('정보 관리 자료를 불러오지 못했어요.', 0, null); }
    if (!res.ok) throw new ApiError(`정보 관리 자료를 불러오지 못했어요(${res.status}).`, res.status, null);
    S.ops = await res.json();
    return S.ops;
  }
  // 여러 날 더하기: 모든 날이 ‘데이터 없음’이면 null, 일부만 있으면 있는 날만 더하고 partial 표시
  function sumDays(days, key) {
    const have = days.filter(d => d[key] != null);
    if (!have.length) return { value: null, partial: false };
    return { value: have.reduce((s, d) => s + d[key], 0), partial: have.length < days.length };
  }
  function allItems(stats) {
    const rows = [];
    let hiddenItems = 0; let hiddenCount = 0;
    for (const [kind, r] of Object.entries(stats.items || {})) {
      r.rows.forEach(x => rows.push({ ...x, kind }));
      hiddenItems += r.hidden.items; hiddenCount += r.hidden.count;
    }
    rows.sort((a, b) => b.count - a.count);
    return { rows, hidden: { items: hiddenItems, count: hiddenCount } };
  }
  // 비교 기간 대비 변화(글자만, 색으로 좋고 나쁨을 나타내지 않아요)
  // 증가율(%)은 비교값이 10 이상이고 두 기간을 같은 기준으로 셀 수 있을 때만 붙여요(1 → 2 같은 작은 수의 +100%를 내세우지 않게)
  const RATE_BASE = 10;
  function chgText(cur, prev, small, noRate) {
    if (small) return '이전 5회 미만';
    if (prev == null) return '';
    if (prev === 0) return cur ? '이전 0' : '';
    const d = cur - prev;
    if (!d) return '변화 없음';
    const sign = d > 0 ? '+' : '−';
    return !noRate && prev >= RATE_BASE ? `${sign}${fmtN(Math.abs(d))} (${sign}${Math.abs(Math.round(d / prev * 100))}%)` : `${sign}${fmtN(Math.abs(d))}`;
  }
  // 급상승 콘텐츠(서버 trending: 최소 건수·최소 증가·작은 비교값 숨김을 이미 지킨 목록)
  function trendHtml(st, opts) {
    const o = opts || {};
    if (!st || !st.compare) return '<p class="empty">비교 기간을 고르면 급상승 콘텐츠를 볼 수 있어요.</p>';
    if (!st.compare.hasData) return '<p class="empty">비교할 앞 기간이 수집 시작 전이라 계산하지 않아요(없는 값을 만들지 않아요).</p>';
    if (st.compare.partial || !st.trending) return '<p class="empty">비교 기간의 일부가 수집 시작 전이라 같은 기준으로 비교할 수 없어 계산하지 않아요.</p>';
    const T = st.trending;
    const rows = o.limit ? T.rows.slice(0, o.limit) : T.rows;
    const rule = `<p class="rank-more">기준: 이번 기간 ${T.min}회 이상이고 ${T.gain}회 이상 늘어난 항목만, 늘어난 횟수 순. 증가율은 비교 기간 값이 ${T.rateBase}회 이상일 때만 보여요.</p>`;
    if (!rows.length) return `<p class="empty">기준을 넘은 항목이 아직 없어요.</p>${rule}`;
    return `<div class="table-scroll"><table class="tbl stack trend"><thead><tr><th scope="col">항목</th><th scope="col" class="r">이번 기간</th><th scope="col" class="r">비교 기간</th><th scope="col" class="r">늘어난 횟수</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><span class="rank-kind">${esc((st.kindLabels || {})[r.kind] || r.kind)}</span>${esc(r.label)}</td><td class="r" data-l="이번 기간">${fmtN(r.count)}</td><td class="r" data-l="비교 기간">${r.prevSmall ? '5회 미만' : fmtN(r.prev)}</td><td class="r" data-l="늘어난 횟수">+${fmtN(r.gain)}${r.prevSmall ? ' 이상' : ''}${r.rate != null ? ` <span class="muted small">(+${fmtN(r.rate)}%)</span>` : ''}</td></tr>`).join('')}
    </tbody></table></div>${rule}`;
  }
  // 수집·지표 기준이 바뀐 날과 검증용 방문(값에서 빼지 않고 따로 알려요). ns: 운영 데이터에만 해당하는 기록
  const STATS_NOTES = [
    { date: '2026-12-15', ns: 'prod', kind: '검증 방문', text: '운영 확인용 검증 방문 1회가 들어 있어요: 방문자 1(PC) · 방문 1(직접 방문) · 화면 조회 2(지역 선택 첫 화면 1·홈 1) · 선택 지역 인천 1. 실제 이용은 23:07:37 KST 뒤부터예요. 값에서 자동으로 빼지 않았어요.' },
    { date: '2026-12-16', kind: '보존 기준', text: '날짜별 집계 영구 보존으로 결정(운영자 결정). 새 수집 코드는 만료를 걸지 않고, 그 전 코드가 건 400일 만료는 운영 반영 뒤 ‘데이터 관리 → 만료 시간 풀기’로 풀어요. 집계 값·지표 정의는 그대로예요.' },
    { date: '2026-12-16', kind: '표시 기준', text: '운영센터 v2.0: 순위에서 숨긴 항목이 하나뿐이면 가장 작은 항목도 함께 숨기는 ‘보완 숨김’과, 비교값 10회 미만이면 증가율(%)을 붙이지 않는 규칙을 더했어요(운영 반영일부터 화면 계산에만 적용, 저장 값은 그대로).' }
  ];
  function notesIn(from, to) {
    const ns = S.auth && S.auth.namespace;
    return STATS_NOTES.filter(n => (!n.ns || n.ns === ns) && n.date >= from && n.date <= to);
  }
  function notesHtml(from, to) {
    const list = notesIn(from, to);
    if (!list.length) return '';
    return `<div class="box box-info notes" role="note"><p><strong>이 기간의 기록 참고</strong></p><ul class="note-list">${list.map(n => `<li><b>${esc(dotDate(n.date))} · ${esc(n.kind)}</b> ${esc(n.text)}</li>`).join('')}</ul></div>`;
  }

  // ── 순위 목록(가로 막대, 한 색) ──
  function rankHtml(data, opts) {
    const o = opts || {};
    const rows = o.limit ? data.rows.slice(0, o.limit) : data.rows;
    const max = Math.max(1, ...rows.map(r => r.count));
    const total = o.total || 0;
    if (!rows.length && !(data.hidden && data.hidden.items)) return `<p class="empty">${esc(o.empty || '아직 집계된 값이 없어요.')}</p>`;
    const items = rows.map(r => {
      const val = o.percent && total ? Math.round(r.count / total * 100) + '%' : fmtN(r.count);
      const kind = r.kind && o.kindLabels ? `<span class="rank-kind">${esc(o.kindLabels[r.kind] || r.kind)}</span>` : '';
      const c = o.compare ? chgText(r.count, r.prev, r.prevSmall) : '';
      return `<li><span class="rank-label">${kind}${esc(r.label)}</span><span class="rank-value">${esc(val)}${c ? `<small>${esc(c)}</small>` : ''}</span>
        <span class="rank-track" aria-hidden="true"><span class="rank-fill" data-w="${(r.count / max * 100).toFixed(1)}"></span></span></li>`;
    }).join('');
    const none = !rows.length ? `<p class="empty">아직 5회 이상 조회된 항목이 없어요.</p>` : '';
    const more = o.limit && data.rows.length > o.limit ? `<p class="rank-more">외 ${fmtN(data.rows.length - o.limit)}개 항목 · 상세 이용 분석에서 모두 볼 수 있어요</p>` : '';
    const hidden = data.hidden && data.hidden.items
      ? `<p class="rank-more">5회 미만${data.hidden.complement ? ' 등' : ''} ${fmtN(data.hidden.items)}개 항목(합계 ${fmtN(data.hidden.count)}회)은 소수 이용이 드러나지 않게 이름을 숨겼어요${data.hidden.complement ? '(숨긴 항목이 하나뿐이면 합계에서 값이 드러나 가장 작은 항목도 함께 숨겨요)' : ''}</p>` : '';
    return `${none}${rows.length ? `<ol class="rank">${items}</ol>` : ''}${more}${hidden}`;
  }
  function applyBars(root) { $$('.rank-fill[data-w]', root).forEach(el => { el.style.width = el.dataset.w + '%'; }); }

  // ── 일별 추이(세로 막대, 한 계열) ──
  function niceTicks(max) {
    const m = Math.max(max, 4);
    const raw = m / 4;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / pow;
    const step = Math.max(1, (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow);
    const top = Math.ceil(m / step) * step;
    const t = [];
    for (let v = 0; v <= top + 1e-9; v += step) t.push(Math.round(v));
    return t;
  }
  const tickFmt = v => (v >= 10000 ? (v / 10000).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + '만' : v.toLocaleString('ko-KR'));

  // 날짜별 줄({date}) 또는 월별 줄({month, partial})을 같은 모양으로 그려요
  const axisOf = d => (d.date ? shortDay(d.date) : monthShort(d.month));
  const tipOf = d => (d.date ? dayLabel(d.date) : monthLabel(d.month) + (d.partial ? ' (일부 기간)' : ''));
  function trendChart(host, days, metric) {
    host.innerHTML = '';
    host.classList.add('chart');
    const W = Math.max(280, Math.floor(host.clientWidth || 600));
    const H = W < 480 ? 200 : 240;
    const M = { t: 16, r: 6, b: 26, l: 44 };
    const pw = W - M.l - M.r;
    const ph = H - M.t - M.b;
    const n = days.length;
    const vals = days.map(d => d[metric]);
    const ticks = niceTicks(Math.max(0, ...vals.filter(v => v != null)));
    const top = ticks[ticks.length - 1];
    const slot = pw / n;
    const bw = Math.max(2, Math.min(24, slot - 2));
    const y = v => M.t + ph - (v / top) * ph;
    const cx = i => M.l + slot * i + slot / 2;
    const base = M.t + ph;
    let svg = '';
    // 수집 전(데이터 없음) 구간: 옅은 바탕으로 표시
    let runStart = -1;
    const runs = [];
    vals.forEach((v, i) => {
      if (v == null && runStart < 0) runStart = i;
      if ((v != null || i === n - 1) && runStart >= 0) { runs.push([runStart, v == null ? i : i - 1]); runStart = -1; }
    });
    runs.forEach(([a, b]) => {
      const x = M.l + slot * a; const w = slot * (b - a + 1);
      svg += `<rect class="nodata" x="${x.toFixed(1)}" y="${M.t}" width="${w.toFixed(1)}" height="${ph}"/>`;
      if (w >= 64) svg += `<text class="nodata-label" x="${(x + w / 2).toFixed(1)}" y="${(M.t + ph / 2).toFixed(1)}" text-anchor="middle">데이터 없음</text>`;
    });
    // 눈금선·축(옅게)
    ticks.forEach(t => {
      const yy = Math.round(y(t)) + 0.5;
      svg += t === 0 ? '' : `<line class="grid" x1="${M.l}" x2="${W - M.r}" y1="${yy}" y2="${yy}"/>`;
      svg += `<text class="ax" x="${M.l - 8}" y="${yy + 4}" text-anchor="end">${tickFmt(t)}</text>`;
    });
    // 막대: 위쪽만 4px 둥글게, 바닥은 반듯하게
    vals.forEach((v, i) => {
      if (v == null || v <= 0) return;
      const x = cx(i) - bw / 2; const yt = y(v); const h = base - yt; const r = Math.min(4, bw / 2, h);
      svg += `<path class="bar" data-i="${i}" d="M${x.toFixed(2)},${base} V${(yt + r).toFixed(2)} A${r},${r} 0 0 1 ${(x + r).toFixed(2)},${yt.toFixed(2)} H${(x + bw - r).toFixed(2)} A${r},${r} 0 0 1 ${(x + bw).toFixed(2)},${(yt + r).toFixed(2)} V${base} Z"/>`;
    });
    svg += `<line class="base" x1="${M.l}" x2="${W - M.r}" y1="${base + 0.5}" y2="${base + 0.5}"/>`;
    // 날짜 눈금: 겹치지 않게 건너뛰고, 마지막 날은 늘 보여요
    const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(pw / 46))));
    days.forEach((d, i) => {
      if ((n - 1 - i) % every !== 0) return;
      svg += `<text class="ax" x="${cx(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(axisOf(d))}</text>`;
    });
    // 마지막 값 하나만 막대 위에 적어요(나머지는 툴팁·표)
    let li = -1;
    for (let i = n - 1; i >= 0; i--) if (vals[i] != null) { li = i; break; }
    if (li >= 0) svg += `<text class="cap" x="${cx(li).toFixed(1)}" y="${(y(vals[li] || 0) - 6).toFixed(1)}" text-anchor="${li === n - 1 && slot < 30 ? 'end' : 'middle'}">${fmtN(vals[li])}</text>`;
    svg += `<line class="hover-line" x1="0" x2="0" y1="${M.t}" y2="${base}" visibility="hidden"/>`;

    const total = sumDays(days, metric);
    const unitWord = days[0].date ? '일별' : '월별';
    const label = `${metricLabel[metric]} ${unitWord} 추이, ${tipOf(days[0])}부터 ${tipOf(days[n - 1])}까지. 합계 ${total.value == null ? '데이터 없음' : fmtN(total.value)}. 왼쪽·오른쪽 화살표로 ${days[0].date ? '날짜' : '달'}별 값을 들을 수 있어요.`;
    host.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" tabindex="0" aria-label="${esc(label)}">${svg}</svg>`);
    const tip = document.createElement('div');
    tip.className = 'tip';
    tip.hidden = true;
    host.appendChild(tip);
    const el = $('svg', host);
    const line = $('.hover-line', el);
    let cur = -1;
    function show(i) {
      if (i < 0 || i >= n) return;
      cur = i;
      const d = days[i];
      $$('.bar', el).forEach(b => b.classList.toggle('is-dim', b.dataset.i !== String(i)));
      line.setAttribute('x1', cx(i)); line.setAttribute('x2', cx(i)); line.setAttribute('visibility', 'visible');
      tip.textContent = '';
      const v = document.createElement('span'); v.className = 'tip-value';
      v.textContent = d[metric] == null ? '데이터 없음' : fmtN(d[metric]) + metricUnit[metric];
      const k = document.createElement('span'); k.className = 'tip-key';
      const m = document.createElement('span'); m.textContent = metricLabel[metric] + (d[metric] == null ? ' · 수집 시작 전' : '');
      const dt = document.createElement('span'); dt.className = 'tip-date'; dt.textContent = tipOf(d);
      tip.append(v, k, m, document.createElement('br'), dt);
      tip.hidden = false;
      const scale = el.getBoundingClientRect().width / W;
      const tw = tip.offsetWidth; const th = tip.offsetHeight;
      let left = cx(i) * scale - tw / 2;
      left = Math.max(0, Math.min(left, host.clientWidth - tw));
      const barTop = d[metric] ? y(d[metric]) * scale : base * scale;
      let topPx = barTop - th - 10;
      if (topPx < 0) topPx = Math.min(barTop + 10, base * scale - th);
      tip.style.left = left + 'px';
      tip.style.top = Math.max(0, topPx) + 'px';
    }
    function hide() { cur = -1; tip.hidden = true; line.setAttribute('visibility', 'hidden'); $$('.bar', el).forEach(b => b.classList.remove('is-dim')); }
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) * (W / r.width);
      const i = Math.floor((x - M.l) / slot);
      if (i >= 0 && i < n) show(i); else hide();
    });
    el.addEventListener('pointerleave', hide);
    el.addEventListener('blur', hide);
    el.addEventListener('keydown', e => {
      const map = { ArrowLeft: -1, ArrowRight: 1 };
      if (e.key in map) { e.preventDefault(); show(Math.max(0, Math.min(n - 1, (cur < 0 ? n - 1 : cur + map[e.key])))); }
      else if (e.key === 'Home') { e.preventDefault(); show(0); }
      else if (e.key === 'End') { e.preventDefault(); show(n - 1); }
      else if (e.key === 'Escape') hide();
    });
  }

  function dailyTable(days) {
    const monthly = !days[0] || !days[0].date;
    return `<details class="table-view"><summary>표로 보기</summary><div class="table-scroll"><table class="tbl">
      <thead><tr><th scope="col">${monthly ? '월(KST)' : '날짜(KST)'}</th><th scope="col" class="r">${monthly ? '일별 방문자 합계' : '방문자'}</th><th scope="col" class="r">방문</th><th scope="col" class="r">화면 조회</th><th scope="col" class="r">항목 조회</th></tr></thead>
      <tbody>${days.slice().reverse().map(d => `<tr><td>${esc(tipOf(d))}</td>${['visitors', 'visits', 'pageviews', 'itemViews'].map(k => `<td class="r">${d[k] == null ? '<span class="muted">데이터 없음</span>' : fmtN(d[k])}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div></details>`;
  }
  // 월별·연도별 합계 표(방문자는 날마다의 방문자를 더한 값)
  function periodTable(rows, kind) {
    const head = kind === 'year' ? '연도' : '월';
    return `<div class="table-scroll"><table class="tbl">
      <thead><tr><th scope="col">${head}</th><th scope="col" class="r">일별 방문자 합계</th><th scope="col" class="r">방문</th><th scope="col" class="r">화면 조회</th><th scope="col" class="r">항목 조회</th></tr></thead>
      <tbody>${rows.slice().reverse().map(r => `<tr><td>${esc(kind === 'year' ? r.year + '년' : monthLabel(r.month))}${r.partial && r.visitors != null ? ' <span class="muted small">일부 기간</span>' : ''}</td>${['visitors', 'visits', 'pageviews', 'itemViews'].map(k => `<td class="r">${r[k] == null ? '<span class="muted">데이터 없음</span>' : fmtN(r[k])}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
  }

  // 그래프는 상자 너비에 맞춰 다시 그려요
  const resizers = new Set();
  let resizeTimer = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => resizers.forEach(fn => { try { fn(); } catch (e) { /* 다음 화면에서 정리 */ } }), 120); });
  function onResize(fn) { resizers.clear(); resizers.add(fn); }

  function metricSeg(current, attr) {
    return `<div class="seg" role="group" aria-label="그래프 지표">${Object.keys(metricLabel).map(k => `<button type="button" data-${attr}="${k}" aria-pressed="${k === current}">${metricLabel[k]}</button>`).join('')}</div>`;
  }

  function collectNote(stats) {
    if (!stats.since) {
      return `<div class="box box-info"><p><strong>아직 수집된 이용 통계가 없어요.</strong></p><p>공개 사이트에 이 기능이 배포된 날부터 집계돼요. 그 전 기간은 0이 아니라 ‘데이터 없음’으로 보여요(이전에는 방문 기록을 모으지 않았어요).</p></div>`;
    }
    return '';
  }

  // ───────────────────────── 한눈에 보기(대시보드) ─────────────────────────
  const fmtBytes = b => (!b ? '0B' : b >= 1048576 ? (b / 1048576).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + 'MB' : Math.max(1, Math.round(b / 1024)).toLocaleString('ko-KR') + 'KB');
  const pct = r => (r * 100 < 0.1 ? '0.1% 미만' : (r * 100).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + '%');

  async function pageDashboard(main) {
    main.innerHTML = '<div class="page"><p class="boot">불러오는 중…</p></div>';
    // 급상승은 ‘끝난 날’끼리 비교해요: 어제까지 7일 ↔ 그 앞 7일(오늘은 아직 쌓이는 중이라 빼요)
    const yd = shiftDate(kstToday(), -1);
    const [stats, nl, ds, wk, ops] = await Promise.all([
      loadStats({}),
      api('/api/notices').catch(e => ({ error: e })),
      loadDataStatus().catch(e => ({ error: e })),
      fetchStats({ from: shiftDate(yd, -6), to: yd, compare: 'prev' }).catch(e => ({ error: e })),
      loadOps().catch(e => ({ error: e }))
    ]);
    if (nl && nl.notices) S.notices = nl.notices;
    const days = stats.days;
    const today = days[days.length - 1];
    const yday = days[days.length - 2];
    const d7 = days.slice(-7);
    // 지표 칸을 누르면 같은 기간의 상세 이용 분석으로 가요
    const tile = (label, v, unit, subs, note, go) => `<a class="tile tile-link" href="#/analytics" data-go="${go}" aria-label="${esc(label)} · 상세 이용 분석 열기"><p class="tile-label">${esc(label)}</p>
      ${v.value == null ? '<p class="tile-value is-empty">데이터 없음</p>' : `<p class="tile-value">${fmtN(v.value)}<span class="unit">${unit}</span></p>`}
      <p class="tile-sub">${subs}</p>${note ? `<p class="tile-sub">${note}</p>` : ''}</a>`;
    const subOf = list => {
      const pv = sumDays(list, 'pageviews'); const vs = sumDays(list, 'visits');
      return pv.value == null ? '수집 시작 전' : `방문 <b>${fmtN(vs.value)}</b> · 화면 조회 <b>${fmtN(pv.value)}</b>`;
    };
    const partial = (list) => sumDays(list, 'visitors').partial ? '수집 시작일 이후만 더했어요' : '';
    const okDs = ds && !ds.error;
    const allTile = okDs && ds.since
      ? tile('전체 기간 · 일별 방문자 합계', { value: ds.totals.visitorsDailySum }, '명', `방문 <b>${fmtN(ds.totals.visits)}</b> · 화면 조회 <b>${fmtN(ds.totals.pageviews)}</b>`, `${esc(dotDate(ds.since))}부터 ${fmtN(ds.spanDays)}일`, 'all')
      : tile('전체 기간 · 일별 방문자 합계', { value: null }, '명', okDs ? '수집 시작 전' : '불러오지 못했어요', '', 'all');
    const items = allItems(stats);
    const devTotal = Object.values(stats.devices.visits).reduce((a, b) => a + b, 0);
    const devRows = { rows: Object.entries(stats.devices.visits).map(([id, count]) => ({ id, label: stats.devices.labels[id] || id, count })).sort((a, b) => b.count - a.count), hidden: { items: 0, count: 0 } };

    main.innerHTML = `<div class="page">
      <div class="page-head">
        <div><h1 class="page-title">대시보드</h1>
          <p class="page-meta">한국 시간(KST) 기준 · 마지막 새로고침 ${esc(fmtKst(S.statsAt))} · 수집 시작 ${stats.since ? esc(dotDate(stats.since)) : '아직 없음'}</p></div>
        <div class="page-actions"><button type="button" class="btn btn-secondary" data-act="refresh">새로고침</button><a class="btn btn-secondary" href="#/analytics">상세 이용 분석</a><a class="btn btn-primary" href="#/notices/new">공지 쓰기</a></div>
      </div>
      ${collectNote(stats)}
      <section class="tiles tiles-5" aria-label="방문자 요약">
        ${tile('오늘 방문자', sumDays([today], 'visitors'), '명', subOf([today]), '', 'today')}
        ${tile('어제 방문자', sumDays([yday], 'visitors'), '명', subOf([yday]), '', 'yesterday')}
        ${tile('최근 7일 · 일별 방문자 합계', sumDays(d7, 'visitors'), '명', subOf(d7), partial(d7), '7')}
        ${tile('최근 30일 · 일별 방문자 합계', sumDays(days, 'visitors'), '명', subOf(days), partial(days), '30')}
        ${allTile}
      </section>
      <p class="help">방문자는 그날 처음 온 기기 수예요. 7일·30일·전체 기간은 날마다의 방문자를 더한 값이라, 같은 기기가 이틀 오면 2로 세요(기간 전체의 중복 없는 방문자 수는 개인 식별 없이 셀 수 없어 지원하지 않아요).</p>
      <section class="card" aria-labelledby="dash-trend">
        <div class="card-head"><h2 class="card-title" id="dash-trend">최근 30일 추이</h2>${metricSeg(S.dashMetric, 'dmetric')}</div>
        <div id="dash-chart"></div>
        ${dailyTable(days)}
      </section>
      <div class="grid-2">
        <section class="card"><div class="card-head"><h2 class="card-title">인기 콘텐츠 TOP 5</h2><span class="card-sub">최근 30일 · 제도·상황 등을 펼친 횟수</span></div><div class="rk">${rankHtml(items, { limit: 5, kindLabels: stats.kindLabels })}</div></section>
        <section class="card"><div class="card-head"><h2 class="card-title">급상승 콘텐츠</h2><span class="card-sub">${wk && !wk.error ? `${esc(shortDay(wk.from))}~${esc(shortDay(wk.to))} ↔ 앞 7일 · 오늘 제외` : '어제까지 7일 ↔ 앞 7일'}</span></div>
          ${wk && wk.error ? `<p class="box box-caution">불러오지 못했어요. ${esc(wk.error.message)}</p>` : trendHtml(wk, { limit: 5 })}</section>
        <section class="card"><div class="card-head"><h2 class="card-title">많이 본 메뉴</h2><span class="card-sub">최근 30일 화면 조회</span></div><div class="rk">${rankHtml(stats.pages)}</div></section>
        <section class="card"><div class="card-head"><h2 class="card-title">선택한 지역(교육청)</h2><span class="card-sub">사이트에서 고른 지역 · 접속 위치 아님</span></div><div class="rk">${rankHtml(stats.regions, { limit: 8 })}</div></section>
        <section class="card"><div class="card-head"><h2 class="card-title">기기</h2><span class="card-sub">최근 30일 방문 비율</span></div><div class="rk">${rankHtml(devRows, { percent: true, total: devTotal })}</div>
          <h3 class="card-subhead">유입 경로</h3><div class="rk">${rankHtml(stats.referrers, { limit: 6 })}</div></section>
        ${infoSummary(ops)}
      </div>
      ${noticeSummary(nl)}
      ${keepSummary(ds, today)}
    </div>`;
    applyBars(main);
    const draw = () => { const host = $('#dash-chart'); if (host) trendChart(host, days, S.dashMetric); };
    draw();
    onResize(draw);
    main.onclick = e => {
      const go = e.target.closest('[data-go]');
      if (go) { S.an.period = go.dataset.go; if (go.dataset.go === 'all') S.an.compare = ''; return; } // 주소(#/analytics)로 넘어가요
      const b = e.target.closest('[data-dmetric]');
      if (!b) return;
      S.dashMetric = b.dataset.dmetric;
      $$('[data-dmetric]', main).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      draw();
    };
  }

  // 수집·보존 상태(짧게). 자세한 것은 데이터 관리
  function keepSummary(ds, today) {
    const head = '<div class="card-head"><h2 class="card-title" id="dash-keep">수집·보존 상태</h2><a class="btn btn-secondary btn-sm" href="#/data">데이터 관리로</a></div>';
    if (!ds || ds.error) return `<section class="card" aria-labelledby="dash-keep">${head}<p class="box box-caution">상태를 불러오지 못했어요. ${esc(ds && ds.error ? ds.error.message : '')}</p></section>`;
    const todayHas = today && (today.visits || today.pageviews || today.itemViews);
    const ttlOk = !ds.expiry.withTtl;
    const b = ds.lastBackup;
    return `<section class="card" aria-labelledby="dash-keep">${head}
      <dl class="kv">
        <dt>오늘 수집</dt><dd>${todayHas ? '<span class="dot-ok">기록되고 있어요</span>' : '<span class="dot-warn">오늘 기록 없음</span> <span class="muted small">아직 방문이 없거나 수집이 멈췄을 수 있어요</span>'}</dd>
        <dt>보존</dt><dd>${ttlOk ? '<span class="dot-ok">영구 보존 · 자동 삭제 없음</span>' : `<span class="dot-bad">만료가 남은 기록 ${fmtN(ds.expiry.withTtl)}개</span> <span class="muted small">데이터 관리에서 ‘만료 시간 풀기’를 눌러 주세요</span>`}</dd>
        <dt>직접 백업</dt><dd>${b ? `${esc(fmtKst(b.at))} <span class="muted small">(${fmtN(ds.backupAgeDays)}일 전 · ${esc(dotDate(b.through))}까지)</span>` : '<span class="muted">아직 없음</span>'}${ds.backupDue ? ' <span class="dot-warn">백업할 때예요</span>' : ''}</dd>
        <dt>자동 백업</dt><dd>${autoLine(ds.auto)}</dd>
        <dt>저장 공간</dt><dd>${esc(fmtBytes(ds.storage.estimatedBytes))} / ${esc(fmtBytes(ds.storage.limitBytes))} 무료 한도 <span class="muted small">(추정 ${esc(pct(ds.storage.ratio))})</span>${levelLine(ds)}</dd>
      </dl>
    </section>`;
  }

  function autoLine(A) {
    if (!A || A.error) return '<span class="muted">상태를 읽지 못했어요</span>';
    if (!A.configured) return '<span class="muted">백업 저장소 연결 전</span>';
    if (!A.enabled) return '<span class="muted">꺼져 있어요(운영자 승인 뒤 켜요)</span>';
    if (A.stale) return `<span class="dot-bad">${A.ageHours == null ? '아직 성공 기록 없음' : `${fmtN(Math.floor(A.ageHours))}시간째 성공 없음`}</span> <span class="muted small">데이터 관리에서 확인해 주세요</span>`;
    return `<span class="dot-ok">${esc(fmtKst(A.lastOk.at))} 성공</span>${A.restore && A.restore.ok === false ? ' <span class="dot-bad">복원 점검 실패</span>' : ''}${A.watch && A.watch.stale ? ' <span class="dot-warn">GitHub 감시 멈춤</span>' : ''}`;
  }
  function levelLine(ds) {
    const A = ds.auto && !ds.auto.error ? ds.auto : null;
    const r = Math.max(ds.storage.ratio, ds.commands.ratio, A ? A.usage.ratio : 0, A ? A.usage.advRatio : 0, A ? A.usage.simpleRatio : 0);
    if (r < 0.7) return '';
    return ` <span class="${r >= 0.85 ? 'dot-bad' : 'dot-warn'}">${r >= 0.95 ? '95% 넘음 · 긴급' : r >= 0.85 ? '85% 넘음 · 보관 대안 검토' : '70% 넘음 · 사전 경고'}</span>`;
  }

  function currentPopup(list) {
    return list.filter(n => n.state === 'live' && n.type === 'popup')
      .sort((a, b) => (b.priority - a.priority) || String(b.startAt).localeCompare(String(a.startAt)))[0] || null;
  }

  function noticeSummary(nl) {
    if (!nl || nl.error) return `<section class="card"><div class="card-head"><h2 class="card-title">공지</h2></div><p class="box box-caution">공지 목록을 불러오지 못했어요. ${esc(nl && nl.error ? nl.error.message : '')}</p></section>`;
    const list = nl.notices;
    const live = list.filter(n => n.state === 'live' || n.state === 'expired-listed');
    const sched = list.filter(n => n.state === 'scheduled');
    const recent = list.filter(n => n.status !== 'archived').slice(0, 5);
    const pop = currentPopup(list);
    const li = n => `<li><a href="#/notices/${encodeURIComponent(n.id)}">${esc(n.title || '(제목 없음)')}</a><span class="meta">${badge(n.state)} ${n.state === 'scheduled' ? esc(fmtKst(n.startAt)) + ' 시작' : '수정 ' + esc(fmtKst(n.updatedAt))}</span></li>`;
    return `<section class="card" aria-labelledby="dash-notice">
      <div class="card-head"><h2 class="card-title" id="dash-notice">공지</h2><a class="btn btn-secondary btn-sm" href="#/notices">공지 관리로</a></div>
      <p class="now-popup"><strong>지금 첫 화면 팝업:</strong> ${pop ? `<a href="#/notices/${encodeURIComponent(pop.id)}">${esc(pop.title)}</a>` : '<span class="muted">없음</span>'}</p>
      <div class="grid-3">
        <div><h3 class="card-subhead">게시 중 ${live.length}</h3>${live.length ? `<ul class="mini-list">${live.slice(0, 5).map(li).join('')}</ul>` : '<p class="empty">없음</p>'}</div>
        <div><h3 class="card-subhead">예약 ${sched.length}</h3>${sched.length ? `<ul class="mini-list">${sched.slice(0, 5).map(li).join('')}</ul>` : '<p class="empty">없음</p>'}</div>
        <div><h3 class="card-subhead">최근 수정</h3>${recent.length ? `<ul class="mini-list">${recent.map(li).join('')}</ul>` : '<p class="empty">없음</p>'}</div>
      </div>
    </section>`;
  }

  // ───────────────────────── 상세 이용 분석 ─────────────────────────
  // 더 모으면 볼 수 있는 지표(지금은 모으지 않아요 — 모으려면 운영자 승인, 공개 ‘이용 통계 안내’·README 문구도 함께 바꿔요)
  const NEED_COLLECT = [
    ['지원 사업(개별 카드)별 조회', '지금은 ‘지원 유형’ 단위까지만 세요.']
  ];
  // 형식 2(운영자 대시보드 v1.1)로 새로 세는 지표 — 운영에서는 운영자가 켠 날부터(events.since)
  const EVENT_METRICS = [
    ['시간대별 방문(0~23시)', '방문이 시작된 한국 시간의 ‘시’만 서버가 세요.'],
    ['검색 사용 · 결과 없음', '검색창별 검색 횟수와 결과 수 구간(없음·1~5·6개 이상)만. 검색어는 보내지도 저장하지도 않아요.'],
    ['상황 조건 필터', '켠 조건의 건수만(7일 이상 기간 · 5 단위로 내림). 끈 조건·조합은 세지 않아요.'],
    ['도움 연결(신청·상담·안내·전화 등)', '누른 버튼의 종류와 그 화면의 선택 지역을 각각 따로 세요(겹친 표 없음). 실제 신청·통화 여부는 알 수 없어요.'],
    ['인쇄 · 링크 복사', '누른 화면별 횟수만.'],
    ['공지 노출 · 닫기 · 다시 보기', '공지마다 첫 화면 노출·닫기(7일간·다시 보지 않기 포함)·목록에서 다시 연 횟수만.']
  ];
  // 개인정보를 모으지 않는 설계라 일부러 빼 둔 지표
  const UNSUPPORTED = [
    ['기간 전체의 순 방문자(중복 제거)', '기기를 날마다 구분하는 식별값을 저장하지 않아요. 7일·30일·전체 기간 값은 ‘일별 방문자 합계’로만 보여 줘요.'],
    ['수집 시작 전 기간', '그 전에는 방문 기록을 모으지 않았어요. 없는 과거 수치를 만들어 채우지 않아요(‘데이터 없음’).'],
    ['체류 시간 · 이탈률 · 이용 경로 · 재방문 간격', '한 사람의 이동·재방문을 이어 붙여야 해서 수집하지 않아요.'],
    ['실제 신청·통화·상담 여부', '버튼을 누른 횟수까지만 알 수 있어요. 누른 링크 주소·전화번호도 저장하지 않아요.'],
    ['실제 접속 위치(시·도)', 'IP·위치를 쓰지 않아요. ‘선택한 지역’은 이용자가 사이트에서 고른 교육청이에요.'],
    ['검색어 · 체크리스트 선택 · 입력 내용', '민감할 수 있어 수집하지 않아요.'],
    ['조건을 겹친 표(지역 × 항목 등)', '작은 수가 겹쳐 특정 이용이 드러날 수 있어 만들지 않아요.'],
    ['5회 미만 항목·지역의 이름', '소수 이용이 드러나지 않게 이름을 숨기고 ‘5회 미만 n개’로 묶어요(비교 기간 값도 같아요).']
  ];
  const PERIODS = [['today', '오늘'], ['yesterday', '어제'], ['7', '7일'], ['30', '30일'], ['90', '90일'], ['365', '1년'], ['month', '월별'], ['year', '연도별'], ['all', '전체 기간'], ['custom', '사용자 지정']];
  // ‘앞 기간’ 이름은 고른 기간에 맞춰요(오늘·어제 → 전일, 7일 → 전주, 월별 → 전월, 연도별 → 전년)
  const PREV_NAME = { today: '전일', yesterday: '전일', 7: '전주(앞 7일)', 30: '앞 30일', 90: '앞 90일', 365: '앞 1년', month: '전월', year: '전년', custom: '앞 같은 길이 기간' };
  // 연도별의 ‘전년’은 전년 같은 기간과 같은 범위라 한 번만 보여요
  const compareList = period => [['', '비교 안 함'], ['prev', PREV_NAME[period] || '이전 기간'], ...(period === 'year' ? [] : [['yoy', '전년 같은 기간']]), ['custom', '직접 고르기']];
  function monthOptions(sinceYm, todayYm) {
    const out = [];
    for (let m = todayYm; out.length < 600; m = prevMonth(m)) { out.push(m); if (!sinceYm || m <= sinceYm) break; }
    return out;
  }

  function anRange(a) {
    const today = kstToday();
    switch (a.period) {
      case 'today': return { from: today, to: today };
      case 'yesterday': { const y = shiftDate(today, -1); return { from: y, to: y }; }
      case '7': case '30': case '90': return { from: shiftDate(today, -(Number(a.period) - 1)), to: today };
      case '365': return { from: shiftDate(today, -364), to: today };
      case 'month': { const m = a.month || today.slice(0, 7); return { from: `${m}-01`, to: m === today.slice(0, 7) ? today : lastDayOf(m) }; }
      case 'year': { const y = a.year || today.slice(0, 4); return { from: `${y}-01-01`, to: y === today.slice(0, 4) ? today : `${y}-12-31` }; }
      case 'all': return { all: true };
      default: return { from: a.from || shiftDate(today, -29), to: a.to || today };
    }
  }
  // 비교 요청 값: 월별·연도별의 ‘앞 기간’은 길이가 다른 달력 기준이라 기간을 직접 보내요(진행 중이면 같은 날까지)
  function compareParams(a, rg) {
    if (rg.all || !a.compare) return {};
    if (a.compare === 'custom') return a.cfrom && a.cto ? { compare: 'custom', cfrom: a.cfrom, cto: a.cto } : {};
    if (a.compare === 'prev' && (a.period === 'month' || a.period === 'year')) { const e = equivPrev(a.period, rg.from, rg.to); return { compare: 'custom', cfrom: e.from, cto: e.to }; }
    return { compare: a.compare };
  }
  const compareName = a => (a.compare === 'prev' ? PREV_NAME[a.period] || '이전 기간' : a.compare === 'yoy' ? '전년 같은 기간' : '비교 기간');

  // ── 형식 2 이벤트(검색·필터·도움 연결·인쇄/복사·공지·시간대) ──
  const maskedN = v => (v == null ? '5회 미만' : fmtN(v) + '회');
  function eventsOff(ev, to) {
    if (!ev) return '<p class="empty">이 서버는 아직 상세 이벤트를 지원하지 않아요.</p>';
    if (!ev.since) return '<p class="empty">아직 모으지 않았어요. 운영자가 상세 이용 분석 수집을 켠 날부터 쌓여요(그 전 기간은 ‘데이터 없음’).</p>';
    if (ev.since > to) return `<p class="empty">${esc(dotDate(ev.since))}부터 모았어요. 이 기간은 그 전이라 데이터 없음이에요.</p>`;
    return '';
  }
  function hoursHtml(h) {
    const max = Math.max(1, ...h.rows.map(r => r.count || 0));
    const li = h.rows.map(r => `<li><span class="rank-label">${Number(r.id)}시</span><span class="rank-value">${esc(r.count == null ? (r.small ? '5회 미만' : '0') : fmtN(r.count))}</span>
      <span class="rank-track" aria-hidden="true"><span class="rank-fill" data-w="${((r.count || 0) / max * 100).toFixed(1)}"></span></span></li>`).join('');
    return `<ol class="rank rank-hours">${li}</ol>${h.complement ? '<p class="rank-more">5회 미만인 시간이 하나뿐이라 가장 작은 시간도 함께 숨겼어요(합계에서 값이 드러나지 않게).</p>' : ''}`;
  }
  function eventsHtml(stats, C) {
    const ev = stats.events;
    const off = eventsOff(ev, stats.to);
    const since = ev && ev.since && ev.since > stats.from && ev.since <= stats.to ? `<p class="help">${esc(dotDate(ev.since))}부터 모은 값이에요(그 전 날짜는 포함되지 않아요).</p>` : '';
    const card = (id, title, sub, body) => `<section class="card" aria-labelledby="${id}"><div class="card-head"><h2 class="card-title" id="${id}">${esc(title)}</h2><span class="card-sub">${esc(sub)}</span></div>${off || since + body}</section>`;
    if (off) return `<section class="card"><div class="card-head"><h2 class="card-title">검색·도움 연결·공지 반응</h2><span class="card-sub">상세 이용 분석(형식 2)</span></div>${off}</section>`;
    const S2 = ev.search; const O = ev.outbound; const U = ev.ux; const F = ev.filters; const N = ev.notices;
    const prevTxt = (cur, prev) => (C && prev !== undefined ? `<small>${esc(prev == null ? '비교 기간 5회 미만' : '비교 기간 ' + fmtN(prev))}</small>` : '');
    const nTitle = id => { const n = (S.notices || []).find(x => x.id === id); return n ? n.title : id; };
    return `<div class="grid-2">
      ${card('ev-hours', '시간대별 방문', '방문이 시작된 시각(한국 시간) · 시 단위', `${ev.hours.total ? hoursHtml(ev.hours) : '<p class="empty">아직 기록이 없어요.</p>'}`)}
      ${card('ev-search', '검색', '검색어는 모으지 않아요 · 결과 수 구간만', `
        <dl class="kv"><dt>검색</dt><dd>${esc(maskedN(S2.total))} ${prevTxt(S2.total, S2.prevTotal)}</dd>
          <dt>결과 없음</dt><dd>${esc(maskedN(S2.none))}${S2.noneRate != null ? ` <span class="muted small">(${fmtN(S2.noneRate)}%)</span>` : ''}</dd></dl>
        <h3 class="card-subhead">검색창별</h3><div class="rk">${rankHtml(S2.byBox, { compare: C })}</div>
        <h3 class="card-subhead">결과가 없던 검색창</h3><div class="rk">${rankHtml(S2.noneByBox, { compare: C, empty: '결과 없는 검색이 5회 이상인 검색창이 없어요.' })}</div>`)}
      ${card('ev-filter', '상황 조건 필터', `켠 횟수 · ${F.minDays}일 이상 기간만 · ${F.round} 단위로 내림`, F.available
        ? `${rankHtml({ rows: F.rows, hidden: { items: F.hidden.items, count: 0, complement: F.hidden.complement } }, { limit: 15 })}<p class="rank-more">합계 약 ${fmtN(F.total)}회 · 조건은 하나씩 따로 세요(조합은 세지 않아요). 숨긴 조건의 합계는 보여 주지 않아요.</p>`
        : `<p class="empty">조건이 세분돼 작은 수가 드러날 수 있어 ${F.minDays}일 이상 기간에서만 보여 줘요. 비교도 하지 않아요.</p>`)}
      ${card('ev-out', '도움 연결', '누른 버튼의 종류 · 실제 신청·통화 여부는 알 수 없어요', `
        <dl class="kv"><dt>합계</dt><dd>${esc(maskedN(O.total))} ${prevTxt(O.total, O.prevTotal)}</dd></dl>
        <h3 class="card-subhead">종류별</h3><div class="rk">${rankHtml(O.byType, { compare: C })}</div>
        <h3 class="card-subhead">그 화면의 선택 지역</h3><div class="rk">${rankHtml(O.byRegion, { compare: C, limit: 10 })}</div>
        <p class="rank-more">종류와 지역은 따로 세요(지역 × 종류 표는 만들지 않아요).</p>`)}
      ${card('ev-ux', '인쇄 · 링크 복사', '누른 횟수', `
        <dl class="kv"><dt>인쇄하기</dt><dd>${esc(maskedN(U.print))}</dd><dt>링크 복사</dt><dd>${esc(maskedN(U.share))}</dd></dl>
        <h3 class="card-subhead">화면별</h3><div class="rk">${rankHtml(U.rows, { compare: C })}</div>`)}
      ${card('ev-notice', '공지 반응', '공지마다 · 미리보기는 세지 않아요', N.rows.length ? `<div class="table-scroll"><table class="tbl stack"><thead><tr><th scope="col">공지</th><th scope="col" class="r">첫 화면 노출</th><th scope="col" class="r">닫기</th><th scope="col" class="r">다시 보지 않기</th><th scope="col" class="r">목록에서 다시 봄</th></tr></thead><tbody>
          ${N.rows.map(r => `<tr><td>${esc(nTitle(r.id))}</td><td class="r" data-l="첫 화면 노출">${esc(maskedN(r.show))}</td><td class="r" data-l="닫기">${esc(maskedN(r.closes))}</td><td class="r" data-l="다시 보지 않기">${esc(maskedN(r.never))}</td><td class="r" data-l="목록에서 다시 봄">${esc(maskedN(r.reopen))}</td></tr>`).join('')}
        </tbody></table></div><p class="rank-more">닫기에는 ‘7일간 보지 않기’와 ‘다시 보지 않기’가 들어 있어요. 5회 미만은 숨겨요.</p>` : '<p class="empty">이 기간에 공지 반응 기록이 없어요.</p>')}
    </div>`;
  }

  async function pageAnalytics(main) {
    const a = S.an;
    const today = kstToday();
    const rg = anRange(a);
    if (!main.querySelector('.page')) main.innerHTML = '<div class="page"><p class="boot">불러오는 중…</p></div>';
    else main.querySelector('.page').classList.add('is-loading');
    const stats = await loadStats(rg.all ? { range: 'all' } : { from: rg.from, to: rg.to, ...compareParams(a, rg) });
    const from = stats.from; const to = stats.to;
    const noData = !stats.since || stats.since > to;
    const T = stats.totals; const P = stats.compare && stats.compare.hasData ? stats.compare.totals : null;
    const tile = (label, key, unit) => {
      const v = T[key];
      const sub = [];
      if (!noData && stats.since > from) sub.push('수집 시작일 이후만 더했어요');
      if (stats.compare) {
        const cp = stats.compare;
        if (!cp.hasData) sub.push('비교 기간은 수집 시작 전(데이터 없음)');
        else {
          const c = chgText(v, P[key], false, cp.partial);
          sub.push(`${esc(compareName(a))} <b>${fmtN(P[key])}</b>${c ? ' · ' + esc(c) : ''}${cp.partial ? ' · 비교 기간 일부만 수집돼 증감률 없음' : ''}`);
        }
      }
      return `<div class="tile"><p class="tile-label">${esc(label)}</p>${noData ? '<p class="tile-value is-empty">데이터 없음</p>' : `<p class="tile-value">${fmtN(v)}<span class="unit">${unit}</span></p>`}${sub.map(x => `<p class="tile-sub">${x}</p>`).join('')}</div>`;
    };
    const C = !!P;
    const devTotal = Object.values(stats.devices.visits).reduce((x, y) => x + y, 0);
    const devPrev = stats.devices.prevVisits || {};
    const devRows = { rows: Object.entries(stats.devices.visits).map(([id, count]) => ({ id, label: stats.devices.labels[id] || id, count, prev: C ? (devPrev[id] || 0) : undefined })).sort((x, y) => y.count - x.count), hidden: { items: 0, count: 0 } };
    const devTable = `<details class="table-view"><summary>표로 보기</summary><div class="table-scroll"><table class="tbl"><thead><tr><th>기기</th><th class="r">방문</th><th class="r">방문자(일별 합계)</th>${C ? '<th class="r">비교 기간 방문</th>' : ''}</tr></thead><tbody>
      ${['mobile', 'desktop', 'tablet'].map(k => `<tr><td>${esc(stats.devices.labels[k])}</td><td class="r">${fmtN(stats.devices.visits[k] || 0)}</td><td class="r">${fmtN(stats.devices.visitors[k] || 0)}</td>${C ? `<td class="r">${fmtN(devPrev[k] || 0)}</td>` : ''}</tr>`).join('')}
      </tbody></table></div></details>`;
    const kinds = Object.keys(stats.items);
    const series = stats.days || stats.months;
    const sinceY = Number((stats.since || S.since || today).slice(0, 4));
    const years = []; for (let y = Number(today.slice(0, 4)); y >= Math.min(sinceY, Number(today.slice(0, 4))); y--) years.push(String(y));
    const monthsOpt = monthOptions((stats.since || S.since || '').slice(0, 7) || null, today.slice(0, 7));
    const cp = stats.compare;
    const cmpLenNote = cp && cp.hasData && cp.days !== stats.span ? ` · 길이가 달라요(${fmtN(stats.span)}일 ↔ ${fmtN(cp.days)}일), 합계를 그대로 비교해요` : '';
    const wdUnit = { visitors: '명', visits: '회', pageviews: '회', itemViews: '회' };
    const wdMetric = a.metric === 'itemViews' ? 'visits' : a.metric;
    const wdRows = { rows: stats.weekdays.map(w => ({ id: String(w.weekday), label: WD[w.weekday] + '요일', count: w.days ? Math.round(w[wdMetric] / w.days * 10) / 10 : 0, days: w.days, total: w[wdMetric] })), hidden: { items: 0, count: 0 } };
    const items = allItems(stats);
    const rangeText = `${esc(dotDate(from))} ~ ${esc(dotDate(to))} (${fmtN(stats.span)}일)`;

    main.innerHTML = `<div class="page">
      <div class="page-head">
        <div><h1 class="page-title">상세 이용 분석</h1>
          <p class="page-meta">${rangeText} · 한국 시간(KST) 기준 · 마지막 새로고침 ${esc(fmtKst(S.statsAt))} · 수집 시작 ${stats.since ? esc(dotDate(stats.since)) : '아직 없음'}</p></div>
        <div class="page-actions">
          <button type="button" class="btn btn-secondary" data-act="csv-daily">일별 CSV</button>
          <button type="button" class="btn btn-secondary" data-act="csv-monthly">월별 CSV</button>
          <button type="button" class="btn btn-secondary" data-act="csv-yearly">연도별 CSV</button>
          <button type="button" class="btn btn-secondary" data-act="csv-rank">항목별 CSV</button>
          <button type="button" class="btn btn-secondary" data-act="csv-events">검색·연결 CSV</button>
        </div>
      </div>
      <div class="filters" role="group" aria-label="기간">
        <div class="seg seg-wrap">${PERIODS.map(([k, l]) => `<button type="button" data-period="${k}" aria-pressed="${a.period === k}">${l}</button>`).join('')}</div>
        <label class="range"${a.period === 'year' ? '' : ' hidden'} id="year-pick">연도 <select class="select select-sm" id="r-year">${years.map(y => `<option value="${y}"${(a.year || today.slice(0, 4)) === y ? ' selected' : ''}>${y}년</option>`).join('')}</select></label>
        <label class="range"${a.period === 'month' ? '' : ' hidden'} id="month-pick">월 <select class="select select-sm" id="r-month">${monthsOpt.map(m => `<option value="${m}"${(a.month || today.slice(0, 7)) === m ? ' selected' : ''}>${esc(monthLabel(m))}</option>`).join('')}</select></label>
        <form class="range" id="range-form"${a.period === 'custom' ? '' : ' hidden'}>
          <label for="r-from">시작</label><input type="date" id="r-from" value="${esc(from)}" max="${esc(today)}">
          <label for="r-to">끝</label><input type="date" id="r-to" value="${esc(to)}" max="${esc(today)}">
          <button type="submit" class="btn btn-secondary btn-sm">적용</button>
        </form>
      </div>
      ${a.period === 'all' ? '' : `<div class="filters" role="group" aria-label="비교"><div class="seg seg-wrap">${compareList(a.period).map(([k, l]) => `<button type="button" data-compare="${k}" aria-pressed="${(a.compare || '') === k}">${esc(l)}</button>`).join('')}</div>
        <form class="range" id="cmp-form"${a.compare === 'custom' ? '' : ' hidden'}>
          <label for="c-from">비교 시작</label><input type="date" id="c-from" value="${esc(a.cfrom || '')}" max="${esc(today)}">
          <label for="c-to">끝</label><input type="date" id="c-to" value="${esc(a.cto || '')}" max="${esc(today)}">
          <button type="submit" class="btn btn-secondary btn-sm">비교</button>
        </form>
        ${cp ? `<span class="help">비교 기간 ${esc(dotDate(cp.from))} ~ ${esc(dotDate(cp.to))}${cp.partial ? ' · 일부만 수집됨' : ''}${cmpLenNote}</span>` : ''}</div>`}
      <p class="help">조회 기간은 화면에 보여 줄 범위일 뿐이에요. 통계 보존·삭제와는 상관없어요(날짜별 집계는 영구 보존).</p>
      ${collectNote(stats)}
      ${notesHtml(from, to)}
      <section class="tiles" aria-label="기간 합계">
        ${tile('일별 방문자 합계', 'visitorsDailySum', '명')}${tile('방문', 'visits', '회')}${tile('화면 조회', 'pageviews', '회')}${tile('항목 조회', 'itemViews', '회')}
      </section>
      <section class="card"><div class="card-head"><h2 class="card-title">${stats.days ? '일별' : '월별'} 추이</h2>${metricSeg(a.metric, 'ametric')}</div>
        ${stats.days ? '' : '<p class="help">400일보다 긴 기간은 달마다 묶어 보여 줘요. 날짜별 값은 일별 CSV로 받을 수 있어요.</p>'}
        <div id="an-chart"></div>${dailyTable(series)}</section>
      <div class="grid-2">
        <section class="card"><div class="card-head"><h2 class="card-title">요일별 하루 평균</h2><span class="card-sub">${esc(metricLabel[wdMetric])} · 요일마다 그 요일 날수로 나눈 값</span></div>
          <div class="rk">${noData ? '<p class="empty">데이터 없음</p>' : rankHtml(wdRows)}</div>
          <details class="table-view"><summary>표로 보기</summary><div class="table-scroll"><table class="tbl"><thead><tr><th>요일</th><th class="r">하루 평균</th><th class="r">합계</th><th class="r">날수</th></tr></thead><tbody>
            ${wdRows.rows.map(r => `<tr><td>${esc(r.label)}</td><td class="r">${fmtN(r.count)}${wdUnit[wdMetric]}</td><td class="r">${fmtN(r.total)}</td><td class="r">${fmtN(r.days)}</td></tr>`).join('')}
          </tbody></table></div></details></section>
        <section class="card"><div class="card-head"><h2 class="card-title">연도별 · 월별 합계</h2><span class="card-sub">방문자는 일별 방문자 합계</span></div>
          <h3 class="card-subhead">연도별</h3>${periodTable(stats.years, 'year')}
          <details class="table-view"><summary>월별 ${fmtN(stats.months.length)}개월 보기</summary>${periodTable(stats.months, 'month')}</details></section>
        <section class="card"><div class="card-head"><h2 class="card-title">메뉴별 화면 조회</h2>${C ? '<span class="card-sub">작은 글씨: 비교 기간 대비</span>' : ''}</div><div class="rk">${rankHtml(stats.pages, { compare: C })}</div></section>
        <section class="card"><div class="card-head"><h2 class="card-title">${a.period === 'all' ? '장기 인기 콘텐츠(전체 기간)' : '많이 본 내용 순위'}</h2><span class="card-sub">펼쳐 본 횟수 · 상위 20개</span></div><div class="rk">${rankHtml(items, { limit: 20, kindLabels: stats.kindLabels, compare: C })}</div></section>
        ${a.period === 'all' ? '' : `<section class="card"><div class="card-head"><h2 class="card-title">급상승 콘텐츠</h2><span class="card-sub">${cp ? esc(compareName(a)) + ' 대비' : '비교 기간을 고르면 보여요'}</span></div>${trendHtml(stats)}</section>`}
        <section class="card"><div class="card-head"><h2 class="card-title">선택한 지역(교육청)</h2><span class="card-sub">사이트에서 고른 지역 · 접속 위치 아님 · 화면 조회 기준</span></div><div class="rk">${rankHtml(stats.regions, { compare: C })}</div></section>
        ${kinds.map(k => `<section class="card"><div class="card-head"><h2 class="card-title">${esc(stats.kindLabels[k] || k)}</h2><span class="card-sub">펼쳐 본 횟수</span></div><div class="rk">${rankHtml(stats.items[k], { compare: C })}</div></section>`).join('')}
        <section class="card"><div class="card-head"><h2 class="card-title">기기</h2><span class="card-sub">방문 비율</span></div><div class="rk">${rankHtml(devRows, { percent: true, total: devTotal, compare: C })}</div>${devTable}</section>
        <section class="card"><div class="card-head"><h2 class="card-title">유입 경로</h2><span class="card-sub">방문 기준 · 주소 대신 범주만</span></div><div class="rk">${rankHtml(stats.referrers, { compare: C })}</div></section>
      </div>
      <h2 class="section-title">검색 · 도움 연결 · 공지 반응</h2>
      ${eventsHtml(stats, C)}
      <section class="card"><div class="card-head"><h2 class="card-title">지표 기준</h2></div>
        <dl class="kv">
          <dt>방문자</dt><dd>그날(한국 시간) 처음 사이트를 연 기기 수. 기기에 ‘마지막 방문 날짜’만 남겨 판단하고, 기기를 알아보는 값은 만들지 않아요. 여러 날을 더한 값은 ‘일별 방문자 합계’로, 기간 전체의 순 방문자 수가 아니에요.</dd>
          <dt>방문</dt><dd>브라우저 탭에서 사이트를 연 횟수(같은 탭에서 새로고침하면 다시 세지 않아요).</dd>
          <dt>화면 조회</dt><dd>홈·대응 절차·상황별 도움·회복·보호·지원 찾기 화면과 지역 선택 첫 화면을 본 횟수. 지역을 바꿔도 1회로 세요.</dd>
          <dt>항목 조회</dt><dd>제도·비교표·상황·지원 유형·대응 단계를 펼쳐 본 횟수(공유 주소의 benefit·compare·situ·type·step 값 기준).</dd>
          <dt>선택한 지역</dt><dd>이용자가 사이트에서 고른 교육청. 실제 접속 위치가 아니에요.</dd>
          <dt>비교</dt><dd>이전 기간은 바로 앞의 같은 길이 기간, 전년 같은 기간은 1년 전 같은 날짜예요. 비교 기간 값도 5회 미만이면 숨겨요.</dd>
          <dt>제외</dt><dd>검색 로봇, 다른 사이트에서 보낸 요청, ‘추적 안 함(GPC·DNT)’을 켠 브라우저는 세지 않아요.</dd>
          <dt>보존</dt><dd>날짜별 집계는 영구 보존해요(자동 삭제 없음). 월별·연도별 값은 날짜별 집계에서 계산해요.</dd>
          <dt>검색</dt><dd>입력이 1.5초 멈췄을 때 한 번, 같은 검색어를 이어서 다시 세지 않아요. 검색어 자체는 브라우저 밖으로 나가지 않아요.</dd>
          <dt>도움 연결</dt><dd>신청·상담·안내·교육청·출처·의견 링크와 전화 버튼을 누른 횟수. 112는 따로 세요. 주소·번호는 저장하지 않아요.</dd>
          <dt>시간대</dt><dd>방문(탭 세션)이 시작된 시각. 요일과 겹친 표는 만들지 않아요.</dd>
        </dl>
      </section>
      <section class="card"><div class="card-head"><h2 class="card-title">상세 이용 분석으로 새로 세는 지표</h2><span class="card-sub">${stats.events && stats.events.since ? esc(dotDate(stats.events.since)) + '부터 수집' : '아직 수집 전 · 운영자가 켠 날부터'}</span></div>
        <div class="table-wrap"><table class="tbl unsupported stack"><thead><tr><th scope="col">지표</th><th scope="col">세는 방법</th></tr></thead><tbody>
        ${EVENT_METRICS.map(([k, v]) => `<tr><td>${esc(k)}</td><td><span class="badge ${stats.events && stats.events.since ? 'st-live' : 'st-scheduled'}">${stats.events && stats.events.since ? '수집 중' : '켜기 전'}</span> ${esc(v)}</td></tr>`).join('')}
        </tbody></table></div>
      </section>
      <section class="card"><div class="card-head"><h2 class="card-title">더 모으면 볼 수 있는 지표</h2><span class="card-sub">지금은 모으지 않아요 · 모으려면 운영자 승인과 공개 안내 문구 수정이 먼저예요</span></div>
        <div class="table-wrap"><table class="tbl unsupported stack"><thead><tr><th scope="col">지표</th><th scope="col">상태 · 설명</th></tr></thead><tbody>
        ${NEED_COLLECT.map(([k, v]) => `<tr><td>${esc(k)}</td><td><span class="badge st-scheduled">추가 수집 필요</span> ${esc(v)}</td></tr>`).join('')}
        </tbody></table></div>
      </section>
      <section class="card"><div class="card-head"><h2 class="card-title">지원하지 않는 지표</h2><span class="card-sub">개인정보를 모으지 않는 설계라 일부러 빼 둔 것들이에요</span></div>
        <div class="table-wrap"><table class="tbl unsupported stack"><thead><tr><th scope="col">지표</th><th scope="col">상태 · 이유</th></tr></thead><tbody>
        ${UNSUPPORTED.map(([k, v]) => `<tr><td>${esc(k)}</td><td><span class="badge st-draft">미지원</span> ${esc(v)}</td></tr>`).join('')}
        </tbody></table></div>
      </section>
    </div>`;
    applyBars(main);
    const draw = () => { const host = $('#an-chart'); if (host) trendChart(host, series, a.metric); };
    draw();
    onResize(draw);
    const reload = () => pageAnalytics(main).catch(err => toast(err.message, true));
    main.onclick = async e => {
      const p = e.target.closest('[data-period]');
      if (p) {
        const v = p.dataset.period;
        $$('[data-period]', main).forEach(x => x.setAttribute('aria-pressed', String(x === p)));
        if (v === 'custom') { a.period = 'custom'; a.from = from; a.to = to; $('#range-form').hidden = false; $('#year-pick').hidden = true; $('#month-pick').hidden = true; $('#r-from').focus(); return; }
        a.period = v;
        if (v === 'year' && !a.year) a.year = today.slice(0, 4);
        if (v === 'month' && !a.month) a.month = today.slice(0, 7);
        reload();
        return;
      }
      const c = e.target.closest('[data-compare]');
      if (c) {
        if (c.dataset.compare === 'custom') {
          $$('[data-compare]', main).forEach(x => x.setAttribute('aria-pressed', String(x === c)));
          const f = $('#cmp-form'); f.hidden = false;
          if (!$('#c-from').value) { const e2 = equivPrev('custom', from, to); $('#c-from').value = e2.from; $('#c-to').value = e2.to; }
          $('#c-from').focus();
          return;
        }
        a.compare = c.dataset.compare; reload(); return;
      }
      const m = e.target.closest('[data-ametric]');
      if (m) { a.metric = m.dataset.ametric; $$('[data-ametric]', main).forEach(x => x.setAttribute('aria-pressed', String(x === m))); draw(); return; }
      const act = e.target.closest('[data-act]');
      if (!act) return;
      const name = `${from}_${to}`;
      try {
        if (act.dataset.act === 'csv-daily') {
          const full = stats.days ? stats : await loadStats(rg.all ? { range: 'all', daily: '1' } : { from, to, daily: '1' });
          downloadCsv(`teacher-care-daily_${name}.csv`, dailyCsv(full));
        }
        if (act.dataset.act === 'csv-monthly') downloadCsv(`teacher-care-monthly_${name}.csv`, periodCsv(stats, 'month'));
        if (act.dataset.act === 'csv-yearly') downloadCsv(`teacher-care-yearly_${name}.csv`, periodCsv(stats, 'year'));
        if (act.dataset.act === 'csv-rank') downloadCsv(`teacher-care-items_${name}.csv`, rankCsv(stats));
        if (act.dataset.act === 'csv-events') downloadCsv(`teacher-care-events_${name}.csv`, eventsCsv(stats));
      } catch (err) { if (err.status !== 401) toast(err.message, true); }
    };
    $('#r-year').addEventListener('change', e => { a.year = e.target.value; reload(); });
    $('#r-month').addEventListener('change', e => { a.month = e.target.value; reload(); });
    const cmpForm = $('#cmp-form');
    if (cmpForm) cmpForm.addEventListener('submit', e => {
      e.preventDefault();
      const f = $('#c-from').value; const t = $('#c-to').value;
      if (!f || !t || f > t || t > today) { toast('비교 기간의 시작이 끝보다 늦지 않게, 오늘까지로 골라 주세요.', true); return; }
      a.compare = 'custom'; a.cfrom = f; a.cto = t;
      reload();
    });
    $('#range-form').addEventListener('submit', e => {
      e.preventDefault();
      const f = $('#r-from').value; const t = $('#r-to').value;
      if (!f || !t || f > t) { toast('시작 날짜가 끝 날짜보다 늦지 않게 골라 주세요.', true); return; }
      a.period = 'custom'; a.from = f; a.to = t;
      reload();
    });
  }

  // ── CSV(엑셀에서 한글이 깨지지 않게 BOM). 화면과 같은 보호 기준(5회 미만 숨김·일별 방문자 합계 표기) ──
  function csvCell(v) {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // 수식으로 실행되지 않게
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  const csv = rows => '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  function csvFoot(rows, stats) {
    rows.push([]);
    rows.push(['기간(KST)', `${stats.from} ~ ${stats.to}`]);
    rows.push(['수집 시작일', stats.since || '없음']);
    rows.push(['내려받은 시각(KST)', fmtKst(new Date().toISOString())]);
    rows.push(['보존', '날짜별 집계 영구 보존(자동 삭제 없음)']);
  }
  function dailyCsv(stats) {
    const rows = [['날짜(KST)', '방문자(그날 처음 온 기기)', '방문(탭 세션)', '화면 조회', '항목 조회', '비고']];
    stats.days.forEach(d => rows.push([d.date, d.visitors, d.visits, d.pageviews, d.itemViews, d.visitors == null ? '데이터 없음(수집 시작 전)' : '']));
    rows.push([]);
    rows.push(['기간 합계', stats.totals.visitorsDailySum, stats.totals.visits, stats.totals.pageviews, stats.totals.itemViews, '방문자는 일별 방문자 합계(중복 제거 아님)']);
    csvFoot(rows, stats);
    return csv(rows);
  }
  function periodCsv(stats, kind) {
    const list = kind === 'year' ? stats.years : stats.months;
    const rows = [[kind === 'year' ? '연도' : '월(KST)', '일별 방문자 합계(중복 제거 아님)', '방문(탭 세션)', '화면 조회', '항목 조회', '비고']];
    list.forEach(r => rows.push([kind === 'year' ? r.year : r.month, r.visitors, r.visits, r.pageviews, r.itemViews, r.visitors == null ? '데이터 없음(수집 시작 전)' : r.partial ? '일부 기간' : '']));
    csvFoot(rows, stats);
    return csv(rows);
  }
  function rankCsv(stats) {
    const C = stats.compare && stats.compare.hasData;
    const rows = [['구분', '항목', '건수', ...(C ? ['비교 기간 건수', '변화'] : []), '비고']];
    const add = (group, data, note) => {
      data.rows.forEach(r => rows.push([group, r.label, r.count, ...(C ? [r.prevSmall ? '5회 미만' : r.prev, r.prevSmall ? '' : r.prev == null ? '' : r.count - r.prev] : []), note || '']));
      if (data.hidden && data.hidden.items) rows.push([group, `5회 미만${data.hidden.complement ? ' 등' : ''} ${data.hidden.items}개 항목(이름 숨김)`, data.hidden.count, ...(C ? ['', ''] : []), data.hidden.complement ? '소수 이용 보호(보완 숨김 포함)' : '소수 이용 보호']);
    };
    add('메뉴(화면 조회)', stats.pages);
    add('선택한 지역(화면 조회)', stats.regions, '사이트에서 고른 지역 · 접속 위치 아님');
    Object.keys(stats.items).forEach(k => add(stats.kindLabels[k] + '(펼친 횟수)', stats.items[k]));
    Object.entries(stats.devices.visits).forEach(([k, v]) => rows.push(['기기(방문)', stats.devices.labels[k] || k, v, ...(C ? [(stats.devices.prevVisits || {})[k] || 0, v - ((stats.devices.prevVisits || {})[k] || 0)] : []), '']));
    Object.entries(stats.devices.visitors).forEach(([k, v]) => rows.push(['기기(방문자 · 일별 합계)', stats.devices.labels[k] || k, v, ...(C ? ['', ''] : []), '']));
    add('유입 경로(방문)', stats.referrers);
    if (stats.trending) stats.trending.rows.forEach(r => rows.push(['급상승 콘텐츠', `[${stats.kindLabels[r.kind] || r.kind}] ${r.label}`, r.count, r.prevSmall ? '5회 미만' : r.prev, `+${r.gain}${r.rate == null ? '' : ` (+${r.rate}%)`}`, `이번 기간 ${stats.trending.min}회 이상 · ${stats.trending.gain}회 이상 증가`]));
    if (C) rows.push(['비교 기간(KST)', `${stats.compare.from} ~ ${stats.compare.to}${stats.compare.partial ? ' (일부만 수집)' : ''}`]);
    csvFoot(rows, stats);
    return csv(rows);
  }
  // 형식 2 이벤트 CSV: 화면과 같은 숨김(5회 미만 ‘5회 미만’, 필터는 7일 이상·5 단위 내림)
  function eventsCsv(stats) {
    const ev = stats.events;
    const rows = [['구분', '항목', '건수', '비고']];
    if (!ev || !ev.since || ev.since > stats.to) {
      rows.push(['상세 이용 분석', '데이터 없음', '', ev && ev.since ? `${ev.since}부터 수집` : '아직 수집 전']);
      csvFoot(rows, stats); return csv(rows);
    }
    const m = v => (v == null ? '5회 미만' : v);
    const add = (group, data, note) => {
      data.rows.forEach(r => rows.push([group, r.label, r.count, note || '']));
      if (data.hidden && data.hidden.items) rows.push([group, `5회 미만${data.hidden.complement ? ' 등' : ''} ${data.hidden.items}개(이름 숨김)`, data.hidden.count == null ? '' : data.hidden.count, '소수 이용 보호']);
    };
    ev.hours.rows.forEach(r => rows.push(['시간대별 방문', `${Number(r.id)}시`, r.count == null ? (r.small ? '5회 미만' : 0) : r.count, '한국 시간']));
    rows.push(['검색', '전체', m(ev.search.total), '검색어 없음']);
    rows.push(['검색', '결과 없음', m(ev.search.none), ev.search.noneRate != null ? `${ev.search.noneRate}%` : '']);
    add('검색창별', ev.search.byBox);
    add('결과 없음(검색창별)', ev.search.noneByBox);
    if (ev.filters.available) add('상황 조건 필터', { rows: ev.filters.rows, hidden: { items: ev.filters.hidden.items, count: null, complement: ev.filters.hidden.complement } }, `${ev.filters.round} 단위 내림`);
    else rows.push(['상황 조건 필터', '표시 안 함', '', `${ev.filters.minDays}일 이상 기간에서만`]);
    rows.push(['도움 연결', '합계', m(ev.outbound.total), '실제 신청·통화 여부 아님']);
    add('도움 연결(종류)', ev.outbound.byType);
    add('도움 연결(선택 지역)', ev.outbound.byRegion, '종류와 따로 셈');
    rows.push(['인쇄', '합계', m(ev.ux.print), '']);
    rows.push(['링크 복사', '합계', m(ev.ux.share), '']);
    add('인쇄·링크 복사(화면별)', ev.ux.rows);
    ev.notices.rows.forEach(r => {
      const n = (S.notices || []).find(x => x.id === r.id);
      const t = n ? n.title : r.id;
      rows.push(['공지 첫 화면 노출', t, m(r.show), '']); rows.push(['공지 닫기', t, m(r.closes), '7일간·다시 보지 않기 포함']);
      rows.push(['공지 다시 보지 않기', t, m(r.never), '']); rows.push(['공지 목록에서 다시 봄', t, m(r.reopen), '']);
    });
    rows.push(['상세 이용 분석 수집 시작', ev.since]);
    csvFoot(rows, stats);
    return csv(rows);
  }
  function downloadBlob(name, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function downloadCsv(name, text) {
    downloadBlob(name, new Blob([text], { type: 'text/csv;charset=utf-8' }));
    toast(name + ' 파일을 내려받았어요.');
  }

  // ───────────────────────── 공지 목록 ─────────────────────────
  const TABS = [
    ['active', '전체', n => n.status !== 'archived'],
    ['live', '게시 중', n => n.state === 'live' || n.state === 'expired-listed'],
    ['scheduled', '예약', n => n.state === 'scheduled'],
    ['draft', '임시 저장', n => n.state === 'draft'],
    ['stopped', '중지·종료', n => ['paused', 'ended', 'expired'].includes(n.state)],
    ['archived', '보관함', n => n.status === 'archived']
  ];
  function periodText(n) {
    const s = n.startAt ? fmtKst(n.startAt) : (n.status === 'draft' ? '게시할 때 정해요' : '–');
    const e = n.endAt ? fmtKst(n.endAt) : '직접 종료할 때까지';
    return `${esc(s)}<br><span class="muted small">~ ${esc(e)}</span>`;
  }

  async function pageNotices(main) {
    main.innerHTML = '<div class="page"><p class="boot">불러오는 중…</p></div>';
    const j = await api('/api/notices');
    S.notices = j.notices;
    const list = j.notices;
    const pop = currentPopup(list);
    const render = () => {
      const tab = TABS.find(t => t[0] === S.listTab) || TABS[0];
      const rows = list.filter(tab[2]);
      main.innerHTML = `<div class="page">
        <div class="page-head">
          <div><h1 class="page-title">공지 관리</h1><p class="page-meta">게시·수정·중지는 저장 후 1분 안에 공개 사이트에 반영돼요(재배포 없음) · 시간은 한국 시간(KST)</p></div>
          <div class="page-actions"><a class="btn btn-primary" href="#/notices/new">새 공지 쓰기</a></div>
        </div>
        <div class="box box-info now-popup"><strong>지금 첫 화면 팝업으로 뜨는 공지</strong> ${pop ? `<a href="#/notices/${encodeURIComponent(pop.id)}">${esc(pop.title)}</a>` : '<span>없음</span>'}
          <span class="help">팝업은 한 번에 하나만 떠요. 게시 중인 팝업 공지가 여럿이면 우선순위가 높은 것, 같으면 최근에 게시를 시작한 것이 떠요. 나머지는 하단 ‘공지사항’에서 읽을 수 있어요.</span></div>
        <div class="tabs" role="group" aria-label="상태로 거르기">${TABS.map(t => `<button type="button" data-tab="${t[0]}" aria-pressed="${t[0] === tab[0]}">${t[1]}<span class="cnt">${list.filter(t[2]).length}</span></button>`).join('')}</div>
        <div class="card">
          ${rows.length ? `<div class="table-scroll"><table class="tbl stack"><thead><tr><th scope="col">제목</th><th scope="col">유형</th><th scope="col">상태</th><th scope="col">게시 기간(KST)</th><th scope="col">마지막 수정</th></tr></thead><tbody>
            ${rows.map(n => `<tr class="is-click" data-id="${esc(n.id)}">
              <td class="t-title"><a href="#/notices/${encodeURIComponent(n.id)}">${esc(n.title || '(제목 없음)')}</a>${n.style === 'letter' ? ' <span class="tag">편지형</span>' : ''}</td>
              <td data-l="유형">${esc(TYPE_LABEL[n.type] || n.type)}</td>
              <td data-l="상태">${badge(n.state)}</td>
              <td data-l="기간">${periodText(n)}</td>
              <td data-l="수정" class="small">${esc(fmtKst(n.updatedAt))}</td></tr>`).join('')}
          </tbody></table></div>` : `<p class="empty">${tab[0] === 'archived' ? '보관함이 비어 있어요.' : '이 상태의 공지가 없어요.'}</p>`}
        </div>
        ${S.listTab === 'archived' ? '<p class="help">보관함의 공지는 공개되지 않아요. 열어서 되돌리거나 영구 삭제할 수 있어요.</p>' : ''}
      </div>`;
    };
    render();
    main.onclick = e => {
      const t = e.target.closest('[data-tab]');
      if (t) { S.listTab = t.dataset.tab; render(); const b = $(`[data-tab="${S.listTab}"]`, main); if (b) b.focus(); return; }
      const row = e.target.closest('tr[data-id]');
      if (row && !e.target.closest('a')) location.hash = '#/notices/' + encodeURIComponent(row.dataset.id);
    };
  }

  // ───────────────────────── 공지 편집 ─────────────────────────
  const LIMITS = { title: 60, body: 3000, author: 40, linkLabel: 24, memo: 200 };
  const EMPTY = { type: 'popup', style: 'plain', title: '', body: '', author: '', image: '', link: null, startAt: null, endAt: null, keepInList: false, priority: 0, memo: '' };

  function formFrom(n) {
    return {
      type: n.type || 'popup', style: n.style || 'plain', title: n.title || '', body: n.body || '', author: n.author || '', image: n.image || '',
      linkLabel: (n.link && n.link.label) || '', linkUrl: (n.link && n.link.url) || '',
      start: isoToInput(n.startAt), end: isoToInput(n.endAt), keepInList: !!n.keepInList, priority: Number(n.priority) || 0, memo: n.memo || ''
    };
  }
  function payloadOf(f) {
    const link = f.linkLabel.trim() || f.linkUrl.trim() ? { label: f.linkLabel.trim(), url: f.linkUrl.trim() } : null;
    return {
      type: f.type, style: f.style, title: f.title, body: f.body, author: f.author, image: f.image, link,
      startAt: inputToIso(f.start), endAt: inputToIso(f.end), keepInList: f.keepInList, priority: f.priority, memo: f.memo
    };
  }

  async function pageEditor(main, id) {
    main.innerHTML = '<div class="page"><p class="boot">불러오는 중…</p></div>';
    let notice = null; let log = [];
    if (id) {
      const j = await api('/api/notices?id=' + encodeURIComponent(id));
      notice = j.notice; log = j.log || [];
    }
    if (!S.notices) { try { S.notices = (await api('/api/notices')).notices; } catch (e) { S.notices = []; } }
    const f = formFrom(notice || EMPTY);
    const baseline = JSON.stringify(payloadOf(f));
    const ro = notice && notice.status === 'archived';
    const ed = {
      notice, f, ro, leaving: false,
      dirty: () => !ro && JSON.stringify(payloadOf(readForm())) !== ed.baseline,
      baseline, cleanup: null
    };
    S.ed = ed;
    window.addEventListener('beforeunload', beforeUnload);

    const st = notice ? notice.state : 'draft';
    const opt = (name, value, cur, title, sub, extra) => `<label class="choice"><input type="radio" name="${name}" value="${value}"${cur === value ? ' checked' : ''}${ro ? ' disabled' : ''}>${extra || ''}<span><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
    const dis = ro ? ' disabled' : '';
    main.innerHTML = `<div class="page">
      <div><a class="back" href="#/notices">← 공지 목록</a></div>
      <div class="page-head">
        <div><h1 class="page-title">${notice ? '공지 수정' : '새 공지'}</h1>
          <p class="page-meta">${notice ? `${badge(st)} · 마지막 수정 ${esc(fmtKst(notice.updatedAt))} · 수정 번호 ${notice.rev}` : '임시 저장하기 전에는 어디에도 저장되지 않아요'}</p></div>
      </div>
      ${ro ? '<div class="box box-caution">보관함에 있는 공지예요. 고치려면 먼저 ‘되돌리기’로 임시 저장 상태로 옮겨 주세요.</div>' : ''}
      ${notice && notice.status === 'published' ? '<div class="box box-info">게시 상태의 공지예요. 고친 내용을 저장하면 1분 안에 공개 사이트에 반영돼요. 같은 공지라서 이미 닫은 분께 다시 뜨지는 않아요(다시 보여 주려면 ‘복제’해 새 공지로 게시해 주세요).</div>' : ''}
      <div class="editor">
        <form class="form" id="nf" novalidate>
          <ul class="errors" id="nf-err" hidden></ul>
          <fieldset class="fs"><legend>내용</legend>
            <div class="field"><label for="f-title">제목<span class="req" aria-hidden="true">*</span></label>
              <input class="input" id="f-title" name="title" maxlength="${LIMITS.title + 20}" value="${esc(f.title)}"${dis} aria-describedby="c-title">
              <span class="count" id="c-title"></span></div>
            <div class="field"><label for="f-body">본문<span class="req" aria-hidden="true">*</span></label>
              <textarea class="textarea" id="f-body" name="body"${dis} aria-describedby="h-body c-body">${esc(f.body)}</textarea>
              <span class="count" id="c-body"></span>
              <p class="help" id="h-body">빈 줄로 문단을 나눠요. <code>**굵게**</code> 로 굵은 글씨, 문단 앞에 <code>&gt; </code>를 붙이면 옅은 청록 상자로 강조돼요. HTML·스크립트는 글자 그대로 보여요.</p></div>
            <div class="field"><label for="f-author">작성자 표기(서명)</label>
              <textarea class="textarea textarea-sign" id="f-author" name="author" rows="2" maxlength="${LIMITS.author + 10}" placeholder="예: 선생님의 곁에.&#10;진진쌤 드림."${dis} aria-describedby="h-author c-author">${esc(f.author)}</textarea>
              <span class="count" id="c-author"></span>
              <p class="help" id="h-author">줄을 바꾸면 서명도 그대로 줄을 나눠 보여요(최대 3줄).</p></div>
          </fieldset>
          <fieldset class="fs"><legend>모양</legend>
            <div class="field"><span class="field-label" id="l-style">형식</span>
              <div class="choices" role="radiogroup" aria-labelledby="l-style">
                ${opt('style', 'plain', f.style, '일반형', '‘공지사항’ 표시와 게시 날짜')}
                ${opt('style', 'letter', f.style, '편지형', '‘제작자의 편지’ 표시, 넓은 줄 간격, 오른쪽 서명')}
              </div></div>
            <div class="field"><span class="field-label" id="l-image">삽화(선택)</span>
              <div class="choices" role="radiogroup" aria-labelledby="l-image">
                ${opt('image', '', f.image, '없음', '')}
                ${opt('image', 'tea', f.image, '찻잔과 새싹', '96×72 · 사이트 색', '<img src="assets/notice/tea.svg" alt="" width="48" height="36">')}
              </div></div>
            <div class="field"><span class="field-label">링크 버튼(선택)</span>
              <div class="row-2">
                <div class="field"><label for="f-ll" class="small">버튼 글자</label><input class="input" id="f-ll" name="linkLabel" maxlength="${LIMITS.linkLabel + 10}" value="${esc(f.linkLabel)}" placeholder="예: 회복·보호 제도 보기"${dis}></div>
                <div class="field"><label for="f-lu" class="small">주소</label><input class="input" id="f-lu" name="linkUrl" maxlength="500" value="${esc(f.linkUrl)}" placeholder="?page=care 또는 https://…go.kr/…" inputmode="url" spellcheck="false"${dis}></div>
              </div>
              <p class="help">사이트 안 공유 주소(<code>?</code>로 시작) 또는 https 주소 가운데 정부·교육청(go.kr), 공공기관(or.kr), 학교·대학 주소, 제작자 블로그·설문(blog.naver.com, forms.gle, docs.google.com)만 쓸 수 있어요.</p></div>
          </fieldset>
          <fieldset class="fs"><legend>게시 방식</legend>
            <div class="field"><span class="field-label" id="l-type">보여 주는 곳</span>
              <div class="choices" role="radiogroup" aria-labelledby="l-type">
                ${opt('type', 'popup', f.type, '첫 화면 팝업 + 공지사항 목록', '홈에 처음 들어올 때 한 번 떠요')}
                ${opt('type', 'general', f.type, '공지사항 목록만', '하단 ‘공지사항’에서만 읽어요')}
              </div></div>
            <div class="row-2">
              <div class="field"><label for="f-start">게시 시작(KST)</label>
                <div class="dt"><input class="input" type="datetime-local" id="f-start" name="start" value="${esc(f.start)}"${dis}><button type="button" class="btn btn-ghost btn-sm" data-clear="f-start"${dis}>비우기</button></div>
                <p class="help">비우면 ‘게시’를 누른 때부터. 미래 시각이면 예약 게시돼요.</p></div>
              <div class="field"><label for="f-end">게시 종료(KST)</label>
                <div class="dt"><input class="input" type="datetime-local" id="f-end" name="end" value="${esc(f.end)}"${dis}><button type="button" class="btn btn-ghost btn-sm" data-clear="f-end"${dis}>비우기</button></div>
                <p class="help">비우면 직접 종료할 때까지 게시해요.</p></div>
            </div>
            <p class="help" id="kst-note">시간은 이 컴퓨터의 시간대와 상관없이 한국 시간(KST)으로 적어요. <span id="kst-preview"></span></p>
            <label class="check"><input type="checkbox" id="f-keep" name="keepInList"${f.keepInList ? ' checked' : ''}${dis}><span>게시 종료 일시가 지나도 하단 ‘공지사항’ 목록에 남겨 두기<br><small class="muted">자동 팝업은 멈추고 목록에서만 다시 읽을 수 있어요. ‘종료’ 버튼으로 끝내면 목록에서도 빠져요.</small></span></label>
            <div class="field"><label for="f-pri">우선순위</label>
              <select class="select" id="f-pri" name="priority"${dis}>${Array.from({ length: 10 }, (_, i) => `<option value="${i}"${f.priority === i ? ' selected' : ''}>${i}${i === 0 ? ' (기본)' : i === 9 ? ' (가장 먼저)' : ''}</option>`).join('')}</select>
              <p class="help">팝업 공지가 여럿 게시 중이면 숫자가 큰 공지 하나만 자동으로 떠요. 목록 순서도 이 순서예요.</p></div>
          </fieldset>
          <fieldset class="fs"><legend>운영 메모</legend>
            <div class="field"><label for="f-memo" class="sr">운영 메모</label>
              <input class="input" id="f-memo" name="memo" maxlength="${LIMITS.memo + 20}" value="${esc(f.memo)}" placeholder="공개되지 않아요(예: 게시 이유, 확인할 일)"${dis} aria-describedby="c-memo">
              <span class="count" id="c-memo"></span></div>
          </fieldset>
          <div class="actionbar" id="actionbar"></div>
        </form>
        <aside class="preview-col" aria-label="미리보기">
          <div class="preview-tools">
            <div class="seg" role="group" aria-label="화면 크기">${[['pc', 'PC'], ['mobile', '모바일']].map(([k, l]) => `<button type="button" data-device="${k}" aria-pressed="${S.pv.device === k}">${l}</button>`).join('')}</div>
            <div class="seg" role="group" aria-label="여는 방식">${[['auto', '첫 화면 팝업'], ['manual', '공지사항에서 열기']].map(([k, l]) => `<button type="button" data-pmode="${k}" aria-pressed="${S.pv.mode === k}">${l}</button>`).join('')}</div>
          </div>
          <div class="preview-stage" id="pv-stage"><iframe id="pv-frame" title="공지 창 미리보기" src="preview.html" sandbox="allow-scripts allow-same-origin" loading="eager" tabindex="-1"></iframe></div>
          <p class="preview-cap">공개 사이트와 같은 파일(notice.js·notice.css)로 그려요. 미리보기의 버튼은 눌러도 저장되지 않아요. 바탕 화면은 자리만 흉내 낸 그림이에요.</p>
        </aside>
      </div>
      ${notice ? `<section class="card"><div class="card-head"><h2 class="card-title">변경 이력</h2><span class="card-sub">최근 100건 · 한국 시간</span></div>
        ${log.length ? `<ol class="history">${log.map(l => `<li><time datetime="${esc(l.at)}">${esc(fmtKst(l.at))}</time><span>${esc(LOG_LABEL[l.action] || l.action)}${l.startAt !== undefined && l.action === 'publish' ? ` · 기간 ${esc(l.startAt ? fmtKst(l.startAt) : '즉시')} ~ ${esc(l.endAt ? fmtKst(l.endAt) : '직접 종료')}` : ''}${l.note ? ' · ' + esc(l.note) : ''} <span class="muted">— ${esc(l.title || '')}</span></span></li>`).join('')}</ol>` : '<p class="empty">이력이 없어요.</p>'}
      </section>` : ''}
    </div>`;

    function readForm() {
      const fm = $('#nf');
      if (!fm) return f;
      const v = name => { const el = fm.elements[name]; return el ? el.value : ''; };
      const r = name => { const el = fm.querySelector(`input[name="${name}"]:checked`); return el ? el.value : ''; };
      return {
        type: r('type') || 'popup', style: r('style') || 'plain', title: v('title'), body: v('body'), author: v('author'), image: r('image'),
        linkLabel: v('linkLabel'), linkUrl: v('linkUrl'), start: v('start'), end: v('end'),
        keepInList: !!(fm.elements.keepInList && fm.elements.keepInList.checked), priority: Number(v('priority')) || 0, memo: v('memo')
      };
    }

    // 글자 수 · KST 안내 · 저장 상태
    function counts() {
      const cur = readForm();
      [['title', 'c-title'], ['body', 'c-body'], ['author', 'c-author'], ['memo', 'c-memo']].forEach(([k, cid]) => {
        const el = document.getElementById(cid);
        if (!el) return;
        const len = cur[k].trim().length; const max = LIMITS[k];
        el.textContent = `${len.toLocaleString('ko-KR')} / ${max.toLocaleString('ko-KR')}자`;
        el.classList.toggle('over', len > max);
      });
      const s = inputToIso(cur.start); const e = inputToIso(cur.end);
      const kp = $('#kst-preview');
      if (kp) kp.textContent = s || e ? `→ ${s ? fmtKst(s) : '게시한 때'}부터 ${e ? fmtKst(e) + '까지' : '직접 종료할 때까지'} 공개돼요.` : '';
      const state = $('.actionbar .state');
      if (state) { const d = ed.dirty(); state.textContent = d ? '저장하지 않은 변경이 있어요' : (notice ? '저장됨' : ''); state.classList.toggle('dirty', d); }
    }

    // 미리보기(같은 주소의 preview.html에 내용만 전달)
    // - allow-same-origin: Vercel 접속 보호 쿠키가 미리보기의 CSS·스크립트·그림 요청에도 붙어야 해서 필요해요
    //   (출처가 없는 틀이면 쿠키가 빠져 모두 Vercel 로그인으로 넘어가요)
    // - preview.html의 CSP가 그대로 막아 줘요: 스크립트는 같은 주소 파일만, 네트워크 연결·양식 전송 없음
    const frame = $('#pv-frame');
    let pvTimer = 0;
    function sendPreview() {
      clearTimeout(pvTimer);
      pvTimer = setTimeout(() => {
        const cur = payloadOf(readForm());
        const msg = { type: 'tc-preview', mode: S.pv.mode, notice: { ...cur, date: cur.startAt || new Date().toISOString() } };
        if (frame.contentWindow) frame.contentWindow.postMessage(msg, location.origin);
      }, 120);
    }
    function fitPreview() {
      const stage = $('#pv-stage');
      if (!stage) return;
      const mobile = S.pv.device === 'mobile';
      const Wd = mobile ? 390 : 1024; const Hd = mobile ? 760 : 720;
      const avail = stage.parentElement.clientWidth - (mobile ? 12 : 2);
      const maxH = Math.max(360, window.innerHeight - 220);
      const scale = Math.min(1, avail / Wd, maxH / Hd);
      frame.style.width = Wd + 'px';
      frame.style.height = Hd + 'px';
      frame.style.transform = `scale(${scale})`;
      stage.classList.toggle('is-mobile', mobile);
      stage.style.width = mobile ? Math.ceil(Wd * scale + 12) + 'px' : '100%';
      stage.style.height = Math.ceil(Hd * scale + (mobile ? 12 : 2)) + 'px';
    }
    function onMessage(e) {
      if (e.source !== frame.contentWindow || e.origin !== location.origin) return;
      if (e.data && e.data.type === 'tc-preview-ready') sendPreview();
    }
    window.addEventListener('message', onMessage);
    fitPreview();
    onResize(fitPreview);
    ed.cleanup = () => { window.removeEventListener('message', onMessage); window.removeEventListener('beforeunload', beforeUnload); };

    // 단추 줄(상태마다 할 수 있는 일)
    function actions() {
      const bar = $('#actionbar');
      const cur = payloadOf(readForm());
      const future = cur.startAt && Date.parse(cur.startAt) > Date.now();
      const pubLabel = future ? '예약 게시' : '게시하기';
      const b = (act, label, cls) => `<button type="button" class="btn ${cls || 'btn-secondary'}" data-ed="${act}">${label}</button>`;
      let left = ''; let right = '';
      if (!notice) { left = b('save', '임시 저장') ; right = b('publish', pubLabel, 'btn-primary'); }
      else if (notice.status === 'archived') { left = b('purge', '영구 삭제', 'btn-danger'); right = b('restore', '되돌리기(임시 저장으로)', 'btn-primary'); }
      else if (notice.status === 'draft') { left = b('archive', '보관', 'btn-danger') + b('duplicate', '복제'); right = b('save', '임시 저장') + b('publish', pubLabel, 'btn-primary'); }
      else if (notice.status === 'published') { left = b('archive', '보관', 'btn-danger') + b('duplicate', '복제') + b('end', '종료') + b('pause', st === 'scheduled' ? '예약 취소(중지)' : '게시 중지'); right = b('save', '저장', 'btn-primary'); }
      else { left = b('archive', '보관', 'btn-danger') + b('duplicate', '복제') + (notice.status === 'paused' ? b('end', '종료') : ''); right = b('save', '저장') + b('publish', future ? '다시 예약 게시' : '다시 게시', 'btn-primary'); }
      bar.innerHTML = `<div class="group">${left}</div><span class="state" aria-live="polite"></span><div class="group">${right}</div>`;
    }
    actions();
    counts();

    const fm = $('#nf');
    fm.addEventListener('input', e => {
      if (e.target.name === 'start') actions();
      counts();
      sendPreview();
    });
    fm.addEventListener('change', () => { counts(); sendPreview(); actions(); counts(); });
    fm.addEventListener('submit', e => e.preventDefault());
    main.onclick = async e => {
      const clr = e.target.closest('[data-clear]');
      if (clr) { const el = document.getElementById(clr.dataset.clear); el.value = ''; el.dispatchEvent(new Event('change', { bubbles: true })); el.focus(); return; }
      const dv = e.target.closest('[data-device]');
      if (dv) { S.pv.device = dv.dataset.device; $$('[data-device]', main).forEach(x => x.setAttribute('aria-pressed', String(x === dv))); fitPreview(); return; }
      const pm = e.target.closest('[data-pmode]');
      if (pm) { S.pv.mode = pm.dataset.pmode; $$('[data-pmode]', main).forEach(x => x.setAttribute('aria-pressed', String(x === pm))); sendPreview(); return; }
      const a = e.target.closest('[data-ed]');
      if (a) runAction(a.dataset.ed);
    };

    function showErrors(list) {
      const box = $('#nf-err');
      if (!list || !list.length) { box.hidden = true; box.innerHTML = ''; return; }
      box.innerHTML = list.map(x => `<li>${esc(x)}</li>`).join('');
      box.hidden = false;
      box.setAttribute('tabindex', '-1');
      box.focus();
    }
    function localProblems(cur, forPublish) {
      const p = [];
      if (cur.title.trim().length > LIMITS.title) p.push(`제목은 ${LIMITS.title}자 이내로 적어 주세요.`);
      if (cur.body.trim().length > LIMITS.body) p.push(`본문은 ${LIMITS.body}자 이내로 적어 주세요.`);
      if (cur.author.trim().length > LIMITS.author) p.push(`작성자 표기는 ${LIMITS.author}자 이내로 적어 주세요.`);
      if (cur.author.split('\n').filter(s => s.trim()).length > 3) p.push('작성자 표기는 3줄 이내로 적어 주세요.');
      if (forPublish && !cur.title.trim()) p.push('제목을 적어 주세요.');
      if (forPublish && !cur.body.trim()) p.push('본문을 적어 주세요.');
      const s = inputToIso(cur.start); const e2 = inputToIso(cur.end);
      if (cur.start && !s) p.push('게시 시작 일시 형식이 올바르지 않아요.');
      if (cur.end && !e2) p.push('게시 종료 일시 형식이 올바르지 않아요.');
      if (s && e2 && Date.parse(e2) <= Date.parse(s)) p.push('게시 종료 일시는 시작 일시보다 뒤여야 해요.');
      if (forPublish && e2 && Date.parse(e2) <= Date.now()) p.push('게시 종료 일시가 이미 지났어요.');
      return p;
    }

    async function runAction(act) {
      const cur = readForm();
      const data = payloadOf(cur);
      const title = data.title.trim() || '(제목 없음)';
      const liveOthers = (S.notices || []).filter(n => n.state === 'live' && n.type === 'popup' && (!notice || n.id !== notice.id));
      let ok = true; let body; let after = null; let doneMsg = '';
      showErrors(null);

      if (act === 'save') {
        const p = localProblems(cur, notice && notice.status === 'published');
        if (p.length) { showErrors(p); return; }
        if (!notice) { body = { action: 'create', data }; doneMsg = '임시 저장했어요. 아직 공개되지 않아요.'; }
        else {
          if (notice.status === 'published') ok = await confirmBox('게시 중인 공지를 고칠까요?', `<p>‘${esc(title)}’의 고친 내용이 1분 안에 공개 사이트에 반영돼요.</p><p class="muted">같은 공지라서 이미 닫은 분께 다시 뜨지 않아요.</p>`, '저장하고 반영');
          body = { action: 'update', id: notice.id, rev: notice.rev, data };
          doneMsg = notice.status === 'published' ? '저장했어요. 1분 안에 공개 사이트에 반영돼요.' : '저장했어요.';
        }
      } else if (act === 'publish') {
        const p = localProblems(cur, true);
        if (p.length) { showErrors(p); return; }
        const future = data.startAt && Date.parse(data.startAt) > Date.now();
        const when = future ? `<p><strong>${esc(fmtKst(data.startAt))}(한국 시간)</strong>부터 공개 사이트에 보여요.</p>` : '<p>저장하면 <strong>1분 안에</strong> 공개 사이트에 나타나요.</p>';
        const until = `<p>${data.endAt ? esc(fmtKst(data.endAt)) + '까지 게시해요' + (data.keepInList ? '(그 뒤에는 공지사항 목록에만 남아요).' : '.') : '직접 종료할 때까지 게시해요.'}</p>`;
        const how = data.type === 'popup' ? '<p>홈에 처음 들어오는 방문자에게 한 번 떠요. 닫으면 그 기기에서 7일(또는 ‘다시 보지 않기’를 고르면 계속) 다시 뜨지 않아요.</p>' : '<p>하단 ‘공지사항’ 목록에만 보여요.</p>';
        const clash = data.type === 'popup' && liveOthers.length ? `<p class="box box-caution">지금 게시 중인 팝업 공지 ${liveOthers.length}개(‘${esc(liveOthers[0].title)}’ 등)가 있어요. 팝업은 우선순위가 높은 공지 하나만 떠요.</p>` : '';
        ok = await confirmBox(future ? '예약 게시할까요?' : '지금 게시할까요?', `<p>‘${esc(title)}’</p>${when}${until}${how}${clash}`, future ? '예약 게시' : '게시하기');
        if (ok && !notice) {
          // 새 공지: 먼저 임시 저장한 뒤 게시해요. 게시가 실패하면 저장된 초안 화면으로 옮겨요(같은 공지가 두 번 생기지 않게)
          let created;
          try {
            created = (await api('/api/notices', { body: { action: 'create', data } })).notice;
            await api('/api/notices', { body: { action: 'publish', id: created.id, rev: created.rev } });
            toast(future ? `예약했어요. ${fmtKst(data.startAt)}부터 공개돼요.` : '게시했어요. 1분 안에 공개 사이트에 나타나요.');
          } catch (ex) {
            if (ex.status === 401) return;
            if (!created) { handleError(ex); return; }
            toast('임시 저장은 했지만 게시하지 못했어요: ' + ex.message, true);
          }
          S.notices = null;
          ed.leaving = true;
          location.hash = '#/notices/' + encodeURIComponent(created.id);
          return;
        }
        body = notice ? { action: 'publish', id: notice.id, rev: notice.rev, data } : null;
        doneMsg = future ? `예약했어요. ${fmtKst(data.startAt)}부터 공개돼요.` : '게시했어요. 1분 안에 공개 사이트에 나타나요.';
      } else if (act === 'pause') {
        ok = await confirmBox('게시를 중지할까요?', `<p>‘${esc(title)}’이(가) 1분 안에 공개 사이트에서 사라져요. 내용은 그대로 남고 다시 게시할 수 있어요.</p>${ed.dirty() ? '<p class="muted">저장하지 않은 고친 내용은 반영되지 않아요.</p>' : ''}`, '게시 중지');
        body = { action: 'pause', id: notice.id, rev: notice.rev };
        doneMsg = '게시를 중지했어요.';
      } else if (act === 'end') {
        ok = await confirmBox('게시를 종료할까요?', `<p>‘${esc(title)}’이(가) 1분 안에 공개 사이트에서 사라지고, 공지사항 목록에서도 빠져요.</p><p class="muted">종료한 공지도 나중에 다시 게시할 수 있어요.</p>`, '종료하기', true);
        body = { action: 'end', id: notice.id, rev: notice.rev };
        doneMsg = '게시를 종료했어요.';
      } else if (act === 'archive') {
        ok = await confirmBox('보관함으로 옮길까요?', `<p>‘${esc(title)}’을(를) 보관함으로 옮겨요.${notice.status === 'published' ? ' 게시 중이면 1분 안에 공개 사이트에서 사라져요.' : ''}</p><p class="muted">보관함에서 되돌리거나 영구 삭제할 수 있어요.</p>`, '보관하기', true);
        body = { action: 'archive', id: notice.id, rev: notice.rev };
        doneMsg = '보관함으로 옮겼어요.';
        after = '#/notices';
      } else if (act === 'restore') {
        body = { action: 'restore', id: notice.id, rev: notice.rev };
        doneMsg = '임시 저장 상태로 되돌렸어요.';
      } else if (act === 'purge') {
        ok = await confirmBox('영구 삭제할까요?', `<p>‘${esc(title)}’을(를) 저장소에서 지워요. <strong>되돌릴 수 없어요.</strong></p><p class="muted">변경 이력에는 삭제했다는 기록이 남아요.</p>`, '영구 삭제', true);
        body = { action: 'purge', id: notice.id, rev: notice.rev };
        doneMsg = '영구 삭제했어요.';
        after = '#/notices';
      } else if (act === 'duplicate') {
        if (ed.dirty()) ok = await confirmBox('저장하지 않은 내용이 있어요', '<p>복제는 마지막으로 저장한 내용으로 만들어요. 고친 내용은 사라져요. 계속할까요?</p>', '복제하기');
        body = { action: 'duplicate', id: notice.id };
        doneMsg = '복제했어요. 사본은 임시 저장 상태예요.';
      }
      if (!ok || !body) return;

      const btns = $$('#actionbar button');
      btns.forEach(x => { x.disabled = true; });
      try {
        const r = await api('/api/notices', { body });
        toast(doneMsg);
        S.notices = null;
        ed.leaving = true;
        if (after) location.hash = after;
        else if (r.notice) {
          const target = '#/notices/' + encodeURIComponent(r.notice.id);
          if (location.hash === target) route(); else location.hash = target;
        } else location.hash = '#/notices';
      } catch (ex) {
        handleError(ex);
        btns.forEach(x => { x.disabled = false; });
      }
    }

    function handleError(ex) {
      if (ex.status === 401) return;
      if (ex.status === 409) {
        showErrors([ex.message]);
        const box = $('#nf-err');
        box.insertAdjacentHTML('beforeend', '<li><button type="button" class="btn btn-secondary btn-sm" data-ed-reload>최신 내용 새로 불러오기(고친 내용은 사라져요)</button></li>');
        $('[data-ed-reload]', box).addEventListener('click', () => { ed.leaving = true; route(); });
        return;
      }
      const errs = ex.body && Array.isArray(ex.body.errors) ? ex.body.errors : [ex.message];
      showErrors(errs);
      toast('저장하지 못했어요. 위의 안내를 확인해 주세요.', true);
    }
  }

  // ───────────────────────── 데이터 관리 ─────────────────────────
  // 이용 통계 집계·공지·공지 이력은 영구 보존해요. 이 화면에는 지우는 단추가 없어요.
  const DATA_LOG_LABEL = { persist: '만료 시간 풀기', verify: '요약 검증', backup: '전체 백업 내려받기', restore: '통계 복원', 'restore-notices': '공지 복원' };
  const BACKUP_FORMAT = 'teacher-care-backup';

  // 키를 정렬한 JSON(백업 확인값 계산용 · 같은 내용이면 늘 같은 글자)
  function canonical(v) {
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function backupBody(doc) { const o = { ...doc }; delete o.integrity; return o; }
  function summarizeDays(days) {
    const t = { days: 0, fields: 0, visitorsDailySum: 0, visits: 0, pageviews: 0, itemViews: 0, first: null, last: null };
    for (const [d, f] of Object.entries(days || {})) {
      t.days++;
      const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
      if (!t.first || iso < t.first) t.first = iso;
      if (!t.last || iso > t.last) t.last = iso;
      for (const [k, v] of Object.entries(f || {})) {
        t.fields++;
        const n = Number(v) || 0;
        if (k.startsWith('uv|')) t.visitorsDailySum += n; else if (k.startsWith('ss|')) t.visits += n; else if (k.startsWith('pv|')) t.pageviews += n; else if (k.startsWith('it|')) t.itemViews += n;
      }
    }
    return t;
  }

  async function buildBackup(progress) {
    const meta = await api('/api/data', { body: { action: 'export-meta' } });
    const days = {};
    if (meta.since) {
      for (let f = meta.since; f <= meta.through; f = shiftDate(f, 366)) {
        const t = shiftDate(f, 365) < meta.through ? shiftDate(f, 365) : meta.through;
        progress(`날짜별 기록 받는 중 · ${dotDate(f)} ~ ${dotDate(t)}`);
        const r = await api('/api/data', { body: { action: 'export-days', from: f, to: t } });
        Object.assign(days, r.days);
      }
    }
    const sum = summarizeDays(days);
    const doc = {
      format: BACKUP_FORMAT, formatVersion: meta.formatVersion, statsSchema: meta.statsSchema, rollupVersion: meta.rollupVersion,
      namespace: meta.namespace, tz: meta.tz, since: meta.since, through: meta.through, createdAt: meta.createdAt,
      about: '선생님 곁에 운영 데이터 전체 백업. 날짜별 이용 통계 집계(개인 식별 정보 없음)와 공지·공지 이력. 공개 저장소·공개 주소에 올리지 마세요.',
      summary: { days: sum.days, fields: sum.fields, visitorsDailySum: sum.visitorsDailySum, visits: sum.visits, pageviews: sum.pageviews, itemViews: sum.itemViews, notices: meta.notices.items.length, log: meta.notices.log.length },
      stats: { days },
      notices: meta.notices
    };
    progress('확인값(SHA-256) 계산 중');
    doc.integrity = { algorithm: 'SHA-256', of: 'integrity 칸을 뺀 나머지를 키 순서대로 정렬한 JSON', sha256: await sha256Hex(canonical(backupBody(doc))) };
    return doc;
  }

  // 백업 파일 읽기·확인(복원 전에 꼭 거쳐요)
  const ARCHIVE_FORMAT = 'teacher-care-archive';
  // .json.gz(자동 백업 파일)는 브라우저 안에서 풀어요(파일은 서버로 올라가지 않아요)
  async function readMaybeGzip(file) {
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    if (head[0] !== 0x1f || head[1] !== 0x8b) return file.text();
    if (typeof DecompressionStream !== 'function') { const e = new Error('이 브라우저는 압축 파일(.gz)을 풀지 못해요. 최신 Chrome·Edge·Safari에서 열어 주세요.'); e.gz = true; throw e; }
    return new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  async function checkBackupFile(file) {
    const out = { ok: false, problems: [] };
    if (file.size > 200 * 1024 * 1024) { out.problems.push('파일이 너무 커요(200MB 초과).'); return out; }
    let doc;
    try { doc = JSON.parse(await readMaybeGzip(file)); } catch (e) { out.problems.push(e && e.gz ? e.message : 'JSON 파일을 읽지 못했어요.'); return out; }
    // 자동 백업의 월별 원본 묶음(teacher-care-archive)도 받아요: 그달 날짜별 집계만 들어 있어요(공지 없음)
    const archive = doc && doc.format === ARCHIVE_FORMAT;
    if (!doc || (doc.format !== BACKUP_FORMAT && !archive)) { out.problems.push('선생님 곁에 백업 파일이 아니에요.'); return out; }
    if (!(Number(doc.formatVersion) >= 1 && Number(doc.formatVersion) <= 1)) out.problems.push(`이 화면이 모르는 백업 형식이에요(형식 ${esc(doc.formatVersion)}).`);
    const sha = doc.integrity && doc.integrity.sha256;
    const calc = await sha256Hex(canonical(backupBody(doc)));
    if (!sha || sha !== calc) out.problems.push('확인값(SHA-256)이 맞지 않아요. 파일이 바뀌었거나 손상됐어요.');
    if (archive) doc = { ...doc, stats: { days: doc.days || {} }, notices: {}, archive: { month: doc.month, version: doc.version } };
    const sum = summarizeDays(doc.stats && doc.stats.days);
    if (doc.summary && (doc.summary.days !== sum.days || doc.summary.fields !== sum.fields || doc.summary.visits !== sum.visits || doc.summary.pageviews !== sum.pageviews)) out.problems.push('파일 안 요약과 실제 기록 수가 달라요.');
    out.doc = doc; out.sum = sum; out.sha = calc; out.ok = !out.problems.length;
    return out;
  }

  async function pageData(main) {
    main.innerHTML = '<div class="page"><p class="boot">불러오는 중…</p></div>';
    const ds = await loadDataStatus();
    const ns = ds.namespace;
    const b = ds.lastBackup;
    const lvOf = r => (r >= 0.95 ? 'urgent' : r >= 0.85 ? 'plan' : r >= 0.7 ? 'warn' : 'ok');
    const LV = { warn: '70% 넘음 · 사전 경고', plan: '85% 넘음 · 보관 대안 검토', urgent: '95% 넘음 · 긴급' };
    const meter = (label, used, limit, ratio, note) => { const lv = lvOf(ratio); return `<div class="meter"><div class="meter-head"><span>${esc(label)}${lv !== 'ok' ? ` <span class="meter-level lv-${lv}">${esc(LV[lv])}</span>` : ''}</span><span class="num">${used} / ${limit} <span class="muted">(${esc(pct(ratio))})</span></span></div>
      <span class="rank-track" aria-hidden="true"><span class="rank-fill${lv === 'plan' || lv === 'urgent' ? ' is-bad' : lv === 'warn' ? ' is-warn' : ''}" data-w="${Math.min(100, Math.max(0.5, ratio * 100)).toFixed(1)}"></span></span>${note ? `<p class="help">${note}</p>` : ''}</div>`; };
    const A = ds.auto && !ds.auto.error ? ds.auto : null;
    const alerts = [];
    if (ds.expiry.withTtl) alerts.push(`<div class="box box-danger" role="alert"><p><strong>만료 시간이 남은 기록이 ${fmtN(ds.expiry.withTtl)}개 있어요.</strong> 이전 버전이 건 ‘400일 뒤 자동 삭제’예요. 아래 ‘보존 점검’에서 풀어 주세요(값은 바뀌지 않아요).</p></div>`);
    if (ds.backupDue) alerts.push(`<div class="box box-caution"><p><strong>${b ? `마지막 백업 뒤 ${fmtN(ds.backupAgeDays)}일이 지났어요.` : '아직 백업한 적이 없어요.'}</strong> 한 달에 한 번 ‘전체 백업 내려받기’로 이 기기에 받아 두 곳 이상에 보관해 주세요.</p></div>`);
    // 무료 한도 단계: 70% 사전 경고 · 85% 보관 대안 안내 · 95% 긴급(어느 단계에서도 자동 삭제 없음)
    const worst = Math.max(ds.storage.ratio, ds.commands.ratio, A ? A.usage.ratio : 0, A ? A.usage.advRatio : 0, A ? A.usage.simpleRatio : 0);
    const wl = lvOf(worst);
    if (wl === 'warn') alerts.push(`<div class="box box-caution" role="alert"><p><strong>무료 한도의 70%를 넘은 항목이 있어요(추정).</strong> 아래 ‘저장 공간 · 무료 한도’를 확인해 주세요. 자동으로 지우지 않아요.</p></div>`);
    if (wl === 'plan') alerts.push(`<div class="box box-danger" role="alert"><p><strong>무료 한도의 85%를 넘은 항목이 있어요(추정).</strong> 보관 대안을 검토할 때예요: 최적화 → 압축 → 옛 날짜 월별 묶음 보관 → 독립 저장소 → 저장소 이전(docs/admin-operations.md 7절). 기록은 지우지 않고, 유료 전환·결제 수단 등록은 운영자 승인 뒤에만 해요.</p></div>`);
    if (wl === 'urgent') alerts.push(`<div class="box box-danger" role="alert"><p><strong>무료 한도의 95%를 넘은 항목이 있어요 — 긴급.</strong> 한도를 넘으면 새 기록·백업이 멈출 수 있어요(Vercel Blob은 30일 동안 막혀요). 바로 ‘전체 백업 내려받기’로 받아 두고, 운영 안내 7절의 이전 절차를 진행해 주세요. 기록은 자동으로 지우지 않아요.</p></div>`);
    if (A && A.enabled && A.stale) alerts.push(`<div class="box box-danger" role="alert"><p><strong>자동 백업이 ${A.ageHours == null ? '아직 한 번도 성공하지 않았어요' : `${fmtN(Math.floor(A.ageHours))}시간째 성공하지 않았어요`}.</strong> 아래 ‘자동 백업’의 최근 기록에서 이유를 확인하고 ‘지금 백업’을 눌러 보세요. 실패한 백업은 아무것도 지우지 않아요.</p></div>`);
    if (A && A.enabled && A.restore && A.restore.ok === false) alerts.push(`<div class="box box-danger" role="alert"><p><strong>마지막 복원 점검이 통과하지 못했어요.</strong> ${esc(A.restore.error || '')}</p></div>`);
    if (A && A.enabled && A.watch.stale) alerts.push(`<div class="box box-caution"><p><strong>GitHub 백업 감시가 ${fmtN(A.watch.staleDays)}일 넘게 확인하지 않았어요.</strong> GitHub는 저장소 활동이 60일 없으면 예약 작업을 멈춰요. 저장소 Actions의 ‘backup-watch’를 다시 켜 주세요(운영 안내 8절).</p></div>`);
    const T = ds.totals;
    main.innerHTML = `<div class="page">
      <div class="page-head"><div><h1 class="page-title">데이터 관리</h1>
        <p class="page-meta">이용 통계 집계와 공지·공지 이력의 보존·백업·복원 · 확인 시각 ${esc(fmtKst(ds.generatedAt))} · ${ns === 'prod' ? '<span class="env-chip env-prod">운영 데이터</span>' : '<span class="env-chip env-dev">검토용 데이터</span>'}</p></div>
        <div class="page-actions"><button type="button" class="btn btn-secondary" data-act="refresh">다시 확인</button></div></div>
      ${alerts.join('')}
      <div class="grid-2">
        <section class="card" aria-labelledby="dm-keep"><div class="card-head"><h2 class="card-title" id="dm-keep">보존 현황</h2></div>
          <dl class="kv">
            <dt>보존 정책</dt><dd><span class="dot-ok">영구 보존 · 자동 삭제 없음</span><br><span class="muted small">날짜별 집계·월별·연도별 값과 공지·공지 이력을 지우지 않아요. 조회 기간과는 상관없어요.</span></dd>
            <dt>수집 시작일</dt><dd>${ds.since ? esc(dotDate(ds.since)) + ' (KST)' : '아직 없음'}</dd>
            <dt>보존 기간</dt><dd>${ds.since ? `${fmtN(ds.spanDays)}일째 · 기록이 있는 날 ${fmtN(ds.recordedDays)}일` : '-'}</dd>
            <dt>누적 기록</dt><dd>${T ? `일별 방문자 합계 ${fmtN(T.visitorsDailySum)} · 방문 ${fmtN(T.visits)} · 화면 조회 ${fmtN(T.pageviews)} · 항목 조회 ${fmtN(T.itemViews)}` : '-'}<br><span class="muted small">날짜별 칸 ${fmtN(ds.fieldCount)}개 · ${fmtN(ds.months)}개월 · ${fmtN(ds.years)}개 연도</span></dd>
            <dt>공지</dt><dd>공지 ${fmtN(ds.notices.count)}개 · 변경 이력 ${fmtN(ds.notices.log)}건(영구)</dd>
            <dt>형식</dt><dd class="small">통계 형식 ${esc(ds.statsSchema)} · 요약 형식 ${esc(ds.rollupVersion)} · 백업 형식 ${esc(ds.backupVersion)}</dd>
          </dl>
        </section>
        <section class="card" aria-labelledby="dm-check"><div class="card-head"><h2 class="card-title" id="dm-check">보존 점검</h2></div>
          <dl class="kv">
            <dt>만료가 남은 기록</dt><dd>${ds.expiry.withTtl ? `<span class="dot-bad">${fmtN(ds.expiry.withTtl)}개</span> <span class="muted small">${esc(ds.expiry.samples.join(', '))}</span>` : '<span class="dot-ok">없음</span>'}<br><span class="muted small">살펴본 키 ${fmtN(ds.expiry.checked)}개</span></dd>
            <dt>요약 검증</dt><dd>${ds.lastVerify ? `${esc(fmtKst(ds.lastVerify.at))} · 월 ${fmtN(ds.lastVerify.months)}개 확인, 고친 것 ${fmtN(ds.lastVerify.rebuilt + (ds.lastVerify.yearsRebuilt || 0))}개` : '<span class="muted">아직 안 했어요</span>'}<br><span class="muted small">월별·연도별 값을 날짜별 원본에서 다시 계산해 비교해요. 다르면 원본 기준으로 고쳐요.</span></dd>
          </dl>
          <div class="page-actions">
            <button type="button" class="btn btn-${ds.expiry.withTtl ? 'primary' : 'secondary'}" data-dm="persist">만료 시간 풀기</button>
            <button type="button" class="btn btn-secondary" data-dm="verify">요약 검증</button>
          </div>
          <p class="help" id="dm-check-msg" role="status"></p>
        </section>
        <section class="card" aria-labelledby="dm-cap"><div class="card-head"><h2 class="card-title" id="dm-cap">저장 공간 · 무료 한도</h2><span class="card-sub">Upstash Redis Free</span></div>
          ${meter('저장 용량(추정)', esc(fmtBytes(ds.storage.estimatedBytes)), esc(fmtBytes(ds.storage.limitBytes)), ds.storage.ratio)}
          ${meter(`이번 달 통계 기록 명령(추정${ds.commands.month ? ' · ' + esc(monthLabel(ds.commands.month)) : ''})`, fmtN(ds.commands.estimatedStatsWrites), fmtN(ds.commands.limitPerMonth), ds.commands.ratio, '이번 달 모든 칸 값의 합으로 셈해요(칸 하나 더하기 = 명령 1회). 운영자 화면·공지 읽기 명령은 빠진 값이라, 정확한 사용량은 Upstash 콘솔 Usage에서 확인해요.')}
          ${A && A.configured ? `<h3 class="card-subhead">백업 저장소 · Vercel Blob(Hobby)</h3>
          ${meter('백업 파일 용량', esc(fmtBytes(A.usage.bytes)), esc(fmtBytes(A.usage.limitBytes)), A.usage.ratio, `파일 ${fmtN(A.usage.count)}개 · 마지막 성공한 백업 기준`)}
          ${meter(`이번 달 올리기·목록 작업(${esc(A.usage.month)})`, fmtN(A.usage.advOps), fmtN(A.usage.advLimit), A.usage.advRatio)}
          ${meter(`이번 달 읽기 작업(${esc(A.usage.month)})`, fmtN(A.usage.simpleOps), fmtN(A.usage.simpleLimit), A.usage.simpleRatio, '자동 백업이 센 값이에요. 정확한 사용량은 Vercel 대시보드 Usage에서 확인해요.')}` : ''}
          <p class="help">70%(사전 경고) · 85%(보관 대안 검토) · 95%(긴급)에서 이 화면과 대시보드가 알려요. 한도에 가까워져도 기록을 자동으로 지우지 않아요. 유료 전환·결제 수단 등록은 운영자 승인 없이 하지 않아요.</p>
        </section>
        <section class="card" aria-labelledby="dm-backup"><div class="card-head"><h2 class="card-title" id="dm-backup">직접 백업(이 기기로)</h2></div>
          <dl class="kv">
            <dt>마지막 백업</dt><dd>${b ? `${esc(fmtKst(b.at))} · ${esc(dotDate(b.since))} ~ ${esc(dotDate(b.through))} · ${fmtN(b.days)}일 · ${esc(fmtBytes(b.bytes))}<br><span class="muted small">SHA-256 ${esc(String(b.sha256).slice(0, 16))}…</span>` : '<span class="muted">아직 없음</span>'}</dd>
          </dl>
          <div class="page-actions">
            <button type="button" class="btn btn-primary" data-dm="backup">전체 백업 내려받기(JSON)</button>
            <button type="button" class="btn btn-secondary" data-dm="csv-daily">전체 일별 CSV</button>
            <button type="button" class="btn btn-secondary" data-dm="csv-monthly">월별 CSV</button>
            <button type="button" class="btn btn-secondary" data-dm="csv-yearly">연도별 CSV</button>
          </div>
          <p class="help" id="dm-backup-msg" role="status"></p>
          <p class="help">백업은 이 기기로만 내려받아요. 공개 저장소(GitHub)·공개 주소에 올리지 말고, 개인 클라우드와 외장 저장장치처럼 두 곳 이상에 보관해 주세요. 한 달에 한 번이 좋아요.</p>
        </section>
      </div>
      ${autoCardHtml(A)}
      <div class="grid-2">
        <section class="card" aria-labelledby="dm-proj"><div class="card-head"><h2 class="card-title" id="dm-proj">장기 저장 용량 예상</h2><span class="card-sub">날짜별 집계를 지우지 않을 때</span></div>
          ${projectionHtml(ds)}
        </section>
        <section class="card" aria-labelledby="dm-notes"><div class="card-head"><h2 class="card-title" id="dm-notes">수집·지표 기준 변경 기록</h2></div>
          <ul class="history">
            ${ds.since ? `<li><span class="h-time">${esc(dotDate(ds.since))}</span><span>이용 통계 수집 시작(통계 형식 1 · 방문자·방문·화면 조회·항목 조회의 날짜별 건수)</span></li>` : ''}
            ${STATS_NOTES.filter(n => !n.ns || n.ns === ns).map(n => `<li><span class="h-time">${esc(dotDate(n.date))}</span><span><b>${esc(n.kind)}</b> ${esc(n.text)}</span></li>`).join('')}
            ${ds.eventsSince ? `<li><span class="h-time">${esc(dotDate(ds.eventsSince))}</span><span><b>수집 항목 추가</b> 상세 이용 분석(통계 형식 2) 수집 시작: 시간대별 방문, 검색·결과 없음(검색어 제외), 상황 조건 필터, 도움 연결 버튼, 인쇄·링크 복사, 공지 반응. 기존 지표의 정의·값은 그대로예요.</span></li>` : ''}
          </ul>
          <p class="help">지표 정의나 수집 방식이 바뀌면 여기와 docs/admin-operations.md에 적용 날짜를 함께 남겨요. 바뀌기 전 기록은 그대로 보존해요.</p>
        </section>
      </div>
      <section class="card" aria-labelledby="dm-restore"><div class="card-head"><h2 class="card-title" id="dm-restore">백업 파일 확인 · 복원</h2><span class="card-sub">먼저 확인 → 점검(바꾸지 않음) → 복원</span></div>
        <div class="field"><label for="dm-file">백업 파일(.json · 자동 백업 .json.gz · 월별 원본 묶음)</label><input type="file" id="dm-file" accept="application/json,.json,.gz,application/gzip"></div>
        <div id="dm-file-info"></div>
        <div class="page-actions" id="dm-restore-actions" hidden>
          <button type="button" class="btn btn-secondary" data-dm="restore-check">복원 점검(바꾸지 않음)</button>
          <button type="button" class="btn btn-primary" data-dm="restore-apply" disabled>복원 실행</button>
        </div>
        <p class="help" id="dm-restore-msg" role="status"></p>
        <p class="help">복원은 지금 기록에 ‘없는 값’만 채워요. 같은 칸은 더 큰 값을 남기고 더하지 않아서, 여러 번 해도 숫자가 늘지 않아요. 지금 있는 공지는 그대로 두고, 없는 공지는 보관함으로 되살려요(바로 게시되지 않아요).</p>
      </section>
      <section class="card" aria-labelledby="dm-move"><div class="card-head"><h2 class="card-title" id="dm-move">저장소를 옮길 때(이전 안내)</h2></div>
        <ol class="steps">
          <li>지금 저장소에서 ‘전체 백업 내려받기’로 백업을 받고 두 곳에 보관해요(자동 백업이 켜져 있으면 최근 파일과 월별 원본 묶음도 내려받아 둬요).</li>
          <li>새 저장소를 운영자 프로젝트·공개 프로젝트에 연결해요(무료 범위인지, 자동 과금이 꺼져 있는지 먼저 확인).</li>
          <li>새 저장소로 배포된 운영자 화면에서 백업 파일을 ‘복원 점검’ → ‘복원 실행’해요.</li>
          <li>‘보존 현황’의 누적 기록·기록이 있는 날이 백업 파일 요약과 같은지, ‘요약 검증’이 모두 일치하는지 확인해요.</li>
          <li>확인이 끝날 때까지 옛 저장소는 지우지 않아요.</li>
        </ol>
        <h3 class="card-subhead">백업에서 되살리기(장애·실수)</h3>
        <ol class="steps">
          <li>‘자동 백업’의 파일 목록에서 문제가 생기기 전 날짜의 백업(.json.gz)을 내려받아요. 오래된 날짜는 월별 원본 묶음(archive)에 있어요.</li>
          <li>위 ‘백업 파일 확인 · 복원’에 넣고 ‘복원 점검’으로 채울 값을 먼저 봐요(아무것도 바뀌지 않아요).</li>
          <li>‘복원 실행’: 없는 값만 채우고 같은 칸은 더 큰 값을 남겨요. 여러 파일을 차례로 넣어도 두 번 세지 않아요.</li>
          <li>분기마다 한 번은 운영 백업을 검토용 저장 공간(Preview·로컬)에 복원해 숫자가 맞는지 시험해요(운영 저장소는 건드리지 않아요).</li>
        </ol>
      </section>
      <section class="card" aria-labelledby="dm-log"><div class="card-head"><h2 class="card-title" id="dm-log">데이터 작업 기록</h2><span class="card-sub">최근 20건 · 영구 보존</span></div>
        ${ds.log.length ? `<ul class="history">${ds.log.map(r => `<li><span class="h-time">${esc(fmtKst(r.at))}</span><span>${esc(DATA_LOG_LABEL[r.action] || r.action)}${dataLogDetail(r)}</span></li>`).join('')}</ul>` : '<p class="empty">아직 없어요.</p>'}
      </section>
    </div>`;
    applyBars(main);

    let checked = null; // 확인한 백업 파일
    let dry = null;     // 복원 점검 결과
    const restoreMsg = t => { $('#dm-restore-msg').textContent = t; };
    $('#dm-file').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0];
      checked = null; dry = null;
      $('#dm-restore-actions').hidden = true;
      $('[data-dm="restore-apply"]').disabled = true;
      restoreMsg('');
      if (!f) { $('#dm-file-info').innerHTML = ''; return; }
      $('#dm-file-info').innerHTML = '<p class="help">파일 확인 중…</p>';
      const r = await checkBackupFile(f);
      const d = r.doc || {};
      const other = d.namespace && d.namespace !== ns;
      if (other && !(ns === 'dev' && d.namespace === 'prod')) r.problems.push('검토용(dev) 백업은 운영 저장소에 복원할 수 없어요.');
      const ok = !r.problems.length;
      $('#dm-file-info').innerHTML = `<div class="box ${ok ? 'box-info' : 'box-danger'}">
        ${ok ? '<p><strong>확인값이 맞는 백업 파일이에요.</strong></p>' : `<p><strong>복원할 수 없는 파일이에요.</strong></p><ul>${r.problems.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`}
        ${r.sum ? `<p class="small">${esc(d.namespace === 'prod' ? '운영' : '검토용')} 데이터 · 만든 시각 ${esc(fmtKst(d.createdAt))} · ${esc(dotDate(r.sum.first))} ~ ${esc(dotDate(r.sum.last))} · 기록이 있는 날 ${fmtN(r.sum.days)}일 · 칸 ${fmtN(r.sum.fields)}개 · 방문 ${fmtN(r.sum.visits)} · 공지 ${fmtN((d.notices && d.notices.items || []).length)}개 · 이력 ${fmtN((d.notices && d.notices.log || []).length)}건</p>
        <p class="small muted">SHA-256 ${esc(r.sha.slice(0, 16))}…</p>` : ''}
        ${ok && other ? '<p class="small"><strong>운영 백업을 검토용 저장 공간에 복원해요(시험용).</strong> 운영 데이터는 바뀌지 않아요.</p>' : ''}
        ${ok && d.archive ? `<p class="small"><strong>월별 원본 묶음(${esc(d.archive.month)} · ${fmtN(d.archive.version)}번째 판)이에요.</strong> 그달 날짜별 집계만 들어 있고 공지는 없어요.</p>` : ''}
      </div>`;
      if (ok) { checked = r; $('#dm-restore-actions').hidden = false; }
    });

    async function runRestore(apply) {
      const doc = checked.doc;
      const entries = Object.entries(doc.stats.days || {}).sort((x, y) => (x[0] < y[0] ? -1 : 1));
      const base = { source: doc.namespace, allowOtherNamespace: doc.namespace !== ns };
      const acc = { days: 0, newDays: 0, raised: 0, unchanged: 0, rejectedDays: 0, skippedFields: 0 };
      for (let i = 0; i < entries.length; i += 300) {
        restoreMsg(`${apply ? '복원' : '점검'} 중 · ${fmtN(Math.min(entries.length, i + 300))} / ${fmtN(entries.length)}일`);
        const r = await api('/api/data', { body: { action: 'restore', dryRun: !apply, days: Object.fromEntries(entries.slice(i, i + 300)), ...base } });
        Object.keys(acc).forEach(k => { acc[k] += r[k] || 0; });
      }
      const n = await api('/api/data', { body: { action: 'restore-notices', dryRun: !apply, notices: doc.notices || {}, ...base } });
      return { stats: acc, notices: n };
    }
    const resultText = (r, apply) => `${apply ? '복원했어요' : '점검 결과(바뀐 것 없음)'} · 통계: ${r.stats.days ? `${fmtN(r.stats.days)}일의 값 ${fmtN(r.stats.raised)}칸을 ${apply ? '채웠어요' : '채워요'}(새로 생기는 날 ${fmtN(r.stats.newDays)}일)` : '지금 기록과 같아서 바꿀 것이 없어요'} · 공지: ${r.notices.missingNotices || r.notices.missingLog ? `없는 공지 ${fmtN(r.notices.missingNotices)}개·이력 ${fmtN(r.notices.missingLog)}건${apply ? '을 되살렸어요(보관함)' : '을 되살려요(보관함)'}` : '바꿀 것 없음'}${r.stats.rejectedDays ? ` · 날짜가 올바르지 않아 뺀 날 ${fmtN(r.stats.rejectedDays)}일` : ''}`;

    main.onclick = async e => {
      const btn = e.target.closest('[data-dm]');
      if (!btn) return;
      const act = btn.dataset.dm;
      btn.disabled = true;
      try {
        if (act === 'persist') {
          const ok = await confirmBox('만료 시간을 풀까요?', '<p>이전 버전이 날짜별 기록에 건 ‘400일 뒤 자동 삭제’를 풀어요. 기록 값은 바꾸지 않아요. 여러 번 눌러도 같아요.</p>', '만료 시간 풀기');
          if (!ok) return;
          const r = await api('/api/data', { body: { action: 'persist' } });
          toast(`만료 시간을 풀었어요(${fmtN(r.persisted)}개).`);
          route();
        } else if (act === 'verify') {
          let cursor = null; let acc = { checked: 0, rebuilt: 0 }; let last = null;
          do {
            $('#dm-check-msg').textContent = `검증 중…${cursor ? ' ' + cursor : ''}`;
            last = await api('/api/data', { body: { action: 'verify', cursor, acc } });
            acc = { checked: acc.checked + last.checked, rebuilt: acc.rebuilt + last.rebuilt };
            cursor = last.next;
          } while (cursor);
          const fixed = acc.rebuilt + last.years.rebuilt;
          $('#dm-check-msg').textContent = `월 ${fmtN(acc.checked)}개·연 ${fmtN(last.years.checked)}개를 확인했어요. ${fixed ? `${fmtN(fixed)}개를 원본 기준으로 고쳤어요.` : '모두 원본과 같아요.'}`;
        } else if (act === 'backup') {
          const msg = t => { $('#dm-backup-msg').textContent = t; };
          const doc = await buildBackup(msg);
          const text = JSON.stringify(doc);
          const name = `teacher-care-backup_${doc.namespace}_${doc.through}.json`;
          downloadBlob(name, new Blob([text], { type: 'application/json' }));
          await api('/api/data', { body: { action: 'backup-done', sha256: doc.integrity.sha256, summary: { ...doc.summary, since: doc.since, through: doc.through, bytes: new Blob([text]).size } } });
          msg(`${name} 파일을 내려받았어요 · 기록이 있는 날 ${fmtN(doc.summary.days)}일 · SHA-256 ${doc.integrity.sha256.slice(0, 16)}…`);
          toast('전체 백업을 내려받았어요. 두 곳 이상에 보관해 주세요.');
        } else if (act === 'csv-daily' || act === 'csv-monthly' || act === 'csv-yearly') {
          const st = await loadStats(act === 'csv-daily' ? { range: 'all', daily: '1' } : { range: 'all' });
          if (!st.since) { toast('아직 수집된 기록이 없어요.', true); return; }
          const name = `${st.from}_${st.to}`;
          if (act === 'csv-daily') downloadCsv(`teacher-care-daily_${name}.csv`, dailyCsv(st));
          else downloadCsv(`teacher-care-${act === 'csv-monthly' ? 'monthly' : 'yearly'}_${name}.csv`, periodCsv(st, act === 'csv-monthly' ? 'month' : 'year'));
        } else if (act === 'auto-run' || act === 'auto-check') {
          const msg = t => { $('#dm-auto-msg').textContent = t; };
          msg(act === 'auto-run' ? '백업 중… (최대 1분)' : '복원 점검 중…');
          const r = (await api('/api/data', { body: { action: act } })).result;
          if (act === 'auto-run') msg(r.ok && r.reused ? `같은 시각(분)에 만든 백업이 이미 있어 새로 만들지 않고 그 파일을 다시 검증했어요 · ${r.path} · 검증 통과` : r.ok ? `백업했어요 · ${r.path} · 기록이 있는 날 ${fmtN(r.days)}일 · 검증 통과${r.archives && r.archives.length ? ' · 월별 묶음 ' + r.archives.join(', ') : ''}` : r.skipped ? '다른 백업이 진행 중이에요. 잠시 뒤 다시 확인해 주세요.' : `백업하지 못했어요: ${r.error} (아무것도 지우지 않았어요)`);
          else msg(r.ok ? `복원 점검 통과 · ${r.path} · 백업에 든 날 ${fmtN(r.days)}일 · 지금보다 큰 값 0 · 빠진 공지 0` : `복원 점검 실패: ${r.error}`);
          toast(r.ok ? '완료했어요.' : '실패했어요. 기록을 확인해 주세요.', !r.ok);
          setTimeout(route, 1500);
        } else if (act === 'auto-files') {
          const box = $('#dm-auto-files');
          box.innerHTML = '<p class="help">불러오는 중…</p>';
          const r = await api('/api/data', { body: { action: 'auto-files' } });
          const groups = [['daily', '매일(최근 14개)'], ['weekly', '매주(최근 8개)'], ['monthly', '매월(최근 24개)'], ['manual', '지금 백업(최근 10개)'], ['archive', '월별 원본 묶음(영구)']];
          box.innerHTML = r.files.length ? groups.map(([k, l]) => { const fs = r.files.filter(f => f.path.startsWith(k + '/')); return fs.length ? `<h3 class="card-subhead">${esc(l)} · ${fmtN(fs.length)}개</h3><ul class="file-list">${fs.map(f => `<li><code>${esc(f.path)}</code><span class="muted small">${esc(fmtBytes(f.size))} · ${esc(fmtKst(f.uploadedAt))}</span><button type="button" class="btn btn-secondary btn-sm" data-dm="auto-download" data-path="${esc(f.path)}">내려받기</button></li>`).join('')}</ul>` : ''; }).join('') : '<p class="empty">아직 백업 파일이 없어요.</p>';
        } else if (act === 'auto-download') {
          const path = btn.dataset.path;
          const res = await fetch('/api/data', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-TC-Admin': '1' }, body: JSON.stringify({ action: 'auto-download', path }) });
          if (res.status === 401) { S.auth = null; showLogin('로그인이 끝났어요. 다시 로그인해 주세요.'); return; }
          if (!res.ok) { let j = null; try { j = await res.json(); } catch (x) { j = null; } throw new ApiError((j && j.message) || `내려받지 못했어요(${res.status}).`, res.status, j); }
          downloadBlob(`teacher-care-${ns}_${path.replace(/\//g, '_')}`, await res.blob());
          toast('백업 파일을 내려받았어요. 공개 저장소·공개 주소에 올리지 마세요.');
        } else if (act === 'restore-check' && checked) {
          dry = await runRestore(false);
          restoreMsg(resultText(dry, false));
          $('[data-dm="restore-apply"]').disabled = !(dry.stats.days || dry.notices.missingNotices || dry.notices.missingLog);
        } else if (act === 'restore-apply' && checked && dry) {
          const ok = await confirmBox('백업에서 복원할까요?', `<p>${esc(resultText(dry, false).replace(/^점검 결과\(바뀐 것 없음\) · /, ''))}</p><p>지금 있는 값보다 작은 값은 쓰지 않고, 지우는 것은 없어요.</p>`, '복원 실행');
          if (!ok) return;
          const r = await runRestore(true);
          restoreMsg(resultText(r, true));
          toast('복원했어요. 보존 현황을 다시 확인해 주세요.');
          dry = null;
          $('[data-dm="restore-apply"]').disabled = true;
        }
      } catch (err) {
        if (err.status !== 401) toast(err.message, true);
      } finally { btn.disabled = act === 'restore-apply' ? !dry : false; }
    };
  }
  // 자동 백업 카드: 마지막 성공·다음 예정·성공/실패 이력·용량·지금 백업·복원 점검·파일 목록
  function autoCardHtml(A) {
    const head = '<div class="card-head"><h2 class="card-title" id="dm-auto">자동 백업</h2><span class="card-sub">비공개 Vercel Blob · 매일 · gzip · 검증 뒤 보관</span></div>';
    if (!A) return `<section class="card" aria-labelledby="dm-auto">${head}<p class="box box-caution">자동 백업 상태를 불러오지 못했어요.</p></section>`;
    const st = !A.configured ? '<span class="dot-warn">백업 저장소 연결 전</span>' : !A.enabled ? '<span class="dot-warn">꺼져 있어요(운영자 승인 뒤 켜요)</span>' : A.stale ? '<span class="dot-bad">마지막 성공이 36시간보다 오래됐어요</span>' : '<span class="dot-ok">켜져 있어요</span>';
    const L = A.lastOk; const T = A.lastTry;
    const hist = (A.log || []).slice(0, 12).map(r => `<li><span class="h-time">${esc(fmtKst(r.at))}</span><span>${r.kind === 'restore-check' ? '복원 점검' : r.trigger === 'manual' ? '지금 백업' : '자동 백업'} · ${r.ok ? '<span class="dot-ok">성공</span>' : r.skipped ? '건너뜀(진행 중)' : '<span class="dot-bad">실패</span>'}${r.ok && r.kind !== 'restore-check' ? ` <span class="muted small">${esc(r.path || '')} · ${fmtN(r.days || 0)}일 · ${esc(fmtBytes(r.gzBytes || 0))}${r.archives && r.archives.length ? ' · 묶음 ' + esc(r.archives.join(', ')) : ''}${r.deleted ? ` · 오래된 사본 ${fmtN(r.deleted)}개 정리` : ''}</span>` : ''}${!r.ok && r.error ? ` <span class="muted small">${esc(r.error)}</span>` : ''}</span></li>`).join('');
    const arch = (A.archives || []).slice(0, 24).map(x => `<li><span class="h-time">${esc(x.month)}</span><span>${fmtN(x.v)}번째 판 · ${fmtN(x.days || 0)}일 · 칸 ${fmtN(x.fields || 0)}개${x.prev ? ` <span class="muted small">(${fmtN(x.prev)}번째 판 뒤 값이 바뀌어 새 판을 더했어요 · 예전 판도 보관)</span>` : ''}</span></li>`).join('');
    return `<section class="card" aria-labelledby="dm-auto">${head}
      <div class="grid-2">
        <dl class="kv">
          <dt>상태</dt><dd>${st}</dd>
          <dt>마지막 성공</dt><dd>${L ? `${esc(fmtKst(L.at))} <span class="muted small">(${fmtN(Math.floor(A.ageHours))}시간 전)</span><br><span class="muted small">${esc(dotDate(L.since))} ~ ${esc(dotDate(L.through))} · ${fmtN(L.days)}일 · ${esc(fmtBytes(L.gzBytes))}(압축 전 ${esc(fmtBytes(L.bytes))}) · SHA-256 ${esc(String(L.sha256).slice(0, 12))}…</span>` : '<span class="muted">아직 없음</span>'}</dd>
          <dt>마지막 시도</dt><dd>${T ? `${esc(fmtKst(T.at))} · ${T.ok ? '성공' : `<span class="dot-bad">실패</span> <span class="muted small">${esc(T.error || '')}</span>`}` : '<span class="muted">없음</span>'}</dd>
          <dt>다음 예정</dt><dd>${A.schedule.next ? `${esc(fmtKst(A.schedule.next))} 무렵 <span class="muted small">(${esc(A.schedule.kst)} · Vercel Cron은 그 시각부터 1시간 안 아무 때나${A.namespace === 'dev' ? ' · Preview·로컬에서는 Cron이 돌지 않아요. ‘지금 백업’으로 시험해요' : ''})</span>` : `<span class="muted">${esc(A.schedule.kst)} — 켜면 시작</span>`}</dd>
          <dt>복원 점검</dt><dd>${A.restore ? `${esc(fmtKst(A.restore.at))} · ${A.restore.ok ? '<span class="dot-ok">통과</span>' : `<span class="dot-bad">실패</span> <span class="muted small">${esc(A.restore.error || '')}</span>`}` : '<span class="muted">아직 없음</span>'}<br><span class="muted small">${fmtN(A.restoreEveryDays)}일마다 최근 백업 파일로 ‘바꾸지 않는 복원 시험’을 해요</span></dd>
          <dt>GitHub 감시</dt><dd>${A.watch.at ? esc(fmtKst(A.watch.at)) : '<span class="muted">아직 확인 기록 없음</span>'}${A.watch.stale && A.enabled ? ' <span class="dot-warn">멈춘 것 같아요</span>' : ''}</dd>
          <dt>보관 규칙</dt><dd class="small">매일 ${fmtN(A.keep.daily)}개 · 매주 ${fmtN(A.keep.weekly)}개 · 매월 ${fmtN(A.keep.monthly)}개 · 지금 백업 ${fmtN(A.keep.manual)}개는 오래된 사본부터 정리(검증까지 성공했을 때만). 월별 원본 묶음은 지우지 않아요.</dd>
        </dl>
        <div>
          <h3 class="card-subhead">최근 기록</h3>
          ${hist ? `<ul class="history">${hist}</ul>` : '<p class="empty">아직 없어요.</p>'}
        </div>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" data-dm="auto-run"${A.enabled ? '' : ' disabled'}>지금 백업</button>
        <button type="button" class="btn btn-secondary" data-dm="auto-check"${A.enabled ? '' : ' disabled'}>복원 점검(바꾸지 않음)</button>
        <button type="button" class="btn btn-secondary" data-dm="auto-files"${A.configured ? '' : ' disabled'}>백업 파일 목록</button>
      </div>
      <p class="help" id="dm-auto-msg" role="status"></p>
      <div id="dm-auto-files"></div>
      <details class="table-view"><summary>월별 원본 묶음 ${fmtN((A.archives || []).length)}개월</summary>${arch ? `<ul class="history">${arch}</ul>` : '<p class="empty">끝난 달이 생기면 다음 백업 때 만들어요.</p>'}</details>
      <p class="help">자동 백업은 운영자 화면을 열지 않아도 매일 돌아요. 실패하면 아무것도 지우지 않고, 36시간 넘게 성공하지 못하면 이 화면·대시보드와 GitHub 감시(메일)가 알려요. 파일은 비공개 저장소에만 있어요 — 내려받은 파일을 공개 저장소·공개 주소에 올리지 마세요.</p>
    </section>`;
  }
  // 지금까지의 하루 평균 칸 수로 1·3·5·10·20년 뒤 저장 용량을 추정해요(최대치는 모든 칸이 매일 채워질 때)
  function projectionHtml(ds) {
    const E = ds.estimate;
    if (!E) return '<p class="empty">추정 기준을 받지 못했어요.</p>';
    const avg = ds.recordedDays ? ds.fieldCount / ds.recordedDays : 0;
    const perDay = (f, b) => f * b + E.dayKeyBytes;
    const yearsBytes = (y, f, b) => 365 * y * perDay(f, b) + 13 * y * E.rollupKeyBytes;
    const limit = ds.storage.limitBytes;
    const rows = [1, 3, 5, 10, 20].map(y => {
      const a = yearsBytes(y, avg, E.fieldBytes); const m = yearsBytes(y, E.maxFieldsPerDay, E.maxFieldBytes || E.fieldBytes);
      return `<tr><td>${y}년</td><td class="r" data-l="지금 이용 수준">${ds.recordedDays ? `${esc(fmtBytes(a))} <span class="muted small">(${esc(pct(a / limit))})</span>` : '-'}</td><td class="r" data-l="최대(모든 칸)">${esc(fmtBytes(m))} <span class="muted small">(${esc(pct(m / limit))})</span></td></tr>`;
    }).join('');
    return `<div class="table-scroll"><table class="tbl stack"><thead><tr><th scope="col">보존 기간</th><th scope="col" class="r">지금 이용 수준</th><th scope="col" class="r">최대(모든 칸)</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="help">기준: 하루 평균 ${fmtN(Math.round(avg * 10) / 10)}칸(기록한 ${fmtN(ds.recordedDays)}일 평균) · 하루 최대 ${fmtN(E.maxFieldsPerDay)}칸 · 칸당 약 ${fmtN(E.fieldBytes)}B(실측) · 최대는 칸당 ${fmtN(E.maxFieldBytes || E.fieldBytes)}B로 넉넉하게 계산 · 무료 한도 ${esc(fmtBytes(limit))} 대비. ${ds.recordedDays < 30 ? '<b>기록이 30일 미만이라 참고용이에요.</b> ' : ''}화면·항목 목록이 늘면 최대치도 늘어요. 한도에 가까워져도 지우지 않고 최적화·압축·백업·이전 순서로 대응해요(docs/admin-operations.md 7절).</p>`;
  }
  function dataLogDetail(r) {
    const parts = [];
    if (r.action === 'persist') parts.push(`살펴본 키 ${fmtN(r.checked)}개 · 푼 것 ${fmtN(r.persisted)}개`);
    if (r.action === 'verify') parts.push(`월 ${fmtN(r.months)}개 · 고친 것 ${fmtN((r.rebuilt || 0) + (r.yearsRebuilt || 0))}개`);
    if (r.action === 'backup') parts.push(`${dotDate(r.since)} ~ ${dotDate(r.through)} · ${fmtN(r.days)}일 · SHA-256 ${String(r.sha256 || '').slice(0, 12)}…`);
    if (r.action === 'restore') parts.push(`${fmtN(r.days)}일 · ${fmtN(r.raised)}칸`);
    if (r.action === 'restore-notices') parts.push(`공지 ${fmtN(r.missingNotices)}개 · 이력 ${fmtN(r.missingLog)}건`);
    return parts.length ? ` <span class="muted small">${esc(parts.join(' · '))}</span>` : '';
  }

  // ───────────────────────── 설정 ─────────────────────────
  async function pageSettings(main) {
    main.innerHTML = '<div class="page"><p class="boot">불러오는 중…</p></div>';
    const [auth, st] = await Promise.all([api('/api/auth', { allow401: true }), api('/api/stats?status=1').catch(e => ({ error: e }))]);
    S.auth = auth;
    const ok = (good, yes, no) => `<span class="${good ? 'dot-ok' : 'dot-bad'}">${esc(good ? yes : no)}</span>`;
    const pa = st && st.publicApi;
    main.innerHTML = `<div class="page">
      <div class="page-head"><div><h1 class="page-title">운영 설정</h1><p class="page-meta">접속 보호·서비스 상태·저장소·무료 이용량 · 상태는 이 화면을 연 시각(${esc(fmtKst(new Date().toISOString()))}) 기준이에요</p></div>
        <div class="page-actions"><button type="button" class="btn btn-secondary" data-act="refresh">다시 확인</button></div></div>
      <div class="grid-2">
        ${auth.mode === 'vercel' ? `<section class="card"><div class="card-head"><h2 class="card-title">접속 보호</h2></div>
          <dl class="kv">
            <dt>접속 방식</dt><dd>Vercel 계정 인증 — Vercel에 로그인한 팀 구성원만 이 화면과 운영자 API를 열 수 있어요. 별도 비밀번호는 없어요.</dd>
            <dt>보호 확인</dt><dd>${ok(auth.protection === 'on', '켜져 있음', '확인 안 됨')}<br><span class="muted small">서버가 이 주소를 로그인 없이 직접 열어 Vercel 로그인으로 넘어가는지 확인해요. 보호가 꺼지면 운영자 기능이 자동으로 잠겨요.</span></dd>
            <dt>로그인 유지</dt><dd>Vercel 로그인을 따라가요. vercel.com에 로그인된 브라우저라면 따로 입력할 것이 없어요.</dd>
          </dl>
        </section>` : `<section class="card"><div class="card-head"><h2 class="card-title">로그인</h2></div>
          <dl class="kv">
            <dt>상태</dt><dd>${ok(auth.authenticated, '로그인됨', '로그인 안 됨')}</dd>
            <dt>로그인 시각</dt><dd>${esc(fmtKst(auth.loginAt))}</dd>
            <dt>자동 로그아웃</dt><dd>${esc(fmtKst(auth.expiresAt))} (90일)</dd>
            <dt>인증 방식</dt><dd>서버가 확인하는 운영자 비밀번호 + 서명한 HttpOnly 쿠키. 비밀번호 원문은 어디에도 저장하지 않아요.</dd>
          </dl>
          <div class="page-actions">
            <button type="button" class="btn btn-secondary" data-act="logout">이 브라우저 로그아웃</button>
            <button type="button" class="btn btn-danger" data-act="logout-all">모든 기기에서 로그아웃</button>
          </div>
        </section>`}
        <section class="card"><div class="card-head"><h2 class="card-title">서비스 상태</h2></div>
          ${st && st.error ? `<p class="box box-danger">상태를 확인하지 못했어요. ${esc(st.error.message)}</p>` : `<dl class="kv">
            <dt>공개 홈페이지</dt><dd>${st.publicSite ? ok(st.publicSite.ok, `응답함 · ${st.publicSite.ms}ms${st.publicSite.assetVersion ? ' · 배포 버전 ' + st.publicSite.assetVersion : ''}`, `응답 없음${st.publicSite.status ? '(' + st.publicSite.status + ')' : ''}`) : '-'}<br><span class="muted small">${esc(pa ? pa.origin + '/' : '')}</span></dd>
            <dt>운영자 대시보드</dt><dd>${ok(true, '응답함(이 화면)', '')} <span class="muted small">· 접속 보호 ${auth.mode === 'vercel' ? (auth.protection === 'on' ? '켜짐' : '확인 안 됨') : '비밀번호 방식'}</span></dd>
            <dt>공개 공지 API</dt><dd>${pa ? ok(pa.ok, `응답함 · 지금 공개 중 ${pa.count}개`, `응답 없음${pa.status ? '(' + pa.status + ')' : ''}`) : '-'}${pa && !pa.ok ? '<br><span class="help">공개 사이트에 이 기능이 아직 배포되지 않았거나 저장소가 연결되지 않았을 수 있어요.</span>' : ''}</dd>
            <dt>통계 수집 API</dt><dd>${st.collectApi ? ok(st.collectApi.ok, '응답함', `응답 없음${st.collectApi.status ? '(' + st.collectApi.status + ')' : ''}`) : '-'}<br><span class="muted small">받기만 하는 주소라 확인 요청(GET)에는 405로 답하면 정상이에요. 확인 요청은 통계에 세지 않아요.</span></dd>
            <dt>저장소(Upstash Redis)</dt><dd>${ok(st.store.ok, `연결됨 · 응답 ${st.store.latencyMs}ms`, '연결 안 됨')}</dd>
            <dt>저장 공간</dt><dd>${st.namespace === 'prod' ? '<span class="env-chip env-prod">운영</span> 공개 사이트와 같은 데이터' : '<span class="env-chip env-dev">검토용</span> 운영 데이터와 분리된 검토용 데이터예요'}</dd>
          </dl>${st.namespace !== 'prod' && pa ? `<p class="help">공개 홈페이지·공지 API·수집 API는 실제 공개 사이트(${esc(pa.origin)})를 확인한 결과예요. 그래서 ‘지금 공개 중’ 공지 수는 이 검토용 저장 공간의 공지 수와 다를 수 있어요.</p>` : ''}`}
        </section>
        <section class="card"><div class="card-head"><h2 class="card-title">이용 통계 수집</h2></div>
          ${st && !st.error ? `<dl class="kv">
            <dt>수집 시작일</dt><dd>${st.since ? esc(st.since.replace(/-/g, '.')) + ' (KST)' : '아직 없음 — 공개 사이트 배포 후 첫 방문부터 집계돼요'}</dd>
            <dt>오늘 기록</dt><dd>${fmtN(st.todayEvents)}건</dd>
            <dt>마지막 기록한 날</dt><dd>${st.lastRecordedDay ? esc(dotDate(st.lastRecordedDay)) + (st.lastRecordedDay === kstToday() ? ' (오늘)' : ` <span class="dot-warn">오늘 기록 없음</span>`) : '<span class="muted">최근 31일 안에 없음</span>'}<br><span class="muted small">날짜 단위로만 남겨요(기록 시각·개별 요청은 저장하지 않아요)</span></dd>
            <dt>보관 기간</dt><dd>${st.retention === 'permanent' ? '날짜별 집계 영구 보존(자동 삭제 없음)' : '확인 필요'} · <a href="#/data">데이터 관리</a>에서 보존 상태·백업 확인</dd>
            <dt>모으는 것</dt><dd>날짜별 건수만: 화면·고른 지역·펼친 항목, 기기 종류(PC·모바일·태블릿), 유입 경로 범주, 그날 처음 온 기기 수</dd>
            <dt>모으지 않는 것</dt><dd>IP·쿠키·기기 식별값·검색어·체크 내용·입력 내용·전체 주소·접속 위치</dd>
          </dl>` : '<p class="empty">확인하지 못했어요.</p>'}
        </section>
        <section class="card"><div class="card-head"><h2 class="card-title">무료 이용량</h2><span class="card-sub">Vercel Hobby · Upstash Redis Free</span></div>
          <p>정확한 사용량은 각 서비스의 공식 화면에서 확인해요. 이 화면은 외부 사용량 API를 부르지 않아요(높은 권한의 토큰이 필요해서 쓰지 않아요). 추정값은 <a href="#/data">데이터 관리 → 저장 공간 · 무료 한도</a>에 있어요.</p>
          <ul class="note-list">
            <li><b>Upstash Redis</b>(공지·통계 저장소): Vercel → Storage → teacher-care-redis → Open in Upstash → 이번 달 명령 수·데이터 크기. 한도: 월 50만 명령 · 250MB. 넘으면 요청이 거절될 뿐 요금은 생기지 않아요(결제 수단 없음·자동 업그레이드 꺼짐).</li>
            <li><b>Vercel</b>(함수 호출·전송량): Vercel → Usage(팀 JinJin, 최근 30일 합계 · 팀의 다른 프로젝트 포함).</li>
            <li>유료 요금제 전환·새 외부 서비스 연결은 운영자 승인 뒤에만 해요.</li>
          </ul>
        </section>
        <section class="card uncap"><div class="card-head"><h2 class="card-title">장애 대응</h2></div>
          <div class="table-scroll"><table class="tbl stack"><thead><tr><th scope="col">증상</th><th scope="col">대응</th></tr></thead><tbody>
            <tr><td>공개 사이트가 안 열림·화면 깨짐</td><td data-l="대응">Vercel → teacher-care → Deployments에서 직전 정상 배포로 Instant Rollback → 원인을 고친 PR로 복구</td></tr>
            <tr><td>공지·통계만 안 보임</td><td data-l="대응">위 ‘저장소’·‘공개 공지 API’ 확인. 안내·긴급 연락처는 그대로 열려요. 저장소가 돌아오면 저절로 회복</td></tr>
            <tr><td>오늘 기록 없음이 계속됨</td><td data-l="대응">‘통계 수집 API’ 응답 확인 → 공개 사이트를 직접 열어 보고(통계 요청을 막고) Vercel Logs의 /api/collect 상태 코드 확인</td></tr>
            <tr><td>운영자 화면이 잠김</td><td data-l="대응">teacher-care-admin → Settings → Deployment Protection이 ‘All Deployments’인지 확인</td></tr>
            <tr><td>데이터가 사라진 것 같음</td><td data-l="대응">지우지 말고 데이터 관리 → 보존 점검·요약 검증 → 필요하면 마지막 백업에서 ‘복원 점검’ 뒤 복원(병합이라 중복 없음)</td></tr>
          </tbody></table></div>
          <p class="help">자세한 순서: docs/admin-operations.md 11절</p>
        </section>
        <section class="card"><div class="card-head"><h2 class="card-title">운영 안내</h2></div>
          <ol class="steps">
            ${auth.mode === 'vercel'
              ? '<li>접속: vercel.com에 로그인된 브라우저에서 이 주소를 열면 바로 들어와요. Vercel 팀에 사람을 추가하면 그 사람도 들어올 수 있으니 팀 구성원을 늘릴 때 주의해요.</li>'
              : '<li>비밀번호 바꾸기: 저장소의 <code>node tools/admin-password-hash.js</code>로 새 값을 만들고 Vercel 운영자 프로젝트의 <code>ADMIN_PASSWORD_HASH</code>를 바꾼 뒤 다시 배포 → ‘모든 기기에서 로그아웃’.</li>'}
            <li>백업: 데이터 관리 → ‘전체 백업 내려받기’(한 달에 한 번, 두 곳 이상에 보관). 공개 저장소·공개 주소에는 올리지 않아요.</li>
            <li>삽화 추가: 사이트 assets/notice/에 파일을 넣고 notice.js·notice-shared.js 목록에 함께 등록(코드 배포 필요).</li>
            <li>링크 허용 주소 추가도 같은 두 파일을 함께 고쳐요.</li>
            <li>자세한 안내: 저장소 docs/admin-operations.md</li>
          </ol>
        </section>
      </div>
    </div>`;
  }

  // ───────────────────────── 정보 관리(전국 교육청 정보 최신성) ─────────────────────────
  // 저장소의 기존 점검 기록(ops-info.json)을 오늘(KST) 기준으로 나눠 보여 주기만 해요. 지원 정보를 고치거나 오류로 단정하지 않아요.
  const REVIEW_LABEL = { confirmed: '확인됨', changed: '변경 반영', partial: '일부 확인', 'no-change-found': '변화 없음', 'source-unavailable': '원문 확인 불가', conflict: '자료 간 불일치', 'not-reviewed': '점검 전' };
  const NEED_LABEL = { 'review-needed': '다시 확인 필요', 'source-unavailable': '원문 확인 불가' };
  function computeInfo(ops, today) {
    const L = ops.freshnessDays || { stable: 365, volatile: 180 };
    const soon = shiftDate(today, 30);
    const out = { overdue: [], needed: [], expired: [], ending: [], changed: [], stale: [], nextLate: [], upcoming: [], recent: [], regions: [], rotation: null, rounds: (ops.nationalReview && ops.nationalReview.rounds) || [] };
    const scan = (region, it, label, limit) => {
      const rec = { region, label };
      if (it.reviewBy && it.reviewBy <= today) out.overdue.push({ ...rec, date: it.reviewBy, what: '재확인일' });
      if (it.areasReviewBy && it.areasReviewBy <= today) out.overdue.push({ ...rec, date: it.areasReviewBy, what: '관할 재확인일' });
      if (it.reviewStatus && it.reviewStatus !== 'verified') out.needed.push({ ...rec, status: it.reviewStatus });
      if (it.validUntil) { if (it.validUntil < today) out.expired.push({ ...rec, date: it.validUntil }); else if (it.validUntil <= soon) out.ending.push({ ...rec, date: it.validUntil }); }
      if (it.sourceChangedAfter) out.changed.push({ ...rec, date: it.sourceChangedAfter[it.sourceChangedAfter.length - 1], verifiedAt: it.verifiedAt });
      ['verifiedAt', 'contactsVerifiedAt', 'areasVerifiedAt'].forEach(k => {
        if (it[k] && shiftDate(it[k], limit) < today) out.stale.push({ ...rec, date: it[k], limit, what: k === 'verifiedAt' ? '내용' : k === 'contactsVerifiedAt' ? '연락처' : '관할' });
      });
    };
    const counts = () => ['overdue', 'needed', 'expired', 'ending', 'changed', 'stale'].map(k => out[k].length);
    (ops.common.benefits || []).forEach(b => scan('공통', b, `회복·보호 ${b.label}`, L.stable));
    (ops.common.sources || []).forEach(x => scan('공통', x, `공통 근거: ${x.label}`, L.stable));
    // 순환 점검: 시작 주(월요일)부터 한 주에 한 묶음씩
    const rot = ops.nationalReview && ops.nationalReview.rotation;
    if (rot && rot.startWeekOf && rot.weeks && rot.weeks.length && today >= rot.startWeekOf) {
      const w = Math.floor((daysOf(rot.startWeekOf, today) - 1) / 7);
      const idx = w % rot.weeks.length;
      out.rotation = { index: idx, regions: rot.weeks[idx], weekFrom: shiftDate(rot.startWeekOf, w * 7), total: rot.weeks.length };
    }
    for (const r of ops.regions) {
      const before = counts();
      scan(r.short, r.region, `${r.short} 지역 안내 전체`, L.volatile);
      r.programs.forEach(p => scan(r.short, p, p.label, L.volatile));
      r.benefits.forEach(b => scan(r.short, b, `${b.label} 지역 기준`, L.volatile));
      r.sources.forEach(x => scan(r.short, { verifiedAt: x.verifiedAt, reviewStatus: x.reviewStatus }, `출처: ${x.label}`, L.volatile));
      const d = counts().map((n, i) => n - before[i]);
      const rv = r.review || {};
      if (rv.nextCheckAt && rv.nextCheckAt < today) out.nextLate.push({ region: r.short, date: rv.nextCheckAt });
      (rv.upcoming || []).forEach(u => {
        if (u.effectiveAt > today) out.upcoming.push({ region: r.short, ...u });
        else if (u.effectiveAt >= shiftDate(today, -60)) out.recent.push({ region: r.short, ...u });
      });
      out.regions.push({
        id: r.id, short: r.short, programs: r.programs.length, lastDetail: rv.lastDetailReviewAt || null, nextCheck: rv.nextCheckAt || null,
        nextLate: !!(rv.nextCheckAt && rv.nextCheckAt < today), statuses: rv.status || [], unresolved: rv.unresolved || [],
        overdue: d[0], needed: d[1], expired: d[2], ending: d[3], changed: d[4], stale: d[5],
        thisWeek: !!(out.rotation && out.rotation.regions.includes(r.id))
      });
    }
    const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    ['overdue', 'expired', 'ending', 'changed', 'stale', 'nextLate'].forEach(k => out[k].sort(byDate));
    out.upcoming.sort((a, b) => (a.effectiveAt < b.effectiveAt ? -1 : 1));
    out.recent.sort((a, b) => (a.effectiveAt < b.effectiveAt ? 1 : -1));
    return out;
  }

  function infoSummary(ops) {
    const head = '<div class="card-head"><h2 class="card-title" id="dash-info">정보 재확인</h2><a class="btn btn-secondary btn-sm" href="#/info">정보 관리로</a></div>';
    if (!ops || ops.error) return `<section class="card" aria-labelledby="dash-info">${head}<p class="box box-caution">점검 자료를 불러오지 못했어요. ${esc(ops && ops.error ? ops.error.message : '')}</p></section>`;
    const I = computeInfo(ops, kstToday());
    const n = (v, bad) => (v ? `<span class="${bad ? 'dot-bad' : 'dot-warn'}">${fmtN(v)}건</span>` : '<span class="dot-ok">없음</span>');
    return `<section class="card" aria-labelledby="dash-info">${head}
      <dl class="kv kv-tight">
        <dt>재확인 기한 지남</dt><dd>${n(I.overdue.length, true)}</dd>
        <dt>다시 확인 필요</dt><dd>${n(I.needed.length)}</dd>
        <dt>공식 기간 지남</dt><dd>${n(I.expired.length, true)} <span class="muted small">· 30일 안에 끝남 ${fmtN(I.ending.length)}건</span></dd>
        <dt>정기 점검 예정일 지남</dt><dd>${I.nextLate.length ? `<span class="dot-warn">${I.nextLate.map(x => esc(x.region)).join('·')}</span>` : '<span class="dot-ok">없음</span>'}</dd>
      </dl>
      <p class="help">오류로 확인된 것이 아니라 공식 자료로 다시 확인할 항목이에요. 확인 전에는 지원 정보를 고치지 않아요.</p>
    </section>`;
  }

  function itemTable(rows, cols, empty) {
    if (!rows.length) return `<p class="empty">${esc(empty || '없어요.')}</p>`;
    return `<div class="table-scroll"><table class="tbl stack"><thead><tr>${cols.map(c => `<th scope="col"${c.r ? ' class="r"' : ''}>${esc(c.h)}</th>`).join('')}</tr></thead><tbody>
      ${rows.map(r => `<tr>${cols.map((c, i) => `<td${c.r ? ' class="r"' : ''}${i ? ` data-l="${esc(c.h)}"` : ''}>${c.f(r)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>`;
  }

  async function pageInfo(main) {
    main.innerHTML = '<div class="page"><p class="boot">불러오는 중…</p></div>';
    const ops = await loadOps();
    const today = kstToday();
    const I = computeInfo(ops, today);
    const round = I.rounds.length ? I.rounds[I.rounds.length - 1] : null;
    const tile = (label, v, note, bad) => `<div class="tile"><p class="tile-label">${esc(label)}</p><p class="tile-value${v && bad ? ' is-alert' : ''}">${fmtN(v)}<span class="unit">건</span></p><p class="tile-sub">${note}</p></div>`;
    const chip = st => `<span class="chip${st === 'conflict' || st === 'source-unavailable' ? ' chip-warn' : ''}">${esc(REVIEW_LABEL[st] || st)}</span>`;
    const dd = d => esc(dotDate(d));
    const R = I.regions;
    const regionName = id => (ops.regions.find(x => x.id === id) || {}).short || id;
    main.innerHTML = `<div class="page">
      <div class="page-head"><div><h1 class="page-title">정보 관리</h1>
        <p class="page-meta">전국 교육청 지원 정보의 최신성 · 기준일 ${dd(today)}(KST) · 마지막 전국 정기 점검 ${round ? dd(round.date) : '기록 없음'} · 자료: 저장소 점검 기록</p></div>
        <div class="page-actions"><button type="button" class="btn btn-secondary" data-act="refresh">다시 계산</button></div></div>
      <div class="box box-info"><p><strong>재확인 필요는 오류가 아니에요.</strong> 아래 항목은 재확인 날짜가 지났거나, 근거 자료가 바뀌었거나, 공식 안내 기간이 끝나 <b>공식 자료로 다시 확인할 차례</b>인 것들이에요. 이 화면은 지원 정보를 바꾸지 않아요. 확인 결과 바꿀 내용이 있으면 기존 검증 절차(AGENTS.md 3절 · docs/maintenance/information-review-guide.md)대로 공식 근거와 함께 저장소에서 고쳐요.</p></div>
      <section class="tiles tiles-6" aria-label="확인할 항목 요약">
        ${tile('재확인 기한 지남', I.overdue.length, '운영자가 정한 재확인일(reviewBy)이 지났어요', true)}
        ${tile('다시 확인 필요', I.needed.length, '점검 때 공식 자료로 확정하지 못한 항목', false)}
        ${tile('근거 자료가 바뀜', I.changed.length, '확인한 뒤 근거 자료가 새로 게시·시행됐어요', false)}
        ${tile('확인일 오래됨', I.stale.length, `지역 ${fmtN(ops.freshnessDays.volatile)}일 · 공통 ${fmtN(ops.freshnessDays.stable)}일 기준`, false)}
        ${tile('공식 기간 지남', I.expired.length, '공식 안내의 운영·공제 기간이 끝났어요', true)}
        ${tile('30일 안에 기간 끝남', I.ending.length, `${dd(shiftDate(today, 30))}까지`, false)}
      </section>
      <section class="card uncap" aria-labelledby="in-regions"><div class="card-head"><h2 class="card-title" id="in-regions">지역별 점검 현황</h2><span class="card-sub">16개 시·도 · 점검 결과 분류는 마지막 정기 점검 기준</span></div>
        ${itemTable(R, [
          { h: '지역', f: r => `<b>${esc(r.short)}</b>${r.thisWeek ? ' <span class="chip chip-now">이번 주 점검</span>' : ''}` },
          { h: '마지막 정밀 점검', f: r => (r.lastDetail ? dd(r.lastDetail) : '<span class="muted">기록 없음</span>') },
          { h: '다음 점검 예정', f: r => (r.nextCheck ? `${dd(r.nextCheck)}${r.nextLate ? ' <span class="dot-warn">지남</span>' : ''}` : '-') },
          { h: '지원 항목', r: 1, f: r => fmtN(r.programs) },
          { h: '기한 지남', r: 1, f: r => (r.overdue ? `<span class="dot-bad">${fmtN(r.overdue)}</span>` : '0') },
          { h: '확인 필요', r: 1, f: r => fmtN(r.needed) },
          { h: '기간 지남·임박', r: 1, f: r => `${fmtN(r.expired)} · ${fmtN(r.ending)}` },
          { h: '점검 결과 분류', f: r => r.statuses.map(chip).join(' ') || '-' }
        ])}
        <p class="help">‘자료 간 불일치’는 공식 자료끼리 내용이 달라 담당 기관 확인이 남은 상태예요(사이트 정보가 틀렸다는 뜻이 아니에요). ‘원문 확인 불가’는 공식 원문을 열 수 없던 경우예요.</p>
      </section>
      <div class="grid-2">
        <section class="card" aria-labelledby="in-rot"><div class="card-head"><h2 class="card-title" id="in-rot">이번 주 순환 점검</h2><span class="card-sub">4주에 한 번 모든 지역</span></div>
          ${I.rotation ? `<p>${dd(I.rotation.weekFrom)} 주 · ${I.rotation.index + 1}/${I.rotation.total}주차 — <b>${esc(I.rotation.regions.map(regionName).join(' · '))}</b></p>` : '<p class="empty">순환 일정 기록이 없어요.</p>'}
          <p class="help">점검 방법: docs/maintenance/information-review-guide.md · 결과 기록: docs/audit/national-review-status.json(기록하면 다음 배포부터 이 화면에 반영돼요)</p>
        </section>
        <section class="card" aria-labelledby="in-up"><div class="card-head"><h2 class="card-title" id="in-up">변경 예정 법령·제도</h2><span class="card-sub">점검 기록의 시행 예정 자료</span></div>
          ${itemTable(I.upcoming, [
            { h: '시행일', f: u => `<b>${dd(u.effectiveAt)}</b>` },
            { h: '지역', f: u => esc(u.region) },
            { h: '자료 · 확인 결과', f: u => `${esc(u.title)}${u.result ? `<br><span class="muted small">${esc(u.result)}</span>` : ''}` }
          ], '시행 예정으로 기록된 자료가 없어요.')}
          ${I.recent.length ? `<h3 class="card-subhead">최근 60일 안에 시행됨</h3>${itemTable(I.recent, [{ h: '시행일', f: u => dd(u.effectiveAt) }, { h: '지역', f: u => esc(u.region) }, { h: '자료', f: u => esc(u.title) }])}` : ''}
        </section>
      </div>
      <section class="card" aria-labelledby="in-list"><div class="card-head"><h2 class="card-title" id="in-list">확인할 항목</h2><span class="card-sub">제목을 누르면 목록이 펼쳐져요</span></div>
        <details class="table-view"${I.overdue.length ? ' open' : ''}><summary>재확인 기한 지남 ${fmtN(I.overdue.length)}건</summary>
          ${itemTable(I.overdue, [{ h: '지역', f: x => esc(x.region) }, { h: '항목', f: x => esc(x.label) }, { h: '기한', f: x => `${dd(x.date)} <span class="muted small">${esc(x.what)}</span>` }])}</details>
        <details class="table-view"${I.expired.length ? ' open' : ''}><summary>공식 기간 지남 ${fmtN(I.expired.length)}건</summary>
          <p class="help">공개 화면의 해당 카드에는 ‘기간 확인 필요’ 안내가 자동으로 붙어요. 새 연도 공고·약관이 나왔는지 확인해요.</p>
          ${itemTable(I.expired, [{ h: '지역', f: x => esc(x.region) }, { h: '항목', f: x => esc(x.label) }, { h: '공식 기간 끝', f: x => dd(x.date) }])}</details>
        <details class="table-view"><summary>30일 안에 공식 기간 끝남 ${fmtN(I.ending.length)}건</summary>
          ${itemTable(I.ending, [{ h: '지역', f: x => esc(x.region) }, { h: '항목', f: x => esc(x.label) }, { h: '공식 기간 끝', f: x => dd(x.date) }])}</details>
        <details class="table-view"><summary>다시 확인 필요 ${fmtN(I.needed.length)}건</summary>
          ${itemTable(I.needed, [{ h: '지역', f: x => esc(x.region) }, { h: '항목', f: x => esc(x.label) }, { h: '상태', f: x => esc(NEED_LABEL[x.status] || x.status) }])}</details>
        <details class="table-view"><summary>근거 자료가 확인 뒤 바뀜 ${fmtN(I.changed.length)}건</summary>
          ${itemTable(I.changed, [{ h: '지역', f: x => esc(x.region) }, { h: '항목', f: x => esc(x.label) }, { h: '확인일 → 자료 갱신', f: x => `${dd(x.verifiedAt)} → ${dd(x.date)}` }])}</details>
        <details class="table-view"><summary>확인일 오래됨 ${fmtN(I.stale.length)}건</summary>
          ${itemTable(I.stale, [{ h: '지역', f: x => esc(x.region) }, { h: '항목', f: x => `${esc(x.label)} <span class="muted small">${esc(x.what)}</span>` }, { h: '확인일', f: x => `${dd(x.date)} <span class="muted small">(${fmtN(x.limit)}일 기준)</span>` }])}</details>
      </section>
      <section class="card" aria-labelledby="in-unres"><div class="card-head"><h2 class="card-title" id="in-unres">지역별 남은 확인 사항</h2><span class="card-sub">마지막 정기 점검이 남긴 메모</span></div>
        ${R.filter(r => r.unresolved.length).map(r => `<details class="table-view"><summary>${esc(r.short)} ${fmtN(r.unresolved.length)}건</summary><ul class="note-list">${r.unresolved.map(u => `<li>${esc(u)}</li>`).join('')}</ul></details>`).join('') || '<p class="empty">남은 확인 사항이 없어요.</p>'}
      </section>
      <section class="card" aria-labelledby="in-link"><div class="card-head"><h2 class="card-title" id="in-link">공식 자료 링크 상태</h2></div>
        <p>링크 접속 점검은 저장소 점검 도구(<code>node tools/check-all.js</code>, GitHub CI ‘Full legal and release regression’)가 배포 전에 해요. 그 결과를 이 화면에 저장하는 기능은 아직 없어서 여기에는 링크 상태를 표시하지 않아요(확인하지 않은 상태를 ‘정상’처럼 보이지 않게).</p>
      </section>
    </div>`;
  }

  // ───────────────────────── 운영 리포트 ─────────────────────────
  const RP_TYPES = [['week', '주간'], ['month', '월간'], ['year', '연간'], ['all', '전체 기간'], ['custom', '사용자 지정']];
  function reportRange(r, today) {
    if (r.type === 'week') {
      const ws = weekStart(r.week || today); const we = shiftDate(ws, 6);
      return { from: ws, to: we > today ? today : we, title: `${dotDate(ws)} ~ ${dotDate(we)} 주간`, ongoing: we > today };
    }
    if (r.type === 'month') {
      const m = r.month || today.slice(0, 7); const last = lastDayOf(m);
      return { from: `${m}-01`, to: last > today ? today : last, title: `${monthLabel(m)} 월간`, ongoing: last > today };
    }
    if (r.type === 'year') {
      const y = r.year || today.slice(0, 4);
      return { from: `${y}-01-01`, to: `${y}-12-31` > today ? today : `${y}-12-31`, title: `${y}년 연간`, ongoing: `${y}-12-31` > today };
    }
    if (r.type === 'all') return { all: true, title: '전체 기간' };
    const from = r.from || shiftDate(today, -29); const to = r.to || today;
    return { from, to, title: `${dotDate(from)} ~ ${dotDate(to)}`, ongoing: false };
  }
  function hiddenNote(data) {
    const h = data.hidden;
    if (!h || !h.items) return '';
    return `<p class="rank-more">5회 미만${h.complement ? ' 등' : ''} ${fmtN(h.items)}개 항목(합계 ${fmtN(h.count)}회)은 이름을 숨겼어요${h.complement ? ' · 숨긴 항목이 하나뿐이면 합계에서 값이 드러나 가장 작은 항목도 함께 숨겼어요' : ''}.</p>`;
  }
  function rankTable(data, o) {
    const opts = o || {};
    const rows = opts.limit ? data.rows.slice(0, opts.limit) : data.rows;
    const C = opts.compare;
    const unit = opts.unit || '건수';
    const body = rows.length ? `<div class="table-scroll"><table class="tbl stack"><thead><tr><th scope="col">항목</th><th scope="col" class="r">${esc(unit)}</th>${C ? '<th scope="col" class="r">비교 기간</th><th scope="col" class="r">변화</th>' : ''}</tr></thead><tbody>
      ${rows.map((r, i) => `<tr><td><span class="muted num">${i + 1}.</span> ${r.kind && opts.kindLabels ? `<span class="rank-kind">${esc(opts.kindLabels[r.kind] || r.kind)}</span>` : ''}${esc(r.label)}</td><td class="r" data-l="${esc(unit)}">${fmtN(r.count)}</td>${C ? `<td class="r" data-l="비교 기간">${r.prevSmall ? '5회 미만' : fmtN(r.prev)}</td><td class="r" data-l="변화">${esc(chgText(r.count, r.prev, r.prevSmall, opts.noRate) || '-')}</td>` : ''}</tr>`).join('')}
    </tbody></table></div>` : '<p class="empty">5회 이상 집계된 항목이 없어요.</p>';
    return body + hiddenNote(data);
  }
  const LIMITS_TEXT = [
    '방문자는 그날 처음 온 기기 수예요. 여러 날을 더한 값은 ‘일별 방문자 합계’이고, 기간 전체의 순 방문자 수가 아니에요.',
    '화면·항목을 연 횟수일 뿐이에요. 실제 상담 신청·피해 건수·지원 완료·수혜 인원으로 해석하지 않아요.',
    '‘선택한 교육청’은 이용자가 사이트에서 고른 지역이에요. 거주지나 접속 위치가 아니에요.',
    '추적 거부(GPC·DNT)를 켠 브라우저, 검색 로봇, 스크립트가 막힌 방문은 세지 않아 실제보다 적을 수 있어요.',
    '5회 미만 항목은 이름을 숨겼어요(소수 이용 보호). 조건을 겹친 표(지역 × 항목 등)는 만들지 않아요.',
    '수집 시작일 이전은 ‘데이터 없음’이에요. 없는 과거 값을 만들어 채우지 않았어요.',
    '증감률은 비교값이 10회 이상이고 두 기간이 같은 기준으로 수집됐을 때만 붙였어요.'
  ];
  // 게시 기간(공개 시작~끝)이 리포트 기간과 겹치는 공지. 임시 저장·보관함·게시 기록 없는 것은 빼요
  function noticesIn(list, from, to) {
    const s = Date.parse(from + 'T00:00:00+09:00'); const e = Date.parse(to + 'T23:59:59+09:00');
    return (list || []).filter(n => n.startAt && n.status !== 'draft' && n.status !== 'archived')
      .filter(n => Date.parse(n.startAt) <= e && (!n.endAt || Date.parse(n.endAt) >= s))
      .sort((a, b) => String(a.startAt).localeCompare(String(b.startAt)));
  }
  function periodDayTable(days) {
    if (!days || !days.length) return '<p class="empty">데이터 없음</p>';
    return `<div class="table-scroll"><table class="tbl"><thead><tr><th scope="col">날짜</th><th scope="col" class="r">방문자</th><th scope="col" class="r">방문</th><th scope="col" class="r">화면 조회</th><th scope="col" class="r">항목 조회</th></tr></thead><tbody>
      ${days.map(d => `<tr><td>${esc(dayLabel(d.date))}</td>${d.visitors == null ? '<td class="r muted" colspan="4">데이터 없음(수집 시작 전)</td>' : `<td class="r">${fmtN(d.visitors)}</td><td class="r">${fmtN(d.visits)}</td><td class="r">${fmtN(d.pageviews)}</td><td class="r">${fmtN(d.itemViews)}</td>`}</tr>`).join('')}
    </tbody></table></div>`;
  }

  async function pageReports(main) {
    const r = S.rp;
    const today = kstToday();
    const rg = reportRange(r, today);
    if (!main.querySelector('.page')) main.innerHTML = '<div class="page"><p class="boot">불러오는 중…</p></div>';
    else main.querySelector('.page').classList.add('is-loading');
    const eq = rg.all ? null : equivPrev(r.type === 'custom' ? 'custom' : r.type, rg.from, rg.to);
    const [stats, nl, ops] = await Promise.all([
      fetchStats(rg.all ? { range: 'all' } : { from: rg.from, to: rg.to, compare: 'custom', cfrom: eq.from, cto: eq.to }),
      api('/api/notices').catch(e => ({ error: e })),
      loadOps().catch(e => ({ error: e }))
    ]);
    const from = stats.from; const to = stats.to;
    const T = stats.totals; const cp = stats.compare; const P = cp && cp.hasData ? cp.totals : null;
    const noRate = !!(cp && cp.partial);
    const noData = !stats.since || stats.since > to;
    const perVisit = t => (t && t.visits ? Math.round(t.pageviews / t.visits * 10) / 10 : null);
    const sumRows = [['일별 방문자 합계', 'visitorsDailySum', '명'], ['방문', 'visits', '회'], ['화면 조회', 'pageviews', '회'], ['항목 조회', 'itemViews', '회']];
    const items = allItems(stats);
    const sinceY = Number((stats.since || today).slice(0, 4));
    const years = []; for (let y = Number(today.slice(0, 4)); y >= Math.min(sinceY, Number(today.slice(0, 4))); y--) years.push(String(y));
    const monthsOpt = monthOptions((stats.since || '').slice(0, 7) || null, today.slice(0, 7));
    const ns = S.auth && S.auth.namespace;
    const notices = nl && !nl.error ? noticesIn(nl.notices, from, to) : null;
    const updates = ops && !ops.error ? ops.updates.filter(u => u.date >= from && u.date <= to) : null;
    const notes = notesIn(from, to);
    const daily = stats.days && stats.span <= 62;
    const devRows = { rows: Object.entries(stats.devices.visits).map(([id, count]) => ({ id, label: stats.devices.labels[id] || id, count })).sort((x, y) => y.count - x.count), hidden: { items: 0, count: 0 } };
    S.report = { stats, rg, notices, updates, notes };

    main.innerHTML = `<div class="page report-page">
      <div class="page-head no-print"><div><h1 class="page-title">운영 리포트</h1>
        <p class="page-meta">고른 기간의 운영 기록을 한 장으로 모아요 · 인쇄(PDF 저장)하거나 CSV로 내려받을 수 있어요</p></div>
        <div class="page-actions"><button type="button" class="btn btn-secondary" data-rp="csv">리포트 CSV</button><button type="button" class="btn btn-primary" data-rp="print">인쇄 · PDF로 저장</button></div></div>
      <div class="filters no-print" role="group" aria-label="리포트 종류">
        <div class="seg seg-wrap">${RP_TYPES.map(([k, l]) => `<button type="button" data-rtype="${k}" aria-pressed="${r.type === k}">${l}</button>`).join('')}</div>
        <label class="range"${r.type === 'week' ? '' : ' hidden'}>그 주의 아무 날 <input type="date" id="rp-week" value="${esc(r.week || today)}" max="${esc(today)}"></label>
        <label class="range"${r.type === 'month' ? '' : ' hidden'}>월 <select class="select select-sm" id="rp-month">${monthsOpt.map(m => `<option value="${m}"${(r.month || today.slice(0, 7)) === m ? ' selected' : ''}>${esc(monthLabel(m))}</option>`).join('')}</select></label>
        <label class="range"${r.type === 'year' ? '' : ' hidden'}>연도 <select class="select select-sm" id="rp-year">${years.map(y => `<option value="${y}"${(r.year || today.slice(0, 4)) === y ? ' selected' : ''}>${y}년</option>`).join('')}</select></label>
        <form class="range" id="rp-range"${r.type === 'custom' ? '' : ' hidden'}>
          <label for="rp-from">시작</label><input type="date" id="rp-from" value="${esc(from)}" max="${esc(today)}">
          <label for="rp-to">끝</label><input type="date" id="rp-to" value="${esc(to)}" max="${esc(today)}">
          <button type="submit" class="btn btn-secondary btn-sm">적용</button>
        </form>
      </div>
      <article class="report" aria-labelledby="rp-title">
        <header class="report-head">
          <p class="report-brand">선생님 곁에 · 운영 리포트</p>
          <h2 class="report-title" id="rp-title">${esc(rg.title)}${rg.ongoing ? ' <span class="chip">진행 중</span>' : ''}</h2>
          <dl class="kv kv-tight small">
            <dt>집계 기간</dt><dd>${esc(dotDate(from))} ~ ${esc(dotDate(to))} (${fmtN(stats.span)}일, 한국 시간)${rg.ongoing ? ' · 오늘까지' : ''}</dd>
            <dt>비교 기간</dt><dd>${cp ? `${esc(dotDate(cp.from))} ~ ${esc(dotDate(cp.to))} (${fmtN(cp.days)}일)${!cp.hasData ? ' · 수집 시작 전이라 비교하지 않아요' : cp.partial ? ' · 일부만 수집돼 증감률을 붙이지 않아요' : ''}` : '없음(전체 기간)'}</dd>
            <dt>데이터</dt><dd>${ns === 'prod' ? '운영 데이터' : '검토용 데이터(운영과 분리)'} · 수집 시작 ${stats.since ? esc(dotDate(stats.since)) : '아직 없음'} · 만든 시각 ${esc(fmtKst(new Date().toISOString()))}</dd>
          </dl>
        </header>
        ${noData ? '<div class="box box-info"><p><strong>이 기간에는 수집된 이용 통계가 없어요.</strong> 수집 시작일 전 기간은 ‘데이터 없음’이에요.</p></div>' : ''}
        ${notes.length ? `<div class="box box-info notes"><p><strong>이 기간의 기록 참고</strong></p><ul class="note-list">${notes.map(n => `<li><b>${esc(dotDate(n.date))} · ${esc(n.kind)}</b> ${esc(n.text)}</li>`).join('')}</ul></div>` : ''}
        <section class="report-sec"><h3 class="report-h">1. 방문·조회 요약</h3>
          <div class="table-scroll"><table class="tbl"><thead><tr><th scope="col">지표</th><th scope="col" class="r">이번 기간</th>${P ? '<th scope="col" class="r">비교 기간</th><th scope="col" class="r">변화</th>' : ''}</tr></thead><tbody>
            ${sumRows.map(([l, k, u]) => `<tr><td>${esc(l)}</td><td class="r">${noData ? '데이터 없음' : fmtN(T[k]) + u}</td>${P ? `<td class="r">${fmtN(P[k])}${u}</td><td class="r">${esc(chgText(T[k], P[k], false, noRate) || '-')}</td>` : ''}</tr>`).join('')}
            <tr><td>방문당 화면 조회</td><td class="r">${perVisit(T) == null ? '-' : fmtN(perVisit(T)) + '회'}</td>${P ? `<td class="r">${perVisit(P) == null ? '-' : fmtN(perVisit(P)) + '회'}</td><td class="r">-</td>` : ''}</tr>
          </tbody></table></div>
        </section>
        <section class="report-sec"><h3 class="report-h">2. 기간별 이용 변화</h3>
          ${daily ? periodDayTable(stats.days) : `<p class="help">월별 합계(방문자는 일별 방문자 합계)</p>${periodTable(stats.months, 'month')}`}
          ${rg.all || r.type === 'year' ? `<h4 class="report-h4">연도별</h4>${periodTable(stats.years, 'year')}` : ''}
        </section>
        <div class="report-grid">
          <section class="report-sec"><h3 class="report-h">3. 인기 지원 정보 TOP 10</h3><p class="help">제도·상황·지원 유형 등을 펼쳐 본 횟수</p>${rankTable({ rows: items.rows, hidden: items.hidden }, { limit: 10, kindLabels: stats.kindLabels, compare: !!P, noRate, unit: '펼친 횟수' })}</section>
          <section class="report-sec"><h3 class="report-h">4. 급상승 콘텐츠</h3>${rg.all ? '<p class="empty">전체 기간 리포트에는 비교 기간이 없어요.</p>' : trendHtml(stats)}</section>
          <section class="report-sec"><h3 class="report-h">5. 메뉴별 화면 조회</h3>${rankTable(stats.pages, { compare: !!P, noRate, unit: '조회' })}</section>
          <section class="report-sec"><h3 class="report-h">6. 선택한 교육청</h3><p class="help">사이트에서 고른 지역(화면 조회 기준) · 거주지·접속 위치 아님</p>${rankTable(stats.regions, { compare: !!P, noRate, unit: '조회' })}</section>
          <section class="report-sec"><h3 class="report-h">7. 기기 · 유입 경로</h3>${rankTable(devRows, { unit: '방문' })}${rankTable(stats.referrers, { unit: '방문' })}</section>
          <section class="report-sec"><h3 class="report-h">8. 공지 게시 현황</h3>
            ${notices === null ? '<p class="box box-caution">공지 목록을 불러오지 못했어요.</p>' : itemTable(notices, [
              { h: '공지', f: n => esc(n.title || '(제목 없음)') },
              { h: '유형', f: n => esc(TYPE_LABEL[n.type] || n.type) },
              { h: '지금 상태', f: n => badge(n.state) },
              { h: '게시 기간(KST)', f: n => `${esc(fmtKst(n.startAt))} ~ ${n.endAt ? esc(fmtKst(n.endAt)) : '직접 종료할 때까지'}` }
            ], '이 기간에 게시된 공지가 없어요.')}
          </section>
        </div>
        <section class="report-sec"><h3 class="report-h">9. 주요 서비스 변경</h3>
          ${updates === null ? '<p class="box box-caution">변경 이력을 불러오지 못했어요.</p>' : itemTable(updates, [
            { h: '날짜', f: u => esc(dotDate(u.date)) },
            { h: '구분', f: u => `${esc(u.type)}${u.visibility === 'internal' ? ' <span class="muted small">(내부 기록)</span>' : ''}` },
            { h: '내용', f: u => esc(u.title) }
          ], '이 기간에 기록된 서비스 업데이트가 없어요.')}
          <p class="help">공개 사이트 ‘업데이트 내역’(data/updates.js)의 기록이에요. 운영자 화면·통계 기능 변경은 docs/admin-operations.md 13절에 있어요.</p>
        </section>
        <section class="report-sec"><h3 class="report-h">10. 수집 기준과 해석상 한계</h3>
          <ul class="note-list">${LIMITS_TEXT.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        </section>
      </article>
    </div>`;
    const reload = () => pageReports(main).catch(err => toast(err.message, true));
    main.onclick = e => {
      const t = e.target.closest('[data-rtype]');
      if (t) {
        r.type = t.dataset.rtype;
        if (r.type === 'custom') { r.from = r.from || from; r.to = r.to || to; }
        reload();
        return;
      }
      const b = e.target.closest('[data-rp]');
      if (!b) return;
      if (b.dataset.rp === 'print') window.print();
      if (b.dataset.rp === 'csv') downloadCsv(`teacher-care-report_${from}_${to}.csv`, reportCsv(S.report));
    };
    const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
    on('#rp-week', 'change', e => { if (e.target.value) { r.week = e.target.value; reload(); } });
    on('#rp-month', 'change', e => { r.month = e.target.value; reload(); });
    on('#rp-year', 'change', e => { r.year = e.target.value; reload(); });
    on('#rp-range', 'submit', e => {
      e.preventDefault();
      const f = $('#rp-from').value; const t = $('#rp-to').value;
      if (!f || !t || f > t) { toast('시작 날짜가 끝 날짜보다 늦지 않게 골라 주세요.', true); return; }
      r.from = f; r.to = t; reload();
    });
  }
  // 리포트 CSV(화면과 같은 숨김·증감률 규칙)
  function reportCsv(R) {
    const st = R.stats; const cp = st.compare; const P = cp && cp.hasData ? cp.totals : null; const noRate = !!(cp && cp.partial);
    const rows = [['선생님 곁에 운영 리포트', R.rg.title], ['집계 기간(KST)', `${st.from} ~ ${st.to}`], ['비교 기간(KST)', cp ? `${cp.from} ~ ${cp.to}${!cp.hasData ? ' (수집 시작 전)' : cp.partial ? ' (일부만 수집)' : ''}` : '없음'], []];
    rows.push(['요약', '이번 기간', ...(P ? ['비교 기간', '변화'] : [])]);
    [['일별 방문자 합계(중복 제거 아님)', 'visitorsDailySum'], ['방문', 'visits'], ['화면 조회', 'pageviews'], ['항목 조회', 'itemViews']].forEach(([l, k]) => rows.push([l, st.totals[k], ...(P ? [P[k], chgText(st.totals[k], P[k], false, noRate)] : [])]));
    rows.push([]);
    const add = (title, data, kindLabels) => {
      rows.push([title, '건수', ...(P ? ['비교 기간', '변화'] : [])]);
      data.rows.forEach(x => rows.push([(x.kind && kindLabels ? `[${kindLabels[x.kind] || x.kind}] ` : '') + x.label, x.count, ...(P ? [x.prevSmall ? '5회 미만' : x.prev, chgText(x.count, x.prev, x.prevSmall, noRate)] : [])]));
      if (data.hidden && data.hidden.items) rows.push([`5회 미만${data.hidden.complement ? ' 등' : ''} ${data.hidden.items}개 항목(이름 숨김)`, data.hidden.count]);
      rows.push([]);
    };
    const items = allItems(st);
    add('인기 지원 정보 TOP 10', { rows: items.rows.slice(0, 10), hidden: items.hidden }, st.kindLabels);
    if (st.trending && st.trending.rows.length) {
      rows.push(['급상승 콘텐츠', '이번 기간', '비교 기간', '늘어난 횟수', '증가율']);
      st.trending.rows.forEach(x => rows.push([`[${st.kindLabels[x.kind] || x.kind}] ${x.label}`, x.count, x.prevSmall ? '5회 미만' : x.prev, x.gain, x.rate == null ? '' : x.rate + '%']));
      rows.push([]);
    }
    add('메뉴별 화면 조회', st.pages);
    add('선택한 교육청(화면 조회 · 접속 위치 아님)', st.regions);
    if (R.notices) { rows.push(['게시된 공지', '유형', '게시 시작(KST)', '게시 끝(KST)']); R.notices.forEach(n => rows.push([n.title, TYPE_LABEL[n.type] || n.type, fmtKst(n.startAt), n.endAt ? fmtKst(n.endAt) : '직접 종료할 때까지'])); rows.push([]); }
    if (R.updates) { rows.push(['서비스 변경 날짜', '구분', '내용']); R.updates.forEach(u => rows.push([u.date, u.type + (u.visibility === 'internal' ? '(내부 기록)' : ''), u.title])); rows.push([]); }
    if (R.notes.length) { rows.push(['기록 참고 날짜', '구분', '내용']); R.notes.forEach(n => rows.push([n.date, n.kind, n.text])); rows.push([]); }
    rows.push(['해석상 한계']); LIMITS_TEXT.forEach(t => rows.push([t]));
    csvFoot(rows, st);
    return csv(rows);
  }

  // ───────────────────────── 공통 단추 ─────────────────────────
  document.addEventListener('click', async e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    if (act === 'refresh' || act === 'reload') { route(); return; }
    if (act === 'logout') {
      try { await api('/api/auth', { body: { action: 'logout' }, allow401: true }); } catch (ex) { /* 쿠키는 어차피 만료 */ }
      S.auth = null; closeEditorGuards();
      showLogin('로그아웃했어요.');
      return;
    }
    if (act === 'logout-all') {
      const ok = await confirmBox('모든 기기에서 로그아웃할까요?', '<p>이 브라우저를 포함해 운영자 화면에 로그인한 모든 기기의 로그인이 끝나요. 비밀번호를 바꿨거나 다른 기기에서 로그아웃을 잊었을 때 써요.</p>', '모두 로그아웃', true);
      if (!ok) return;
      try { await api('/api/auth', { body: { action: 'logout-all' } }); S.auth = null; showLogin('모든 기기에서 로그아웃했어요.'); } catch (ex) { if (ex.status !== 401) toast(ex.message, true); }
    }
  });

  // ───────────────────────── 시작 ─────────────────────────
  async function boot() {
    try {
      S.auth = await api('/api/auth', { allow401: true });
    } catch (e) {
      $('#app').innerHTML = `<div class="login"><div class="login-card"><h1>운영자 화면</h1><p class="box box-danger">${esc(e.message)}</p><button type="button" class="btn btn-secondary" data-act="reload-page">다시 시도</button></div></div>`;
      $('[data-act="reload-page"]').addEventListener('click', () => location.reload());
      return;
    }
    if (!S.auth.authenticated) {
      if (S.auth.mode === 'vercel') showLocked(S.auth.message || (S.auth.store !== 'ok' ? '저장소가 연결되지 않았어요.' : ''));
      else showLogin('');
      return;
    }
    shell();
    if (!location.hash) history.replaceState(null, '', '#/dashboard');
    lastHash = location.hash;
    route();
  }
  window.addEventListener('hashchange', onHashChange);
  boot();
})();
