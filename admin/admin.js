// 선생님 곁에 — 운영자 화면(대시보드 · 이용 분석 · 공지 관리 · 설정)
// - 모든 데이터는 같은 주소의 /api/*(서버 인증·요청 위조 검사)에서 받아요. 이 파일에는 비밀값이 없어요.
// - 시간은 모두 한국 시간(KST, UTC+9) 기준으로 보여 주고 입력받아요(이 컴퓨터의 시간대와 상관없어요).
// - 수치는 서버가 집계한 값만 보여 줘요. 수집 전 날짜는 0이 아니라 ‘데이터 없음’이에요.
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
    return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WD[d.getUTCDay()]})`;
  }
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
    an: { preset: 30, from: null, to: null, metric: 'visitors' },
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
  const LOG_LABEL = { create: '새로 씀', update: '수정', publish: '게시', pause: '게시 중지', end: '종료', archive: '보관함으로 옮김', restore: '보관함에서 되돌림', duplicate: '복제해 만듦', purge: '영구 삭제' };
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
  const NAV = [['dashboard', '대시보드'], ['analytics', '이용 분석'], ['notices', '공지 관리'], ['settings', '설정']];

  function shell() {
    const ns = S.auth && S.auth.namespace;
    $('#app').innerHTML = `<div class="shell">
      <aside class="nav" aria-label="운영자 메뉴">
        <div class="brand"><img src="assets/brand/logo-symbol.png" alt="" width="32" height="32"><div><span class="brand-name">선생님 곁에</span><span class="brand-sub">운영자 화면</span></div></div>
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
    if (['dashboard', 'analytics', 'notices', 'settings'].includes(p[0])) return { page: p[0] };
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
      else if (r.page === 'notices') await pageNotices(main);
      else if (r.page === 'editor') await pageEditor(main, r.id);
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
  async function loadStats(from, to) {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const j = await api('/api/stats?' + q.toString());
    S.stats = j;
    S.statsAt = new Date().toISOString();
    return j;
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
      return `<li><span class="rank-label">${kind}${esc(r.label)}</span><span class="rank-value">${esc(val)}</span>
        <span class="rank-track" aria-hidden="true"><span class="rank-fill" data-w="${(r.count / max * 100).toFixed(1)}"></span></span></li>`;
    }).join('');
    const none = !rows.length ? `<p class="empty">아직 5회 이상 조회된 항목이 없어요.</p>` : '';
    const more = o.limit && data.rows.length > o.limit ? `<p class="rank-more">외 ${fmtN(data.rows.length - o.limit)}개 항목 · 이용 분석에서 모두 볼 수 있어요</p>` : '';
    const hidden = data.hidden && data.hidden.items
      ? `<p class="rank-more">5회 미만 ${fmtN(data.hidden.items)}개 항목(합계 ${fmtN(data.hidden.count)}회)은 소수 이용이 드러나지 않게 이름을 숨겼어요</p>` : '';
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
      svg += `<text class="ax" x="${cx(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(shortDay(d.date))}</text>`;
    });
    // 마지막 값 하나만 막대 위에 적어요(나머지는 툴팁·표)
    let li = -1;
    for (let i = n - 1; i >= 0; i--) if (vals[i] != null) { li = i; break; }
    if (li >= 0) svg += `<text class="cap" x="${cx(li).toFixed(1)}" y="${(y(vals[li] || 0) - 6).toFixed(1)}" text-anchor="${li === n - 1 && slot < 30 ? 'end' : 'middle'}">${fmtN(vals[li])}</text>`;
    svg += `<line class="hover-line" x1="0" x2="0" y1="${M.t}" y2="${base}" visibility="hidden"/>`;

    const total = sumDays(days, metric);
    const label = `${metricLabel[metric]} 일별 추이, ${shortDay(days[0].date)}부터 ${shortDay(days[n - 1].date)}까지. 합계 ${total.value == null ? '데이터 없음' : fmtN(total.value)}. 왼쪽·오른쪽 화살표로 날짜별 값을 들을 수 있어요.`;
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
      const dt = document.createElement('span'); dt.className = 'tip-date'; dt.textContent = dayLabel(d.date);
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
    return `<details class="table-view"><summary>표로 보기</summary><div class="table-scroll"><table class="tbl">
      <thead><tr><th scope="col">날짜(KST)</th><th scope="col" class="r">방문자</th><th scope="col" class="r">방문</th><th scope="col" class="r">화면 조회</th><th scope="col" class="r">항목 조회</th></tr></thead>
      <tbody>${days.slice().reverse().map(d => `<tr><td>${esc(dayLabel(d.date))}</td>${['visitors', 'visits', 'pageviews', 'itemViews'].map(k => `<td class="r">${d[k] == null ? '<span class="muted">데이터 없음</span>' : fmtN(d[k])}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div></details>`;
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

  // ───────────────────────── 대시보드 ─────────────────────────
  async function pageDashboard(main) {
    main.innerHTML = '<div class="page"><p class="boot">불러오는 중…</p></div>';
    const [stats, nl] = await Promise.all([loadStats(), api('/api/notices').catch(e => ({ error: e }))]);
    if (nl && nl.notices) S.notices = nl.notices;
    const days = stats.days;
    const today = days[days.length - 1];
    const yday = days[days.length - 2];
    const d7 = days.slice(-7);
    const tile = (label, v, unit, subs, note) => `<div class="tile"><p class="tile-label">${esc(label)}</p>
      ${v.value == null ? '<p class="tile-value is-empty">데이터 없음</p>' : `<p class="tile-value">${fmtN(v.value)}<span class="unit">${unit}</span></p>`}
      <p class="tile-sub">${subs}</p>${note ? `<p class="tile-sub">${note}</p>` : ''}</div>`;
    const subOf = list => {
      const pv = sumDays(list, 'pageviews'); const vs = sumDays(list, 'visits');
      return pv.value == null ? '수집 시작 전' : `방문 <b>${fmtN(vs.value)}</b> · 화면 조회 <b>${fmtN(pv.value)}</b>`;
    };
    const partial = (list) => sumDays(list, 'visitors').partial ? '수집 시작일 이후만 더했어요' : '';
    const items = allItems(stats);
    const devTotal = Object.values(stats.devices.visits).reduce((a, b) => a + b, 0);
    const devRows = { rows: Object.entries(stats.devices.visits).map(([id, count]) => ({ id, label: stats.devices.labels[id] || id, count })).sort((a, b) => b.count - a.count), hidden: { items: 0, count: 0 } };

    main.innerHTML = `<div class="page">
      <div class="page-head">
        <div><h1 class="page-title">대시보드</h1>
          <p class="page-meta">한국 시간(KST) 기준 · 마지막 새로고침 ${esc(fmtKst(S.statsAt))} · 수집 시작 ${stats.since ? esc(stats.since.replace(/-/g, '.')) : '아직 없음'}</p></div>
        <div class="page-actions"><button type="button" class="btn btn-secondary" data-act="refresh">새로고침</button><a class="btn btn-primary" href="#/notices/new">공지 쓰기</a></div>
      </div>
      ${collectNote(stats)}
      <section class="tiles" aria-label="방문자 요약">
        ${tile('오늘 방문자', sumDays([today], 'visitors'), '명', subOf([today]))}
        ${tile('어제 방문자', sumDays([yday], 'visitors'), '명', subOf([yday]))}
        ${tile('최근 7일 · 일별 방문자 합계', sumDays(d7, 'visitors'), '명', subOf(d7), partial(d7))}
        ${tile('최근 30일 · 일별 방문자 합계', sumDays(days, 'visitors'), '명', subOf(days), partial(days))}
      </section>
      <p class="help">방문자는 그날 처음 온 기기 수예요. 7일·30일은 날마다의 방문자를 더한 값이라, 같은 기기가 이틀 오면 2로 세요(기간 전체의 중복 없는 방문자 수는 개인 식별 없이 셀 수 없어 지원하지 않아요).</p>
      <section class="card" aria-labelledby="dash-trend">
        <div class="card-head"><h2 class="card-title" id="dash-trend">최근 30일 추이</h2>${metricSeg(S.dashMetric, 'dmetric')}</div>
        <div id="dash-chart"></div>
        ${dailyTable(days)}
      </section>
      <div class="grid-2">
        <section class="card"><div class="card-head"><h2 class="card-title">많이 본 메뉴</h2><span class="card-sub">최근 30일 화면 조회</span></div><div class="rk">${rankHtml(stats.pages)}</div></section>
        <section class="card"><div class="card-head"><h2 class="card-title">많이 본 내용</h2><span class="card-sub">최근 30일 · 제도·상황 등을 펼친 횟수</span></div><div class="rk">${rankHtml(items, { limit: 8, kindLabels: stats.kindLabels })}</div></section>
        <section class="card"><div class="card-head"><h2 class="card-title">선택한 지역(교육청)</h2><span class="card-sub">사이트에서 고른 지역 · 접속 위치 아님</span></div><div class="rk">${rankHtml(stats.regions, { limit: 8 })}</div></section>
        <section class="card"><div class="card-head"><h2 class="card-title">기기</h2><span class="card-sub">최근 30일 방문 비율</span></div><div class="rk">${rankHtml(devRows, { percent: true, total: devTotal })}</div>
          <h3 class="card-subhead">유입 경로</h3><div class="rk">${rankHtml(stats.referrers, { limit: 6 })}</div></section>
      </div>
      ${noticeSummary(nl)}
    </div>`;
    applyBars(main);
    const draw = () => { const host = $('#dash-chart'); if (host) trendChart(host, days, S.dashMetric); };
    draw();
    onResize(draw);
    main.onclick = e => {
      const b = e.target.closest('[data-dmetric]');
      if (!b) return;
      S.dashMetric = b.dataset.dmetric;
      $$('[data-dmetric]', main).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      draw();
    };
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

  // ───────────────────────── 이용 분석 ─────────────────────────
  const UNSUPPORTED = [
    ['기간 전체의 순 방문자(중복 제거)', '기기를 날마다 구분하는 식별값을 저장하지 않아요. 7일·30일 값은 ‘일별 방문자 합계’로만 보여 줘요.'],
    ['수집 시작 전 기간', 'Vercel Web Analytics가 꺼져 있었고 다른 방문 기록도 없어 과거 수치를 만들 수 없어요(‘데이터 없음’).'],
    ['체류 시간 · 이탈률 · 이용 경로', '한 사람의 이동을 이어 붙여야 해서 수집하지 않아요.'],
    ['실제 접속 위치(시·도)', 'IP·위치를 쓰지 않아요. ‘선택한 지역’은 이용자가 사이트에서 고른 교육청이에요.'],
    ['검색어 · 체크리스트 선택 · 입력 내용', '민감할 수 있어 수집하지 않아요.'],
    ['외부 링크·전화 버튼 클릭', '이번 범위에서 수집하지 않아요(필요하면 같은 방식으로 건수만 추가할 수 있어요).'],
    ['5회 미만 항목·지역의 이름', '소수 이용이 드러나지 않게 이름을 숨기고 ‘5회 미만 n개’로 묶어요.']
  ];

  async function pageAnalytics(main) {
    const a = S.an;
    const today = kstToday();
    const to = a.preset ? today : (a.to || today);
    const from = a.preset ? shiftDate(today, -(a.preset - 1)) : (a.from || shiftDate(today, -29));
    if (!main.querySelector('.page')) main.innerHTML = '<div class="page"><p class="boot">불러오는 중…</p></div>';
    else main.querySelector('.page').classList.add('is-loading');
    const stats = await loadStats(from, to);
    const days = stats.days;
    const tot = k => sumDays(days, k);
    const tile = (label, v, unit) => `<div class="tile"><p class="tile-label">${esc(label)}</p>${v.value == null ? '<p class="tile-value is-empty">데이터 없음</p>' : `<p class="tile-value">${fmtN(v.value)}<span class="unit">${unit}</span></p>`}${v.partial ? '<p class="tile-sub">수집 시작일 이후만 더했어요</p>' : ''}</div>`;
    const devTotal = Object.values(stats.devices.visits).reduce((x, y) => x + y, 0);
    const devRows = { rows: Object.entries(stats.devices.visits).map(([id, count]) => ({ id, label: stats.devices.labels[id] || id, count })).sort((x, y) => y.count - x.count), hidden: { items: 0, count: 0 } };
    const devTable = `<details class="table-view"><summary>표로 보기</summary><div class="table-scroll"><table class="tbl"><thead><tr><th>기기</th><th class="r">방문</th><th class="r">방문자</th></tr></thead><tbody>
      ${['mobile', 'desktop', 'tablet'].map(k => `<tr><td>${esc(stats.devices.labels[k])}</td><td class="r">${fmtN(stats.devices.visits[k] || 0)}</td><td class="r">${fmtN(stats.devices.visitors[k] || 0)}</td></tr>`).join('')}
      </tbody></table></div></details>`;
    const kinds = Object.keys(stats.items);

    main.innerHTML = `<div class="page">
      <div class="page-head">
        <div><h1 class="page-title">이용 분석</h1>
          <p class="page-meta">${esc(from.replace(/-/g, '.'))} ~ ${esc(to.replace(/-/g, '.'))} · 한국 시간(KST) 기준 · 마지막 새로고침 ${esc(fmtKst(S.statsAt))} · 수집 시작 ${stats.since ? esc(stats.since.replace(/-/g, '.')) : '아직 없음'}</p></div>
        <div class="page-actions"><button type="button" class="btn btn-secondary" data-act="csv-daily">일별 CSV</button><button type="button" class="btn btn-secondary" data-act="csv-rank">항목별 CSV</button></div>
      </div>
      <div class="filters" role="group" aria-label="기간">
        <div class="seg">${[7, 30, 90].map(p => `<button type="button" data-preset="${p}" aria-pressed="${a.preset === p}">최근 ${p}일</button>`).join('')}<button type="button" data-preset="0" aria-pressed="${!a.preset}">직접 선택</button></div>
        <form class="range" id="range-form"${a.preset ? ' hidden' : ''}>
          <label for="r-from">시작</label><input type="date" id="r-from" value="${esc(from)}" max="${esc(today)}">
          <label for="r-to">끝</label><input type="date" id="r-to" value="${esc(to)}" max="${esc(today)}">
          <button type="submit" class="btn btn-secondary btn-sm">적용</button>
          <span class="help">최대 366일</span>
        </form>
      </div>
      ${collectNote(stats)}
      <section class="tiles" aria-label="기간 합계">
        ${tile('일별 방문자 합계', tot('visitors'), '명')}${tile('방문', tot('visits'), '회')}${tile('화면 조회', tot('pageviews'), '회')}${tile('항목 조회', tot('itemViews'), '회')}
      </section>
      <section class="card"><div class="card-head"><h2 class="card-title">일별 추이</h2>${metricSeg(a.metric, 'ametric')}</div><div id="an-chart"></div>${dailyTable(days)}</section>
      <div class="grid-2">
        <section class="card"><div class="card-head"><h2 class="card-title">메뉴별 화면 조회</h2></div><div class="rk">${rankHtml(stats.pages)}</div></section>
        <section class="card"><div class="card-head"><h2 class="card-title">선택한 지역(교육청)</h2><span class="card-sub">사이트에서 고른 지역 · 접속 위치 아님 · 화면 조회 기준</span></div><div class="rk">${rankHtml(stats.regions)}</div></section>
        ${kinds.map(k => `<section class="card"><div class="card-head"><h2 class="card-title">${esc(stats.kindLabels[k] || k)}</h2><span class="card-sub">펼쳐 본 횟수</span></div><div class="rk">${rankHtml(stats.items[k])}</div></section>`).join('')}
        <section class="card"><div class="card-head"><h2 class="card-title">기기</h2><span class="card-sub">방문 비율</span></div><div class="rk">${rankHtml(devRows, { percent: true, total: devTotal })}</div>${devTable}</section>
        <section class="card"><div class="card-head"><h2 class="card-title">유입 경로</h2><span class="card-sub">방문 기준 · 주소 대신 범주만</span></div><div class="rk">${rankHtml(stats.referrers)}</div></section>
      </div>
      <section class="card"><div class="card-head"><h2 class="card-title">지표 기준</h2></div>
        <dl class="kv">
          <dt>방문자</dt><dd>그날(한국 시간) 처음 사이트를 연 기기 수. 기기에 ‘마지막 방문 날짜’만 남겨 판단하고, 기기를 알아보는 값은 만들지 않아요.</dd>
          <dt>방문</dt><dd>브라우저 탭에서 사이트를 연 횟수(같은 탭에서 새로고침하면 다시 세지 않아요).</dd>
          <dt>화면 조회</dt><dd>홈·대응 절차·상황별 도움·회복·보호·지원 찾기 화면과 지역 선택 첫 화면을 본 횟수. 지역을 바꿔도 1회로 세요.</dd>
          <dt>항목 조회</dt><dd>제도·비교표·상황·지원 유형·대응 단계를 펼쳐 본 횟수(공유 주소의 benefit·compare·situ·type·step 값 기준).</dd>
          <dt>선택한 지역</dt><dd>이용자가 사이트에서 고른 교육청. 실제 접속 위치가 아니에요.</dd>
          <dt>제외</dt><dd>검색 로봇, 다른 사이트에서 보낸 요청, ‘추적 안 함(GPC·DNT)’을 켠 브라우저는 세지 않아요. 날짜별 기록은 400일 뒤 지워져요.</dd>
        </dl>
      </section>
      <section class="card"><div class="card-head"><h2 class="card-title">지원하지 않는 지표</h2><span class="card-sub">개인정보를 모으지 않는 설계라 일부러 빼 둔 것들이에요</span></div>
        <div class="table-wrap"><table class="tbl unsupported stack"><thead><tr><th scope="col">지표</th><th scope="col">상태 · 이유</th></tr></thead><tbody>
        ${UNSUPPORTED.map(([k, v]) => `<tr><td>${esc(k)}</td><td><span class="badge st-draft">미지원</span> ${esc(v)}</td></tr>`).join('')}
        </tbody></table></div>
      </section>
    </div>`;
    applyBars(main);
    const draw = () => { const host = $('#an-chart'); if (host) trendChart(host, days, a.metric); };
    draw();
    onResize(draw);
    main.onclick = e => {
      const p = e.target.closest('[data-preset]');
      if (p) {
        const v = Number(p.dataset.preset);
        if (!v) { a.preset = 0; a.from = from; a.to = to; $('#range-form').hidden = false; $$('[data-preset]', main).forEach(x => x.setAttribute('aria-pressed', String(x === p))); $('#r-from').focus(); return; }
        a.preset = v; pageAnalytics(main).catch(err => toast(err.message, true));
        return;
      }
      const m = e.target.closest('[data-ametric]');
      if (m) { a.metric = m.dataset.ametric; $$('[data-ametric]', main).forEach(x => x.setAttribute('aria-pressed', String(x === m))); draw(); return; }
      const act = e.target.closest('[data-act]');
      if (act && act.dataset.act === 'csv-daily') downloadCsv(`teacher-care-daily_${from}_${to}.csv`, dailyCsv(stats));
      if (act && act.dataset.act === 'csv-rank') downloadCsv(`teacher-care-items_${from}_${to}.csv`, rankCsv(stats));
    };
    $('#range-form').addEventListener('submit', e => {
      e.preventDefault();
      const f = $('#r-from').value; const t = $('#r-to').value;
      if (!f || !t || f > t) { toast('시작 날짜가 끝 날짜보다 늦지 않게 골라 주세요.', true); return; }
      a.preset = 0; a.from = f; a.to = t;
      pageAnalytics(main).catch(err => toast(err.message, true));
    });
  }

  // ── CSV(엑셀에서 한글이 깨지지 않게 BOM) ──
  function csvCell(v) {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // 수식으로 실행되지 않게
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  const csv = rows => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  function dailyCsv(stats) {
    const rows = [['날짜(KST)', '방문자(그날 처음 온 기기)', '방문(탭 세션)', '화면 조회', '항목 조회', '비고']];
    stats.days.forEach(d => rows.push([d.date, d.visitors, d.visits, d.pageviews, d.itemViews, d.visitors == null ? '데이터 없음(수집 시작 전)' : '']));
    rows.push([]);
    rows.push(['기간 합계', stats.totals.visitorsDailySum, stats.totals.visits, stats.totals.pageviews, stats.totals.itemViews, '방문자는 일별 방문자 합계(중복 제거 아님)']);
    rows.push(['수집 시작일', stats.since || '없음']);
    rows.push(['내려받은 시각(KST)', fmtKst(new Date().toISOString())]);
    return csv(rows);
  }
  function rankCsv(stats) {
    const rows = [['구분', '항목', '건수', '비고']];
    const add = (group, data, note) => {
      data.rows.forEach(r => rows.push([group, r.label, r.count, note || '']));
      if (data.hidden && data.hidden.items) rows.push([group, `5회 미만 ${data.hidden.items}개 항목(이름 숨김)`, data.hidden.count, '소수 이용 보호']);
    };
    add('메뉴(화면 조회)', stats.pages);
    add('선택한 지역(화면 조회)', stats.regions, '사이트에서 고른 지역 · 접속 위치 아님');
    Object.keys(stats.items).forEach(k => add(stats.kindLabels[k] + '(펼친 횟수)', stats.items[k]));
    Object.entries(stats.devices.visits).forEach(([k, v]) => rows.push(['기기(방문)', stats.devices.labels[k] || k, v, '']));
    Object.entries(stats.devices.visitors).forEach(([k, v]) => rows.push(['기기(방문자)', stats.devices.labels[k] || k, v, '']));
    add('유입 경로(방문)', stats.referrers);
    rows.push([]);
    rows.push(['기간(KST)', `${stats.from} ~ ${stats.to}`]);
    return csv(rows);
  }
  function downloadCsv(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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

  // ───────────────────────── 설정 ─────────────────────────
  async function pageSettings(main) {
    main.innerHTML = '<div class="page"><p class="boot">불러오는 중…</p></div>';
    const [auth, st] = await Promise.all([api('/api/auth', { allow401: true }), api('/api/stats?status=1').catch(e => ({ error: e }))]);
    S.auth = auth;
    const ok = (good, yes, no) => `<span class="${good ? 'dot-ok' : 'dot-bad'}">${esc(good ? yes : no)}</span>`;
    const pa = st && st.publicApi;
    main.innerHTML = `<div class="page">
      <div class="page-head"><div><h1 class="page-title">설정</h1><p class="page-meta">연결 상태는 이 화면을 연 시각(${esc(fmtKst(new Date().toISOString()))}) 기준이에요</p></div>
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
        <section class="card"><div class="card-head"><h2 class="card-title">서비스 연결</h2></div>
          ${st && st.error ? `<p class="box box-danger">상태를 확인하지 못했어요. ${esc(st.error.message)}</p>` : `<dl class="kv">
            <dt>저장 공간</dt><dd>${st.namespace === 'prod' ? '<span class="env-chip env-prod">운영</span> 공개 사이트와 같은 데이터' : '<span class="env-chip env-dev">검토용</span> 운영 데이터와 분리된 검토용 데이터예요'}</dd>
            <dt>저장소(Upstash Redis)</dt><dd>${ok(st.store.ok, `연결됨 · 응답 ${st.store.latencyMs}ms`, '연결 안 됨')}</dd>
            <dt>공개 공지 API</dt><dd>${pa ? ok(pa.ok, `응답함 · 지금 공개 중 ${pa.count}개`, `응답 없음${pa.status ? '(' + pa.status + ')' : ''}`) : '-'}<br><span class="muted small">${esc(pa ? pa.origin + '/api/notices' : '')}</span>${pa && !pa.ok ? '<br><span class="help">공개 사이트에 이 기능이 아직 배포되지 않았거나 저장소가 연결되지 않았을 수 있어요.</span>' : ''}</dd>
          </dl>`}
        </section>
        <section class="card"><div class="card-head"><h2 class="card-title">이용 통계 수집</h2></div>
          ${st && !st.error ? `<dl class="kv">
            <dt>수집 시작일</dt><dd>${st.since ? esc(st.since.replace(/-/g, '.')) + ' (KST)' : '아직 없음 — 공개 사이트 배포 후 첫 방문부터 집계돼요'}</dd>
            <dt>오늘 기록</dt><dd>${fmtN(st.todayEvents)}건</dd>
            <dt>보관 기간</dt><dd>날짜별 집계 ${st.retentionDays}일 뒤 자동 삭제</dd>
            <dt>모으는 것</dt><dd>날짜별 건수만: 화면·고른 지역·펼친 항목, 기기 종류(PC·모바일·태블릿), 유입 경로 범주, 그날 처음 온 기기 수</dd>
            <dt>모으지 않는 것</dt><dd>IP·쿠키·기기 식별값·검색어·체크 내용·입력 내용·전체 주소·접속 위치</dd>
          </dl>` : '<p class="empty">확인하지 못했어요.</p>'}
        </section>
        <section class="card"><div class="card-head"><h2 class="card-title">운영 안내</h2></div>
          <ol class="steps">
            ${auth.mode === 'vercel'
              ? '<li>접속: vercel.com에 로그인된 브라우저에서 이 주소를 열면 바로 들어와요. Vercel 팀에 사람을 추가하면 그 사람도 들어올 수 있으니 팀 구성원을 늘릴 때 주의해요.</li>'
              : '<li>비밀번호 바꾸기: 저장소의 <code>node tools/admin-password-hash.js</code>로 새 값을 만들고 Vercel 운영자 프로젝트의 <code>ADMIN_PASSWORD_HASH</code>를 바꾼 뒤 다시 배포 → ‘모든 기기에서 로그아웃’.</li>'}
            <li>삽화 추가: 사이트 assets/notice/에 파일을 넣고 notice.js·notice-shared.js 목록에 함께 등록(코드 배포 필요).</li>
            <li>링크 허용 주소 추가도 같은 두 파일을 함께 고쳐요.</li>
            <li>자세한 안내: 저장소 docs/admin-operations.md</li>
          </ol>
        </section>
      </div>
    </div>`;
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
