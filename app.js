// 선생님 곁에 — 교육활동 보호·대응 가이드
// 화면 렌더링 및 상태 관리 (바닐라 JS, 빌드 도구 없이 동작)
// 지역별 내용은 data/regions/*.js 에서만 가져와요. 이 파일에는 특정 시·도 이름이나 번호를 두지 않아요.
// 화면 역할: 홈 = 어디부터 · 대응 절차 = 지금 할 일(체크) · 상황별 도움 = 어떤 경우 · 회복·보호 = 내가 쓸 제도 · 지원 찾기 = 어디서 도움

const STORAGE_REGION = 'teacher-care-region';
// 공유 주소에서 ‘공통(지역 미선택)’을 뜻하는 region 값. 시·도 id로 쓰지 않아요
const COMMON_REGION = 'common';
const STORAGE_CHECKS = 'teacher-care-procedure-checks-v1'; // { '단계번호.항목id': true }
// 회복·보호 ‘지금 확인해 볼 일’과 상황별 ‘지금 해볼 일’의 체크(이 기기에만). { 'benefit:제도id.항목id': true, 'situ:상황id.항목id': true }
const STORAGE_ACTIONS = 'teacher-care-action-checks-v1';
// 예전 체크리스트 키. 삭제된 목록의 순번으로 저장돼 새 항목과 맞지 않아 옮기지 않고 지워요
const LEGACY_CHECK_KEYS = ['teacher-care-checks', 'icn-gyeote-checks'];
// 업데이트 알림(data/updates.js): 마지막으로 연 업데이트 내역의 최신 id / 닫은 상단 안내바의 업데이트 id만 저장해요(개인 정보·서버 전송 없음)
const STORAGE_UPDATE_SEEN = 'teacher-care-update-seen';
const STORAGE_UPDATE_BANNER = 'teacher-care-update-banner-closed';

const App = {
  state: {
    page: 'home',
    regionId: null,     // 선택한 시·도 id(REGIONS의 key). 없으면 전국 공통 안내만 보여요
    area: '',           // '내 교육지원청 찾기'에서 고른 시·군·구
    quick: null,        // 홈에서 펼친 상황
    step: 0,            // 대응 절차에서 선택한 단계
    situ: null,         // 상황별 도움에서 펼친 항목('group:' + 그룹 id 또는 'situ:' + 상황 id)
    filters: {},        // 상세 조건 { 그룹명: [선택값] }
    query: '',          // 상황별 도움 검색어(현재 세션에서만 유지)
    filterOpen: null,   // 상세 조건 영역을 연 상태(null이면 데스크톱은 펼침, 모바일은 접힘)
    supportType: 'all', // 지원 찾기에서 고른 도움 유형('related'는 상황별 도움에서 넘어온 관련 지원 묶음)
    related: null,      // { situId: 상황 stable id, ids: [지원 유형 id] }
    faqOpen: null,
    benefit: null,      // 회복·보호에서 펼친 제도 id(BENEFITS[].id)
    compare: null,      // 회복·보호에서 연 비교표 id(COMPARISONS[].id)
    checks: {},
    actionChecks: {},   // 행동 체크(STORAGE_ACTIONS)
    onboarding: false   // 첫 방문(저장된 지역·주소의 region 모두 없음)이면 지역 선택 첫 화면을 보여요
  },

  init() {
    this.state.regionId = initialRegionId();
    // 지역 선택 첫 화면은 저장된 지역도 없고 주소에도 region이 없을 때만(region=common이면 공통 화면으로 바로 가요)
    this.state.onboarding = !this.state.regionId && urlRegion() === undefined;
    this.state.checks = loadChecks();
    this.state.actionChecks = loadActionChecks();
    // 공유 주소: ?page=care&benefit=… 처럼 화면이 정해져 있으면 지역 선택 첫 화면 없이 그 화면으로 바로 가요(잘못된 값은 무시)
    const linked = applySharedQuery(this.state);
    if (linked) this.state.onboarding = false;
    // 운영자 공지(notice.js): 받기만 시작하고 화면은 기다리지 않아요. 세부 화면 공유 주소로 들어온 접속에는 자동 팝업을 띄우지 않아요
    if (window.TCNotice) TCNotice.start({ deepLink: linked && this.state.page !== 'home' });
    this.render();
    // 최초 진입: 지금 화면을 기록만 하고(replace) 새 항목은 만들지 않아요. 스크롤은 우리가 직접 맞춰요
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) { /* 무시 */ }
    this.recordHistory('replace');
    if (linked) this.scrollToTarget();
  },

  // 첫 화면에서 지역을 고르면 기존 저장 방식(setRegion) 그대로 저장하고 바로 홈으로 가요.
  // ‘지역 다시 선택’으로 다시 연 화면이면 그 기록을 새 지역 홈으로 바꿔요(뒤로가기 = 이전 지역 홈).
  // 지금 지역을 다시 고르면 setRegion이 아무것도 하지 않으니, 그 지역을 저장하고 원래 홈으로 돌아가요
  // (공유 주소로 들어와 화면 지역과 저장 지역이 다를 때도, 직접 고른 지역이 다음 방문에 이어지게)
  chooseRegion(id) {
    if (!REGIONS[id]) return;
    if (id === this.state.regionId) { storeSet(STORAGE_REGION, id); this.closeRegionChooser(true); return; }
    this.state.onboarding = false;
    this.state.page = 'home';
    this.setRegion(id, true);
    window.scrollTo(0, 0);
  },

  // 홈 연락처 카드의 ‘지역 다시 선택’과 헤더 지역 목록의 ‘지역 선택 화면 열기’: 처음 방문 때의 지역 선택 화면을 다시 열어요.
  // 저장된 지역·체크·교육지원청 선택은 그대로 두고(다른 지역을 고를 때만 setRegion이 바꿔요) 기록을 하나 쌓아,
  // 뒤로가기나 ‘돌아가기’로 연 화면(홈 또는 다른 메뉴)에 그대로 돌아와요. returnFocusId: 돌아온 뒤 초점을 둘 버튼
  openRegionChooser(returnFocusId) {
    if (!this.R) return;
    this._chooserFocus = returnFocusId || 'region-switch';
    this.saveScroll();
    this._navigating = true;
    this.setState({ onboarding: true, page: 'home' });
    this._navigating = false;
    window.scrollTo(0, 0);
    this.recordHistory('push');
    const title = document.getElementById('landing-title');
    if (title) title.focus({ preventScroll: true });
  },

  // 지역 선택 화면 닫기(돌아가기·Esc·지금 지역 다시 고르기). 이 화면을 연 기록이면 뒤로가기와 똑같이 돌아가
  // 같은 화면이 기록에 두 번 쌓이지 않아요. 돌아온 뒤 이 화면을 연 버튼(없으면 헤더 지역 버튼)에 초점을 둬요
  closeRegionChooser(reselected) {
    const R = this.R;
    if (!R) return;
    const focusId = this._chooserFocus || 'region-switch';
    const after = () => {
      if (reselected) this.showToast(R.name + ' 기준으로 안내해요');
      const btn = document.getElementById(focusId) || document.getElementById('region-dd-btn');
      if (btn) btn.focus({ preventScroll: true });
    };
    if (history.state && history.state.chooser) {
      this._afterRestore = after;
      history.back();
      return;
    }
    this._navigating = true;
    this.setState({ onboarding: false, page: 'home' });
    this._navigating = false;
    this.recordHistory('replace');
    after();
  },

  // 지역 없이 공통 대응부터 보기. ‘미선택’은 저장하지 않아 다음 새 방문에는 다시 지역 선택 화면이 나와요.
  // ‘지역 다시 선택’에서 눌렀으면 이 탭만 공통 화면이 되고 저장된 지역은 지우지 않아요(다음 방문은 그 지역)
  skipOnboarding() {
    this.nav('home', { onboarding: false, regionId: null, area: '', supportType: 'all', related: null });
  },

  // 현재 선택된 지역 데이터(없으면 null)
  get R() { return REGIONS[this.state.regionId] || null; },

  // 지역 변경은 기록을 하나 쌓아요(뒤로가기로 이전 지역으로 돌아가요). 지역은 localStorage에도 저장하고, 주소의 region도 바꿔요
  setRegion(id, replace) {
    const next = REGIONS[id] ? id : null;
    if (next === this.state.regionId) return;
    storeSet(STORAGE_REGION, next);
    this._navigating = true;
    this.setState({ regionId: next, area: '', supportType: 'all', related: null });
    this._navigating = false;
    if (!this._restoring) this.recordHistory(replace ? 'replace' : 'push');
    if (next) this.showToast(REGIONS[next].name + ' 기준으로 안내해요');
  },

  // from: 누른 컨트롤(onclick의 this). 넘기면 다시 그린 뒤에도 그 컨트롤이 화면의 같은 높이에 남고,
  // 키보드 초점이 있었으면 초점도 그 컨트롤로 돌아와요(holdPlace·restorePlace)
  setState(patch, from) {
    if (from) this.holdPlace(from);
    Object.assign(this.state, patch);
    this.render();
  },

  // ── 다시 그린 뒤에도 누른 자리 지키기 ──
  // render()는 #app 전체를 새로 그려요. 그러면 ① 누른 버튼이 새 요소로 바뀌어 키보드 초점이 문서 처음으로 가고,
  // ② 위쪽에 펼쳐 둔 내용이 접히면 같은 스크롤 위치에 전혀 다른 곳(푸터 등)이 보여요.
  // 누르기 직전 컨트롤의 화면 높이와 초점 여부를 적어 두었다가, 다시 그린 뒤 같은 컨트롤을 찾아 그 높이로 맞추고 초점을 돌려줘요.
  // 같은 컨트롤은 id로, id가 없으면 onclick·onchange가 같은 요소 중 몇 번째인지로 찾아요. 같은 화면·같은 지역에서만 맞춰요.
  holdPlace(el) {
    const attr = el.id ? '' : ['onclick', 'onchange'].find(a => el.hasAttribute(a));
    if (!el.isConnected || (!el.id && !attr)) return;
    const twins = attr ? [...document.querySelectorAll(el.tagName)].filter(x => x.getAttribute(attr) === el.getAttribute(attr)) : [];
    this._hold = {
      id: el.id, tag: el.tagName, attr, value: attr ? el.getAttribute(attr) : '', index: twins.indexOf(el),
      top: el.getBoundingClientRect().top, focused: document.activeElement === el,
      page: this.state.page, region: this.state.regionId
    };
  },

  restorePlace(h) {
    const S = this.state;
    if (!h || S.onboarding || S.page !== h.page || S.regionId !== h.region) return;
    const el = h.id ? document.getElementById(h.id)
      : [...document.querySelectorAll(h.tag)].filter(x => x.getAttribute(h.attr) === h.value)[h.index];
    if (!el || !el.getClientRects().length) return;
    const shift = el.getBoundingClientRect().top - h.top;
    if (Math.abs(shift) >= 1) window.scrollBy(0, shift);
    if (h.focused) el.focus({ preventScroll: true });
  },

  // 메뉴 이동. 다른 메뉴로 가면 브라우저 기록을 하나 쌓고(push), 같은 메뉴 안의 이동은 현재 기록만 바꿔요(replace).
  // 뒤로가기로 복원하는 중(_restoring)에는 기록을 건드리지 않아 기록이 꼬이지 않아요
  nav(page, patch) {
    const changed = page !== this.state.page;
    if (changed) this.saveScroll();
    this._navigating = true; // 다시 그리는 동안 주소 동기화(syncUrl)가 현재 기록을 덮어쓰지 않게
    this.setState({ page, ...patch });
    this._navigating = false;
    window.scrollTo(0, 0);
    if (!this._restoring) this.recordHistory(changed ? 'push' : 'replace');
  },

  // ── 브라우저 뒤로가기·앞으로가기(History API) + 공유 주소 ──
  // 주소(URL) = 공유할 수 있는 핵심 상태만: ?region=&page=&benefit=|situ=|type=|step=|compare= (경로 라우팅 없음 → 새로고침해도 404 없음)
  // 기록(history.state) = 탐색 중 세부 상태(관련 지원 묶음, 스크롤 위치 등). 검색어·체크·스크롤은 주소에 넣지 않아요
  historyState() {
    const S = this.state;
    // chooser: ‘지역 다시 선택’으로 연 지역 선택 화면(앞으로가기로 다시 열 수 있게 기록해요)
    return { tc: 1, page: S.page, region: S.regionId, chooser: !!(S.onboarding && S.regionId), step: S.step, benefit: S.benefit, situ: S.situ, compare: S.compare, supportType: S.supportType, related: S.related, scrollY: 0 };
  },

  recordHistory(mode) {
    try {
      const url = shareUrlOf(this.state, true);
      if (mode === 'push') history.pushState(this.historyState(), '', url);
      else history.replaceState({ ...this.historyState(), scrollY: (history.state && history.state.scrollY) || 0 }, '', url);
    } catch (e) { /* 기록을 못 남겨도 화면 이동은 그대로 돼요 */ }
  },

  // 같은 메뉴 안에서 바뀐 공유 상태(제도 펼침·지원 유형 등)는 새 기록 없이 주소만 맞춰요
  syncUrl() {
    if (this._navigating || this._restoring || !(history.state && history.state.tc)) return;
    const url = shareUrlOf(this.state, true);
    if (url === location.pathname + location.search) return;
    try { history.replaceState({ ...this.historyState(), scrollY: history.state.scrollY || 0 }, '', url); } catch (e) { /* 무시 */ }
  },

  // 공유 주소로 들어왔을 때 그 항목이 보이게
  scrollToTarget() {
    const S = this.state;
    const id = S.page === 'care' && S.compare ? 'compare'
      : S.page === 'care' && S.benefit ? 'bf-' + S.benefit
      : S.page === 'guide' && S.situ && S.situ.startsWith('situ:') ? 'situ-' + S.situ.slice(5)
      : S.page === 'support' && S.supportType !== 'all' ? 'support-results' : null;
    const el = id && document.getElementById(id);
    if (el) el.scrollIntoView({ block: 'start' });
  },

  // 다른 메뉴로 떠나기 전에 지금 위치를 현재 기록에 남겨 두면, 돌아왔을 때 그 자리로 가요
  saveScroll() {
    try {
      if (history.state && history.state.tc) history.replaceState({ ...history.state, scrollY: window.scrollY }, '');
    } catch (e) { /* 무시 */ }
  },

  restoreHistory(st) {
    // 지역 선택 화면을 ‘돌아가기’로 닫았을 때 돌아온 화면에서 할 일(초점·알림)
    const after = this._afterRestore;
    this._afterRestore = null;
    if (!st || !st.tc) {
      // 우리 기록이 아니면(본문 바로가기 #main 등) 그대로 둬요. 다만 ‘지역 다시 선택’ 화면은 닫아 그 앞 화면으로 돌아가요
      if (this.state.onboarding && this.R) {
        this._restoring = true;
        this.setState({ onboarding: false });
        this._restoring = false;
        if (after) after();
      }
      return;
    }
    const page = PAGES.some(([id]) => id === st.page) ? st.page : 'home';
    const step = Number.isInteger(st.step) && st.step >= 0 && st.step < STEPS.length ? st.step : 0;
    this._restoring = true;
    // 지역도 그 기록의 지역으로 돌려요(저장된 지역도 함께). 지역 기록이 없던 예전 항목은 지금 지역을 그대로 둬요.
    // 공통 화면(region 없음) 기록으로 돌아갈 때는 저장된 지역을 지우지 않아요(‘미선택’은 저장하지 않는 규칙과 같아요)
    const patch = {};
    if (st.region !== undefined) {
      const region = REGIONS[st.region] ? st.region : null;
      if (region !== this.state.regionId) { if (region) storeSet(STORAGE_REGION, region); patch.regionId = region; patch.area = ''; }
    }
    this.setState({
      ...patch, page, step, onboarding: !!st.chooser && !!REGIONS[st.region],
      benefit: st.benefit && benefitById(st.benefit) ? st.benefit : null,
      situ: typeof st.situ === 'string' ? st.situ : null,
      compare: st.compare && COMPARISONS.some(c => c.id === st.compare) ? st.compare : null,
      supportType: typeof st.supportType === 'string' ? st.supportType : 'all',
      related: st.related || null
    });
    this._restoring = false;
    window.scrollTo(0, st.scrollY || 0);
    if (after) after();
  },

  // 펼치고 접는 머리 버튼은 from(this)을 넘겨요. 하나만 펼치는 목록이라 위쪽이 접혀도 누른 머리가 제자리에 남아요
  toggle(key, value, from) {
    this.setState({ [key]: this.state[key] === value ? null : value }, from);
  },

  // 회복·보호의 제도 하나를 펼쳐서 보여 줘요(홈·상황별 도움·대응 절차·지원 찾기에서 들어와요)
  openBenefit(id) {
    if (!benefitById(id)) return;
    this.nav('care', { benefit: id });
    // render()는 동기라 바로 찾을 수 있어요. 화면이 바뀐 직후라 부드러운 스크롤 대신 바로 이동해요
    const el = document.getElementById('bf-' + id);
    if (el) el.scrollIntoView({ block: 'start' });
  },

  // 회복·보호 맨 위 ‘회복에 시간이 더 필요하다면’
  openRecovery() {
    this.nav('care', { benefit: null });
    const el = document.getElementById('recovery');
    if (el) el.scrollIntoView({ block: 'start' });
  },

  // 지원 찾기의 한 유형으로(지역을 고르지 않았으면 지원 찾기의 지역 선택 화면이 보여요)
  openSupport(typeId) {
    this.nav('support', { supportType: typeId || 'all', related: null });
  },

  // ── 지원 찾기 검색: 현재 유형 안의 카드만 거르고, 입력창은 다시 그리지 않아요(한글 조합 보호) ──
  filterSupport(value) {
    this._supQuery = String(value || '');
    const terms = guideSearchTerms(this._supQuery);
    let shown = 0;
    document.querySelectorAll('[data-sp]').forEach(el => {
      const hit = !terms.length || terms.every(t => normalizeGuideSearch(el.dataset.sp).includes(t));
      el.hidden = !hit;
      if (hit) shown++;
    });
    const count = document.getElementById('sup-count');
    if (count) count.textContent = terms.length ? `지원 ${shown}건을 찾았어요` : '';
    statsCall('search', 'support', terms.length ? this._supQuery : '', shown);
    const empty = document.getElementById('sup-empty');
    if (empty) empty.hidden = shown > 0;
    const clear = document.getElementById('sup-search-clear');
    if (clear) clear.hidden = !terms.length;
  },

  clearSupportSearch() {
    const el = document.getElementById('sup-search');
    if (el) {
      el.value = '';
      el.focus({ preventScroll: true });
    }
    this.filterSupport('');
  },

  // ── 회복·보호 제도 검색 ──
  // 입력창은 다시 그리지 않고 카드 표시만 바꿔요(한글 조합 중 자모가 흩어지지 않게). 검색어는 이 세션에서만 기억해요
  onCareInput(e) {
    this.filterCare(e.target.value);
  },

  filterCare(value) {
    this._careQuery = String(value || '');
    const terms = guideSearchTerms(this._careQuery);
    let shown = 0;
    document.querySelectorAll('[data-bf]').forEach(el => {
      const hit = !terms.length || matchesBenefit(benefitById(el.dataset.bf), terms);
      el.hidden = !hit;
      if (hit) shown++;
    });
    document.querySelectorAll('.care-cat').forEach(sec => { sec.hidden = !sec.querySelector('[data-bf]:not([hidden])'); });
    const count = document.getElementById('care-count');
    if (count) count.textContent = terms.length ? `제도 ${shown}개를 찾았어요` : '';
    statsCall('search', 'care', terms.length ? this._careQuery : '', shown);
    const empty = document.getElementById('care-empty');
    if (empty) empty.hidden = shown > 0;
    const clear = document.getElementById('care-search-clear');
    if (clear) clear.hidden = !terms.length;
  },

  clearCareSearch() {
    const el = document.getElementById('care-search');
    if (el) {
      el.value = '';
      el.focus({ preventScroll: true });
    }
    this.filterCare('');
  },

  // 상황 검색어가 제도 이름일 때: 회복·보호의 제도 검색으로 옮겨요(두 검색의 결과는 섞지 않아요)
  searchCare(query) {
    this._careQuery = String(query || '');
    this.nav('care', { benefit: null });
    const el = document.getElementById('care-search');
    if (el) el.scrollIntoView({ block: 'center' });
  },

  // 홈의 특정 영역으로 이동(다른 화면이면 홈으로 먼저 이동)
  goHome(id) {
    if (this.state.page !== 'home') this.nav('home');
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth' });
      const focusable = el.querySelector('select, button');
      if (focusable) focusable.focus({ preventScroll: true });
    });
  },

  // 대표번호 없이 학교급별 번호만 있는 지역의 헤더 ☎: 홈 연락처 카드로 옮기고 첫 번호에 초점을 둬요(학교급을 고르게)
  goContacts() {
    if (this.state.page !== 'home') this.nav('home');
    requestAnimationFrame(() => {
      const el = document.getElementById('contacts');
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const first = el.querySelector('a[href^="tel:"]');
      if (first) first.focus({ preventScroll: true });
    });
  },

  // ── 대응 절차 체크 ──
  toggleCheck(step, id) {
    const key = step + '.' + id;
    const checks = { ...this.state.checks };
    if (checks[key]) delete checks[key]; else checks[key] = true;
    storeSet(STORAGE_CHECKS, JSON.stringify(checks));
    // 행동 체크(toggleAction)와 같은 방식: 다시 그린 뒤 같은 체크박스에 초점을 둬요
    this._focusId = `chk-${step}-${id}`;
    this.setState({ checks });
  },

  resetChecks(step) {
    const checks = { ...this.state.checks };
    Object.keys(checks).filter(k => k.startsWith(step + '.')).forEach(k => delete checks[k]);
    storeSet(STORAGE_CHECKS, Object.keys(checks).length ? JSON.stringify(checks) : null);
    this.setState({ checks });
  },

  // ── 내 교육지원청 찾기: 시·군·구 선택 ──
  // 검색창과 같은 방식으로 선택 상자는 다시 그리지 않고 결과 칸만 바꿔요.
  // 화면 전체를 다시 그리면 선택 상자가 새로 만들어져 키보드 초점이 사라지고, 화살표 키로 차례로 살펴볼 수 없어요
  setArea(value) {
    this.state.area = String(value || '');
    const grid = document.querySelector('#finder .finder-grid');
    const box = document.createElement('div');
    if (grid && this.state.page === 'home') box.innerHTML = T(this.renderFinder());
    const now = grid && grid.lastElementChild;
    const next = box.querySelector('.finder-grid') && box.querySelector('.finder-grid').lastElementChild;
    if (!now || !next || now.tagName === 'SELECT' || next.tagName === 'SELECT') { this.render(); return; }
    // 결과끼리 바뀌면 안내 영역(aria-live)은 그대로 두고 내용만 바꿔야 화면 낭독기가 새 결과를 읽어 줘요
    if (now.classList.contains('result') && next.classList.contains('result')) now.innerHTML = next.innerHTML;
    else now.replaceWith(next);
  },

  progress(step) {
    const items = STEP_DETAIL[step].checks;
    return { done: items.filter(c => this.state.checks[step + '.' + c.id]).length, total: items.length };
  },

  // ── 상황별 도움 상세 조건 ──
  toggleFilter(group, opt, from) {
    const f = { ...this.state.filters };
    const set = new Set(f[group] || []);
    if (!set.has(opt)) {
      const gi = FILTER_DEFS.findIndex(d => d.g === group);
      if (gi >= 0) statsCall('filter', gi, FILTER_DEFS[gi].opts.indexOf(opt));
    }
    set.has(opt) ? set.delete(opt) : set.add(opt);
    if (set.size) f[group] = [...set]; else delete f[group];
    this.setState({ filters: f, situ: null }, from);
  },

  clearFilters() { this.setState({ filters: {}, situ: null }); },

  // ── 상황별 도움 검색 ──
  // 입력창은 다시 그리지 않아요. 한글은 조합 중인 <input>이 바뀌면 자모가 흩어지므로
  // 검색어가 바뀌면 필터 개수와 결과 영역만 새로 그려요(refreshGuideResults).
  onGuideInput(e) {
    if (e.isComposing || this._guideComposing) this.previewGuideQuery(e.target.value);
    else this.setGuideQuery(e.target.value);
  },

  guideCompositionStart() { this._guideComposing = true; },

  guideCompositionEnd(e) {
    this._guideComposing = false;
    this.setGuideQuery(e.target.value);
  },

  // 조합 중인 글자(예: '담임'을 치는 중의 '담이')는 결과가 있을 때만 미리 보여 주고,
  // 0건이면 이전 결과를 그대로 둬요. 조합이 끝나면(compositionend) 확정된 검색어로 다시 그려요.
  previewGuideQuery(value) {
    if (!this.guideMatches(value).length) return;
    this.setGuideQuery(value);
  },

  setGuideQuery(value) {
    const query = String(value || '');
    if (query === this.state.query) return;
    this.state.query = query;
    this.state.situ = null;
    this.refreshGuideResults();
    statsCall('search', 'guide', guideSearchTerms(query).length ? query : '', guideSearchTerms(query).length ? this.guideMatches(query).length : 0);
  },

  clearGuideSearch() {
    const el = document.getElementById('guide-search');
    if (el) {
      el.value = '';
      el.focus({ preventScroll: true });
    }
    this._guideComposing = false;
    this.setGuideQuery('');
  },

  // 검색창은 그대로 두고 필터 개수·결과·지우기 버튼만 갱신해요. 화면 구조가 다르면 전체를 다시 그려요.
  refreshGuideResults() {
    const rows = document.getElementById('guide-filter-rows');
    const results = document.getElementById('guide-results');
    const clear = document.getElementById('guide-search-clear');
    if (this.state.page !== 'guide' || !rows || !results || !clear) {
      this.render();
      return;
    }
    rows.innerHTML = T(this.guideFilterRowsHtml());
    results.innerHTML = T(this.guideResultsHtml());
    clear.hidden = guideSearchTerms(this.state.query).length === 0;
  },

  clearGuideTools() {
    this.setState({ query: '', filters: {}, situ: null });
  },

  showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), 1600);
  },

  render() {
    const S = this.state;
    const R = this.R;
    const hold = this._hold;
    this._hold = null;
    document.body.classList.toggle('is-landing', S.onboarding);
    // 헤더를 다시 그리면 지역 변경 메뉴는 닫힌 상태로 그려져요. 시트가 열려 있던 경우의 본문 스크롤 잠금도 함께 풀어요
    document.body.classList.remove('region-sheet-open');
    if (S.onboarding) {
      document.getElementById('app').innerHTML = this.renderLanding();
      this.afterRender();
      return;
    }
    // 공통 데이터의 {HOT}·{LEGAL} 등 지역 토큰을 현재 지역 값(미선택 시 중립 문구)으로 치환
    document.getElementById('app').innerHTML = T(`
      <a class="skip-link" href="#main">본문 바로가기</a>
      ${this.renderHeader()}
      ${UpdateUI.strip()}
      <main id="main">
        <div class="print-head" id="print-head"></div>
        ${S.page === 'home' ? this.renderHome() : ''}
        ${S.page === 'proc' ? this.renderProc() : ''}
        ${S.page === 'guide' ? this.renderGuide() : ''}
        ${S.page === 'care' ? this.renderCare() : ''}
        ${S.page === 'support' ? this.renderSupport() : ''}
      </main>
      ${this.renderFooter()}
      ${this.renderBottomNav()}
      <div id="toast" class="toast" role="status" aria-live="polite"></div>
    `);
    // 회복·보호 검색어가 있으면 다시 그린 뒤에도 같은 결과를 보여 줘요
    if (S.page === 'care' && this._careQuery) this.filterCare(this._careQuery);
    if (S.page === 'support' && this._supQuery) this.filterSupport(this._supQuery);
    this.syncUrl();
    // 큰 글자에서 헤더가 여러 줄로 접히는지 재요(누른 자리 복원보다 먼저: 헤더 높이가 정해진 뒤에 자리를 맞춰요)
    this.fitHeader();
    // 체크박스를 누른 뒤 다시 그려도 키보드 포커스가 그 자리에 남게
    if (this._focusId) {
      const el = document.getElementById(this._focusId);
      if (el) el.focus({ preventScroll: true });
      this._focusId = null;
    }
    // 펼침 머리·칩·단계 버튼을 누른 경우: 누른 버튼을 같은 화면 높이에 두고 초점을 돌려줘요
    this.restorePlace(hold);
    this.afterRender();
  },

  // 다시 그린 뒤: 이용 통계(stats.js — 화면·항목 건수만)와 운영자 공지(notice.js — 처음 본 홈에서만 자동 팝업)에 지금 화면을 알려요.
  // 두 파일이 없거나 실패해도 화면은 그대로예요
  afterRender() {
    try { if (window.TCStats) TCStats.view(this.state); } catch (e) { /* 무시 */ }
    try { if (window.TCNotice) TCNotice.afterRender(this.state); } catch (e) { /* 무시 */ }
  },

  // 비교표를 열면 아래에 펼쳐 둔 제도는 접어요(주소가 지금 보는 비교표를 가리키게)
  toggleCompare(id, from) {
    const on = this.state.compare !== id;
    this.setState({ compare: on ? id : null, benefit: on ? null : this.state.benefit }, from);
  },

  // ── 행동 체크(이 기기에만, 체크 여부만 저장) ──
  toggleAction(key, inputId) {
    const checks = { ...this.state.actionChecks };
    if (checks[key]) delete checks[key]; else checks[key] = true;
    storeSet(STORAGE_ACTIONS, Object.keys(checks).length ? JSON.stringify(checks) : null);
    this._focusId = inputId;
    this.setState({ actionChecks: checks });
  },

  actionList(scope, ownerId, items, title) {
    if (!items || !items.length) return '';
    const rows = items.map(a => {
      const key = `${scope}:${ownerId}.${a.id}`;
      const inputId = `act-${scope}-${ownerId}-${a.id}`;
      const done = !!this.state.actionChecks[key];
      return `<li><label class="check ${done ? 'done' : ''}" for="${inputId}"><input type="checkbox" id="${inputId}" ${done ? 'checked' : ''} onchange="App.toggleAction('${key}', '${inputId}')"><span>${a.t}</span></label></li>`;
    }).join('');
    const n = items.filter(a => this.state.actionChecks[`${scope}:${ownerId}.${a.id}`]).length;
    return `
      <div class="block act-box act-${scope}">
        <p class="block-title act-title">${title} <span class="act-count">${n}/${items.length}</span></p>
        <ul class="check-list act-list">${rows}</ul>
        <p class="block-desc">제출 서류가 아니라 스스로 확인해 볼 항목이에요. 체크는 이 기기에만 저장되고 서버로 보내지 않아요.</p>
      </div>
    `;
  },

  // ── 링크 복사·인쇄 ──
  // 상세 하단의 작은 도구 묶음. url은 공유 주소(지역·화면·항목만, 개인 체크는 넣지 않아요)
  // withFeedback: 상황·제도·지원 유형 상세에만 한 줄짜리 의견 링크를 붙여요(의견 양식 주소가 있을 때만)
  shareTools(state, label, withFeedback) {
    const url = shareUrlOf(state, false);
    return `
      <div class="share-row">
        <button type="button" class="tool-btn" data-url="${escapeAttr(url)}" onclick="App.copyLink(this.dataset.url)" aria-label="${escapeAttr(label)} 링크 복사">링크 복사</button>
        <button type="button" class="tool-btn" data-title="${escapeAttr(label)}" onclick="App.printTarget(this)" aria-label="${escapeAttr(label)} 인쇄하기">인쇄하기</button>
      </div>
      ${withFeedback ? feedbackLine(state, label) : ''}
    `;
  },

  async copyLink(url) {
    statsCall('ux', 'share');
    try {
      await navigator.clipboard.writeText(url);
      this.showToast('링크를 복사했어요.');
    } catch (e) {
      if (copyWithSelection(url)) this.showToast('링크를 복사했어요.');
      else window.prompt('아래 링크를 길게 눌러 복사하세요.', url);
    }
  },

  // 이 내용만 인쇄: 버튼이 속한 상세([data-print])만 남기고 형제 영역은 인쇄에서 숨겨요. 상세 안의 접힌 근거도 펼쳐서 인쇄해요
  printTarget(btn) {
    statsCall('ux', 'print');
    const target = btn.closest('[data-print]');
    if (!target) { window.print(); return; }
    preparePrint(target, btn.dataset.title);
    window.print();
  },

  // ══════════════ 공통 부품 ══════════════
  // 헤더 지역 선택: 기본 select 대신 사이트 디자인에 맞춘 listbox(동작은 RegionMenu, 변경은 App.setRegion)
  renderRegionSelect() {
    const cur = this.state.regionId;
    const opts = REGION_LIST.map(id => `
      <li id="region-opt-${id}" class="region-dd-opt" role="option" aria-selected="${cur === id}" aria-label="${REGIONS[id].short}" data-id="${id}"
        onclick="RegionMenu.pick('${id}')" onmousemove="RegionMenu.hover(event, '${id}')">
        <span class="region-dd-name">${REGIONS[id].short}</span><span class="region-dd-check" aria-hidden="true">✓</span>
      </li>
    `).join('');
    // PC(769px 이상)는 버튼 아래 4열 상자, 768px 이하는 화면 아래에서 올라오는 시트(제목·닫기·배경). 목록·키보드 동작은 같아요
    return `
      <div class="region-dd ${cur ? '' : 'empty'}" id="region-dd">
        <button type="button" class="region-dd-btn" id="region-dd-btn" aria-haspopup="listbox" aria-expanded="false"
          aria-controls="region-dd-list" aria-label="근무 지역: ${cur ? REGIONS[cur].short : '선택 안 함'}"
          onclick="RegionMenu.toggle()" onkeydown="RegionMenu.buttonKey(event)">
          <span>${cur ? REGIONS[cur].short : '지역 선택'}</span><span class="region-dd-caret" aria-hidden="true"></span>
        </button>
        <div class="region-dd-backdrop" id="region-dd-backdrop" hidden onclick="RegionMenu.close(true)"></div>
        <div class="region-dd-panel" id="region-dd-panel" hidden aria-labelledby="region-dd-title">
          <div class="region-dd-head">
            <p class="region-dd-title" id="region-dd-title">지역 변경</p>
            <button type="button" class="region-dd-close" id="region-dd-close" aria-label="지역 변경 닫기" onclick="RegionMenu.close(true)" onkeydown="RegionMenu.closeKey(event)"><span aria-hidden="true">×</span></button>
          </div>
          <ul class="region-dd-list" id="region-dd-list" role="listbox" aria-label="근무 지역" tabindex="-1"
            onkeydown="RegionMenu.listKey(event)">${opts}</ul>
          ${cur ? `<button type="button" class="region-dd-more" id="region-dd-more" onclick="RegionMenu.openChooser()" onkeydown="RegionMenu.moreKey(event)">지역 선택 화면 열기</button>` : ''}
        </div>
      </div>
    `;
  },

  // 지역이 아직 없을 때 보여 주는 선택 버튼
  renderRegionPicker(title) {
    const btns = REGION_LIST.map(id =>
      `<button class="region-pick" onclick="App.setRegion('${id}')">${REGIONS[id].short}</button>`
    ).join('');
    return `
      <div class="region-picker" id="region-picker">
        <p class="region-picker-title">${title}</p>
        <div class="region-pick-row">${btns}</div>
      </div>
    `;
  },

  // ── 지역 연락처: 홈 카드·지원 찾기 허브·빠른 대응·헤더·문장 속 번호가 모두 contactModel(R) 하나를 써요 ──
  // 빠른 대응의 전화 버튼: 대표가 있으면 대표 하나, 없으면(학교급별 지역) 학교급별 번호를 모두.
  // 번호가 여러 개인 지역(hotContacts)은 어느 번호인지 라벨을 함께 보여 줘요
  callButtons(cls) {
    const R = this.R;
    if (!R) return '';
    const { main, levels } = contactModel(R);
    return (main ? [main] : levels).map(c =>
      `<a href="${telHref(c.value)}" class="btn ${cls} btn-call" aria-label="${callAria(R, c)}"><span aria-hidden="true">☎</span> ${R.hotContacts ? c.label + ' ' : ''}<span class="btn-num">${c.value}</span></a>`
    ).join('');
  },

  // 대표 블록: 역할(번호 하나인 지역은 기관명) · 큰 번호 · ☎ 전화하기
  contactMain(R, main) {
    return `<div class="cc-main">
      <div class="cc-id"><p class="cc-role">${main.label}</p><a href="${telHref(main.value)}" class="panel-hot">${main.value}</a></div>
      <a href="${telHref(main.value)}" class="btn btn-primary cc-call" aria-label="${callAria(R, main)}"><span aria-hidden="true">☎</span> 전화하기</a>
    </div>`;
  },

  // 학교급별 묶음: 줄마다 ‘라벨 ··· ☎ 번호’. 줄바꿈은 라벨과 번호 사이에서만 일어나요
  contactLines(R, list) {
    return `<div class="cc-grid">${list.map(c =>
      `<a href="${telHref(c.value)}" class="cc-line" aria-label="${callAria(R, c)}"><span class="cc-line-label">${c.label}</span><span class="cc-line-num"><span aria-hidden="true">☎</span> ${c.value}</span></a>`
    ).join('')}</div>`;
  },

  // 카드 본문: 대표 블록(있으면) + 학교급별 묶음(있으면). 진한 녹색 주 버튼은 한 층만 —
  // 대표가 있으면 대표만, 없으면 학교급별 번호 전부(has-main이면 학교급별 줄은 옅은 보조 층)
  contactBlock(R) {
    const { main, levels } = contactModel(R);
    return `<div class="cc${main && levels.length ? ' has-main' : ''}">
      ${main ? this.contactMain(R, main) : `<p class="panel-hot-label">${R.hotName}</p>`}
      ${levels.length ? `<div class="cc-group">${main ? `<p class="cc-group-title">${R.hotGroupTitle || '학교급별 직통'}</p>` : ''}${this.contactLines(R, levels)}</div>` : ''}
    </div>`;
  },

  // 문장 속 연락처: 대표가 있으면 그 번호 하나, 없으면 학교급별 번호를 라벨과 함께
  inlineContacts(R) {
    const { main, levels } = contactModel(R);
    const link = c => `<a href="${telHref(c.value)}" class="tel-link">${c.value}</a>`;
    return main ? link(main) : levels.map(c => `${c.label} ${link(c)}`).join(' · ');
  },

  emergencyNote() {
    return `<p class="emergency-note"><span class="emergency-icon" aria-hidden="true">!</span><span>폭행·협박·난입 등 지금 위험하다면 현장을 벗어나 <a href="tel:112">112</a>에 먼저 신고하세요.</span></p>`;
  },

  eyebrow(text) {
    return `<p class="eyebrow">${text}</p>`;
  },

  // 라벨 · 내용 목록(빈 값은 건너뜀)
  facts(rows) {
    return `<dl class="facts">${rows.filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  },

  // 브랜드: PC(1024px~)는 가로형 로고, 그보다 좁으면 심볼 + 글자. 이름은 버튼의 aria-label 하나로만 읽혀요(이미지는 alt="")
  renderHeader() {
    const S = this.state;
    const R = this.R;
    // 헤더 ☎: 대표가 있으면 대표 번호로 바로 걸고(화면 읽기에는 어느 번호인지 읽어 줘요),
    // 대표 없이 학교급별 번호만 있는 지역은 한 담당으로 걸지 않고 홈 연락처 카드로 옮겨요
    const main = R && contactModel(R).main;
    const headerCall = !R ? ''
      : main ? `<a href="${telHref(main.value)}" class="header-call" aria-label="${callAria(R, main)}"><span aria-hidden="true">☎</span> ${main.value}</a>`
      : `<button type="button" class="header-call" onclick="App.goContacts()" aria-label="${R.short} 학교급별 전화번호 보기"><span aria-hidden="true">☎</span> 학교급별 번호</button>`;
    const navHtml = PAGES.map(([id, label]) =>
      `<button class="nav-btn ${S.page === id ? 'active' : ''}" ${S.page === id ? 'aria-current="page"' : ''} onclick="App.nav('${id}')">${label}</button>`
    ).join('');
    return `
      <header class="site-header">
        <div class="header-inner">
          <button class="brand" onclick="App.nav('home')" aria-label="선생님 곁에 홈">
            <img class="brand-logo" src="assets/brand/logo-horizontal.png" alt="" width="159" height="40">
          </button>
          <nav class="main-nav" aria-label="주요 메뉴">${navHtml}</nav>
          ${this.renderRegionSelect()}
          ${UpdateUI.chip()}
          ${headerCall}
        </div>
      </header>
    `;
  },

  // 글자를 크게 키워(예: 200%) 헤더 항목이 한 줄에 들어가지 않을 때만 .is-wrapped를 붙여 메뉴를 로고 줄 아래 한 줄로 옮겨요.
  // 메뉴가 여러 줄로 쌓여 고정 헤더가 본문을 가리는 것을 줄여요. 판정은 클래스를 뗀 원래 배치로 해요:
  // 어떤 항목이 다른 항목보다 완전히 아래에 있으면 접힌 것이에요. 100% 글자에서는 한 줄이라 지금 모양 그대로예요.
  // 메뉴가 하단에 있는 768px 이하는 그대로 둬요. 글자 크기·메뉴 수는 바꾸지 않아요
  fitHeader() {
    const header = document.querySelector('.site-header');
    if (!header) return;
    header.classList.remove('is-wrapped');
    const inner = header.querySelector('.header-inner');
    const nav = header.querySelector('.main-nav');
    if (!inner || !nav || getComputedStyle(nav).display === 'none') return;
    const boxes = [...inner.children, ...nav.children].map(el => el.getBoundingClientRect()).filter(r => r.width && r.height);
    if (boxes.some(a => boxes.some(b => b.top >= a.bottom - 1))) header.classList.add('is-wrapped');
  },

  // ══════════════ 첫 방문: 지역 선택 첫 화면 ══════════════
  // 홈의 ‘지역 다시 선택’과 헤더 지역 목록의 ‘지역 선택 화면 열기’도 같은 화면을 써요. 그때는 지금 지역이 있어 그 카드에 ‘현재’를 표시하고, 맨 위에 돌아가기를 둬요
  renderLanding() {
    const cur = this.R ? this.state.regionId : null;
    const cards = REGION_LIST.map(id => {
      const now = id === cur;
      return `
      <li><button class="region-card${now ? ' is-current' : ''}" onclick="App.chooseRegion('${id}')" ${now ? 'aria-current="true" ' : ''}aria-label="${REGIONS[id].short} 안내 보기${now ? ', 현재 지역' : ''}">
        <span class="region-card-name">${REGIONS[id].short}</span>
        ${now ? '<span class="region-card-now">현재</span>' : '<span class="region-card-arrow" aria-hidden="true">→</span>'}
      </button></li>
    `;
    }).join('');
    const back = cur ? `<button type="button" class="link-btn small landing-back" onclick="App.closeRegionChooser()"><span aria-hidden="true">‹</span> ${REGIONS[cur].short} 안내로 돌아가기</button>` : '';
    return `
      <main id="main" class="landing">
        <div class="landing-inner">
          ${back}
          <p class="landing-brand"><img class="landing-logo" src="assets/brand/logo-horizontal.png" alt="선생님 곁에" width="191" height="48"></p>
          <h1 class="landing-title" id="landing-title" tabindex="-1">어느 지역의 안내를 볼까요?</h1>
          <p class="landing-sub">교육활동 보호·대응 정보를 확인할 근무 지역을 선택해 주세요.</p>
          <ul class="region-cards" aria-label="근무 지역 선택">${cards}</ul>
          <button class="link-btn landing-skip" onclick="App.skipOnboarding()">공통 대응 먼저 보기</button>
          <p class="landing-safety">지금 위험한 상황이라면 <a href="tel:112">112</a> 신고가 먼저예요.</p>
        </div>
      </main>
    `;
  },

  // ══════════════ 홈 = 시작 ══════════════
  // 지역을 고르지 않은 ‘공통 모드’는 지역과 관계없이 먼저 확인할 기본 대응만 가볍게 보여 줘요
  renderHome() {
    if (!this.R) {
      return `
        ${this.renderCommonHero()}
        ${this.renderCommonFirst()}
        ${this.renderEntries()}
        ${this.renderHighlights()}
        ${this.renderStepsSummary()}
        ${this.renderOutsideNote()}
      `;
    }
    return `
      ${this.renderHero()}
      ${this.renderEntries()}
      ${this.renderHighlights()}
      ${this.renderStepsSummary()}
      ${this.renderQuick()}
      ${this.renderFinder()}
      ${this.renderFaq()}
    `;
  },

  renderHero() {
    const R = this.R;
    // 연락처 패널: 장식이 아니라 현재 지역의 연락·지원 경로를 바로 쓰는 기능 영역
    // 번호 개수와 관계없이 칸 순서는 같아요: 현재 지역(+ 지역 다시 선택) → 연락처(대표 블록·학교급별 묶음) → 지원 방법 보기(마지막 줄)
    // DOM에서 hero-copy보다 앞에 둬요: 한 열 화면(960px 이하)에서 보이는 순서(카드 → 제목) = 키보드·화면 읽기 순서.
    // 두 열 화면에서는 CSS grid 배치로 오른쪽 열에 보여요
    // ‘지역 다시 선택’은 전화 버튼보다 눈에 덜 띄는 작은 글자 버튼이에요. 처음 방문 때의 지역 선택 화면을 다시 열어요
    const panel = `
      <aside class="region-panel" id="contacts" aria-label="현재 지역 연락처">
        <div class="panel-head">
          <p class="panel-label">현재 지역 <strong>${R.name}</strong></p>
          <button type="button" class="link-btn small panel-switch" id="region-switch" onclick="App.openRegionChooser('region-switch')">지역 다시 선택<span aria-hidden="true"> ›</span></button>
        </div>
        ${this.contactBlock(R)}
        <button class="btn btn-secondary cc-more" onclick="App.nav('support')">지원 찾기</button>
      </aside>
    `;
    return `
      <section class="hero">
        <div class="hero-inner">
          ${panel}
          <div class="hero-copy">
            ${this.eyebrow('교육활동 보호·대응 가이드')}
            <h1>교육활동 중 어려움이 생겼다면,<br>지금 해야 할 일을 바로 확인하세요.</h1>
            <p class="hero-sub">선택한 지역의 교육청 공식 자료를 바탕으로 신고·대응·법률·심리 지원 절차를 안내해요.</p>
            <div class="hero-actions">
              <button class="btn btn-primary" onclick="App.nav('proc')">지금 대응 절차 확인</button>
              <button class="btn btn-secondary" onclick="App.goHome('finder')">${finderLabel(this.R)}</button>
            </div>
            ${this.emergencyNote()}
          </div>
        </div>
      </section>
    `;
  },

  // 공통 모드 첫 화면: 특정 시·도 번호·기관·사업 없이 안내 기준(전국 공통)과 지역 선택만 보여 줘요
  renderCommonHero() {
    const btns = REGION_LIST.map(id =>
      `<button class="region-pick" onclick="App.setRegion('${id}')">${REGIONS[id].short}</button>`
    ).join('');
    return `
      <section class="hero">
        <div class="hero-inner">
          <div class="hero-copy">
            ${this.eyebrow('공통 대응 안내')}
            <h1>지역과 관계없이<br>지금 먼저 해야 할 일을 확인하세요.</h1>
            <p class="hero-sub">교육활동 중 어려움이 생겼을 때 우선 확인할 기본 대응을 안내해요.</p>
            <div class="hero-actions">
              <button class="btn btn-primary" onclick="App.nav('proc')">공통 대응 절차 보기</button>
              <button class="btn btn-secondary" onclick="App.openRegionMenu()">근무 지역 선택</button>
            </div>
            ${this.emergencyNote()}
          </div>
          <aside class="region-panel common-panel" aria-label="현재 안내 기준">
            <p class="panel-label">현재 안내 기준</p>
            <p class="common-basis">전국 공통 대응</p>
            <p class="common-panel-text">지역별 연락처·지원·신청 방법을 보려면 근무 지역을 선택하세요.</p>
            <div class="region-pick-row">${btns}</div>
          </aside>
        </div>
      </section>
    `;
  },

  // 공통 모드: 지금 먼저 할 일(각 1~2줄). 처리 기한 같은 세부 기준은 대응 절차 화면에서 근거와 함께 안내해요
  renderCommonFirst() {
    const rows = COMMON_FIRST.map((c, i) => `
      <li class="first-card ${c.urgent ? 'urgent' : ''}">
        <span class="step-num">${i + 1}</span>
        <div><p class="first-card-title">${c.t}</p><p class="first-card-text">${c.d}</p></div>
      </li>
    `).join('');
    return `
      <section class="section" id="quick">
        ${this.eyebrow('시작')}
        <h2 class="h2">지금 먼저 할 일</h2>
        <ol class="first-list">${rows}</ol>
        <div class="btn-row">
          <button class="btn btn-secondary" onclick="App.nav('guide')">상황별 도움 보기</button>
          <button class="btn btn-secondary" onclick="App.openRegionMenu()">지역별 지원 보기</button>
        </div>
      </section>
    `;
  },

  // 공통 모드: 등록된 지역 외 교사를 위한 짧은 안내
  renderOutsideNote() {
    const names = REGION_LIST.map(id => REGIONS[id].short).join('·');
    return `
      <section class="section">
        <div class="outside-note">
          <p class="outside-note-title">${names} 외 지역인가요?</p>
          <p>공통 대응은 그대로 참고할 수 있어요. 세부 지원·신청 방법은 소속 시·도교육청의 최신 안내를 확인해 주세요.</p>
        </div>
      </section>
    `;
  },

  // 헤더의 지역 선택 목록을 열어요(공통 모드의 ‘근무 지역 선택’·‘지역별 지원 보기’)
  openRegionMenu() {
    window.scrollTo(0, 0);
    RegionMenu.open();
  },

  renderQuick() {
    const S = this.state;
    const rows = QUICK.map(q => {
      const open = S.quick === q.id;
      const actions = q.urgent
        ? `<a href="tel:112" class="btn btn-danger"><span aria-hidden="true">☎</span> 112 신고</a>${this.callButtons('btn-secondary')}`
        : `${this.callButtons('btn-primary')}<button class="btn btn-secondary" onclick="App.nav('proc')">대응 절차 보기</button>`;
      return `
        <li class="action ${q.urgent ? 'urgent' : ''} ${open ? 'open' : ''}">
          <button class="action-head" aria-expanded="${open}" onclick="App.toggle('quick','${q.id}', this)">
            ${q.urgent ? '<span class="tag tag-danger">긴급</span>' : ''}
            <span class="action-label">${q.label}</span>
            <span class="chevron" aria-hidden="true"></span>
          </button>
          ${open ? `
            <div class="action-body">
              <p class="action-first">${q.first}</p>
              ${this.facts([['연락할 곳', q.org], ['지금 기록해 두세요', q.records], ['받을 수 있는 지원', q.supports], ['다음 절차', q.next]])}
              <div class="btn-row">${actions}</div>
            </div>
          ` : ''}
        </li>
      `;
    }).join('');
    return `
      <section class="section" id="quick">
        ${this.eyebrow('상황')}
        <h2 class="h2">자주 겪는 상황, 먼저 할 일</h2>
        <ul class="action-list">${rows}</ul>
      </section>
    `;
  },

  // 홈 ‘지금 어떤 도움이 필요하신가요?’: 5메뉴로 들어가는 입구 4개(정보는 각 화면에서)
  renderEntries() {
    const cards = HOME_ENTRIES.map(x => `
      <li><button class="entry-card${x.urgent ? ' is-urgent' : ''}" onclick="App.nav('${x.page}')">
        ${iconSvg(x.icon, 'entry-icon')}
        <span class="entry-text"><span class="entry-title">${x.t}</span><span class="entry-desc">${x.d}</span></span>
        <span class="entry-go" aria-hidden="true">→</span>
      </button></li>
    `).join('');
    return `
      <section class="section" id="entries">
        ${this.eyebrow('시작')}
        <h2 class="h2">지금 어떤 도움이 필요하신가요?</h2>
        <ul class="entry-list">${cards}</ul>
      </section>
    `;
  },

  // 홈 ‘놓치기 쉬운 제도’: 회복·보호 제도 6개를 한 줄씩(+ 지역 한 줄). 자세한 조건은 회복·보호에서 펼쳐 봐요
  renderHighlights() {
    const R = this.R;
    const cards = HOME_HIGHLIGHTS.map(h => {
      const b = benefitById(h.id);
      const local = R && R.highlights && R.highlights[h.id];
      return `
        <li class="hl-card">
          <button class="hl-btn" onclick="App.openBenefit('${b.id}')">
            <span class="hl-title">${iconSvg(b.icon, 'hl-icon')}${b.t}</span>
            <span class="bf-badges">${benefitBadges(b)}</span>
            <span class="hl-text">${h.d}</span>
            ${local ? `<span class="hl-local"><strong>${R.short}</strong> ${local}</span>` : ''}
            <span class="hl-more">${h.cta} <span aria-hidden="true">→</span></span>
          </button>
        </li>
      `;
    }).join('');
    return `
      <section class="section" id="highlights">
        <div class="section-head">
          <div>${this.eyebrow('회복·보호')}<h2 class="h2">놓치기 쉬운 제도</h2></div>
          <button class="link-btn" onclick="App.nav('care')">회복·보호 전체 보기</button>
        </div>
        <p class="muted">제도별 적용 대상과 승인 절차는 교원 신분과 상황에 따라 달라질 수 있어요.</p>
        <ul class="hl-list">${cards}</ul>
      </section>
    `;
  },

  // 지역 모드는 단계 이름·담당·기한, 공통 모드는 기한 없이 공통 흐름만 보여 줘요
  renderStepsSummary() {
    const common = !this.R;
    const rows = STEPS.map((s, i) => {
      const p = this.progress(i);
      const title = common ? COMMON_FLOW[i].t : s.title;
      const meta = common ? COMMON_FLOW[i].d : `${s.org}${s.deadline ? ` · ${s.deadline}` : ''}`;
      return `
        <li>
          <button class="step-row" onclick="App.nav('proc', { step: ${i} })">
            <span class="step-num">${s.n}</span>
            <span class="step-text"><span class="step-title">${title}</span><span class="step-meta">${meta}</span></span>
            ${p.done ? `<span class="badge">${p.done}/${p.total} 완료</span>` : ''}
            <span class="chevron right" aria-hidden="true"></span>
          </button>
        </li>
      `;
    }).join('');
    return `
      <section class="band warm">
        <div class="section">
          <div class="section-head">
            <div>${this.eyebrow('실행')}<h2 class="h2">${common ? '공통 대응 흐름 4단계' : '대응 절차 4단계'}</h2></div>
            <button class="link-btn" onclick="App.nav('proc')">단계별로 체크하기</button>
          </div>
          <ol class="step-list">${rows}</ol>
          ${common ? '<p class="muted small flow-note">공통적으로 참고할 수 있는 흐름이에요. 세부 절차와 기한은 소속 교육(지원)청 안내를 확인하세요.</p>' : ''}
        </div>
      </section>
    `;
  },

  // 시·군·구 → 담당 교육지원청. 지역 수와 상관없이 select 하나로 표현해요(경기 31개 시·군도 한 화면)
  renderFinder() {
    const R = this.R;
    if (!R) {
      return `
        <section class="section" id="finder">
          ${this.eyebrow('연결')}
          <h2 class="h2">내 교육지원청 찾기</h2>
          <p class="muted">교육활동 침해 신고와 지역교권보호위원회 심의는 소속 교육지원청이 담당해요. 먼저 근무 지역을 골라 주세요.</p>
          ${this.renderRegionPicker('근무 지역')}
        </section>
      `;
    }
    // 교육지원청이 없는 지역(세종): 시·군·구 선택 없이 담당 기관 하나를 바로 보여 줘요
    if (hasAgencyOnly(R)) {
      const a = R.agency;
      return `
        <section class="section" id="finder">
          ${this.eyebrow('연결')}
          <h2 class="h2">${finderLabel(R)}</h2>
          <p class="muted">${a.note}</p>
          <div class="result">
            <p class="result-title">${a.name}</p>
            <p class="muted small">${units([`담당 · ${a.dept}`, `관할 · ${a.area}`])}</p>
            ${this.facts([
              ['연락처', contactUnits(linkifyPhone(a.contact))],
              ['신고·심의', contactUnits(linkifyPhone(R.terms.HOT2))],
              ['법률·심리·치료', contactUnits(linkifyPhone(R.terms.HOT1))]
            ])}
            ${actionButtons(officeChannels(a))}
          </div>
          ${this.renderSources('finder')}
        </section>
      `;
    }
    const areas = regionAreas(R);
    const opts = areas.map(a => `<option value="${a.area}" ${this.state.area === a.area ? 'selected' : ''}>${a.area}</option>`).join('');
    const hit = areas.find(a => a.area === this.state.area);
    const office = hit ? hit.office : null;
    return `
      <section class="section" id="finder">
        ${this.eyebrow('연결')}
        <h2 class="h2">내 교육지원청 찾기</h2>
        <p class="muted">교육활동 침해 신고와 지역교권보호위원회 심의는 소속 교육지원청이 담당해요.</p>
        <div class="finder-grid">
          <label class="field-label finder-label" for="finder-area">학교가 있는 ${R.short} 시·군·구</label>
          <select id="finder-area" class="finder-select" onchange="App.setArea(this.value)">
            <option value="" ${office ? '' : 'selected'}>선택해 주세요</option>
            ${opts}
          </select>
          ${R.areaNote ? `<p class="finder-note">${R.areaNote}</p>` : ''}
        ${office ? `
          <div class="result" aria-live="polite">
            <p class="result-title">${office.name}</p>
            <p class="muted small">${units([...(office.dept ? [`담당 · ${office.dept}`] : []), `관할 · ${office.areas.join('·')}`])}</p>
            ${this.facts([
              ['연락처', office.contact && /\d/.test(office.contact) ? contactUnits(linkifyPhone(office.contact)) : ''],
              ['신고·심의', contactUnits(linkifyPhone(`소속 교육지원청 또는 ${R.terms.HOT2}`))],
              ['법률·심리·치료', contactUnits(linkifyPhone(R.terms.HOT1))]
            ])}
            ${actionButtons(officeChannels(office))}
          </div>
        ` : `<p class="finder-hint">시·군·구를 고르면 담당 교육지원청과 연락처가 여기에 보여요.</p>`}
        </div>
        ${this.renderSources('finder')}
      </section>
    `;
  },

  renderFaq() {
    const S = this.state;
    const items = FAQS.map((f, i) => {
      const open = S.faqOpen === i;
      return `
        <li class="faq-item">
          <button class="faq-btn" aria-expanded="${open}" onclick="App.toggle('faqOpen', ${i}, this)">
            <span>${f.q}</span><span class="chevron" aria-hidden="true"></span>
          </button>
          ${open ? `<p class="faq-answer">${f.a}</p>` : ''}
        </li>
      `;
    }).join('');
    return `
      <section class="section">
        <h2 class="h2">자주 묻는 질문</h2>
        <ul class="faq-list">${items}</ul>
        <p class="more-link"><button class="link-btn" onclick="App.nav('support')">법률·심리·민원 등 지원 찾기 →</button></p>
      </section>
    `;
  },

  // ══════════════ 대응 절차 = 실행 ══════════════
  renderProc() {
    const S = this.state;
    const i = S.step;
    const s = STEPS[i];
    const d = STEP_DETAIL[i];
    const p = this.progress(i);
    const stepper = STEPS.map((st, j) => {
      const pj = this.progress(j);
      return `
        <li><button class="stepper-btn ${j === i ? 'active' : ''} ${pj.done === pj.total ? 'complete' : ''}" ${j === i ? 'aria-current="step"' : ''} onclick="App.setState({ step: ${j} }, this)">
          <span class="step-num">${pj.done === pj.total ? '✓' : st.n}</span>
          <span class="stepper-text"><span class="stepper-title">${st.title}</span><span class="stepper-meta">${pj.done}/${pj.total}</span></span>
        </button></li>
      `;
    }).join('');
    const checks = d.checks.map(c => {
      const done = !!S.checks[i + '.' + c.id];
      return `
        <li><label class="check ${done ? 'done' : ''}">
          <input type="checkbox" id="chk-${i}-${c.id}" ${done ? 'checked' : ''} onchange="App.toggleCheck(${i}, '${c.id}')">
          <span>${c.t}</span>
        </label></li>
      `;
    }).join('');
    const list = (title, arr) => `
      <div class="duty">
        <h3 class="duty-title">${title}</h3>
        <ul>${arr.map(x => `<li>${x}</li>`).join('')}</ul>
      </div>
    `;
    return `
      <section class="section page">
        ${this.eyebrow('실행')}
        <h1 class="page-title">대응 절차</h1>
        <p class="muted">지금 단계를 고르고, 한 일을 체크하며 따라가세요.</p>
        ${this.emergencyNote()}
        <ol class="stepper" aria-label="대응 단계">${stepper}</ol>
        <div class="proc-panel" data-print>
          <div class="proc-title-row">
            <h2 class="h2">${s.n}. ${s.title}</h2>
            <span class="badge">${s.org}</span>
            ${s.deadline ? `<span class="badge badge-accent">기한 · ${s.deadline}</span>` : ''}
          </div>
          <p>${s.sum}</p>
          <div class="progress-row">
            <span class="progress-label">진행 ${p.done} / ${p.total}</span>
            <span class="progress" aria-hidden="true"><span style="width:${Math.round(p.done / p.total * 100)}%"></span></span>
          </div>
          <ul class="check-list" aria-label="${s.title} 진행 체크">${checks}</ul>
          <p class="muted small check-note">체크 상태는 이 기기에만 저장돼요.${p.done ? ` <button class="link-btn small" onclick="App.resetChecks(${i})">이 단계 체크 지우기</button>` : ''}</p>
          <div class="duty-grid">
            ${list('내가 할 일', d.teacher)}
            ${list('학교가 할 일', d.school)}
            ${list('교육지원청이 할 일', d.office)}
            ${list('준비·기록할 것', d.docs)}
          </div>
          <div class="proc-notes">
            ${callout('caution', '주의할 점', d.caution)}
            ${callout('info', '다음 단계', d.next)}
          </div>
          ${this.renderStepLinks(i)}
          ${this.shareTools({ page: 'proc', step: i, regionId: this.state.regionId }, '대응 절차 · ' + s.n + '단계 ' + s.title)}
          <div class="btn-row">
            ${i > 0 ? `<button class="btn btn-secondary" onclick="App.setState({ step: ${i - 1} })">← 이전 단계</button>` : ''}
            ${i < STEPS.length - 1 ? `<button class="btn btn-primary" onclick="App.setState({ step: ${i + 1} }); document.querySelector('.stepper').scrollIntoView({ behavior: 'smooth' })">다음 단계 →</button>` : ''}
          </div>
        </div>
        <p class="muted small">기한은 법률이 아닌 교육활동 보호 매뉴얼 기준이에요(법률은 '지체 없이' 보고). 실제 적용 기한과 제출 방식은 소속 교육지원청 안내를 확인하세요.</p>
        ${this.renderSources('procedure')}
      </section>
    `;
  },

  // 대응 절차 단계별 ‘이 단계에서 함께 확인’: 회복·보호 제도와 지원 유형으로 가는 링크만(목록을 펼치지 않아요)
  renderStepLinks(i) {
    const L = STEP_LINKS[i];
    if (!L) return '';
    const bs = L.benefits.map(benefitById).filter(Boolean);
    const ts = L.supports.map(supportTypeById).filter(Boolean);
    return `
      <div class="block step-links">
        <p class="block-title">이 단계에서 함께 확인</p>
        ${bs.length ? `<p class="link-group-label">회복·보호 제도</p><ul class="link-list cols">${bs.map(benefitChip).join('')}</ul>` : ''}
        ${ts.length ? `<p class="link-group-label">지원 찾기</p><ul class="link-list cols">${ts.map(t => supportChip(t, this.R)).join('')}</ul>` : ''}
      </div>
    `;
  },

  // 제도 하나의 상세: 꼭 확인할 한 줄 → 적용 범위 → 공통 기준 → 놓치기 쉬워요 → 지역 기준(R.benefits[id]) → 공식 근거 → 지원 찾기 연결.
  // 지역 값은 공통 문장에 섞지 않고, 지역을 고르지 않으면 지역 상자를 아예 보여 주지 않아요
  benefitDetail(x) {
    const R = this.R;
    const local = R && R.benefits && R.benefits[x.id];
    const links = x.supportLinks ? x.supportLinks.types.map(supportTypeById).filter(Boolean) : [];
    return `
      <div class="bf-detail">
        ${x.notice ? callout('caution', '꼭 확인하세요', x.notice) : ''}
        ${x.scope ? callout('note', '적용 범위', x.scope) : ''}
        ${this.fieldGrid(x)}
        ${x.caution ? callout('caution', '주의할 점', x.caution) : ''}
        ${missedBox(x.missed, '놓치기 쉬워요')}
        ${local ? `
          <div class="block prot-local">
            <p class="block-title">${R.short} 기준</p>
            ${local.program ? `<p class="prot-local-name">${local.program}</p>` : ''}
            ${this.fieldGrid(local, true)}
            ${local.caution ? callout('caution', '주의할 점', linkifyPhone(local.caution)) : ''}
            ${missedBox(local.missed, R.short + '에서 놓치기 쉬워요')}
            <p class="muted small">${sourceLine(R, local)}</p>
          </div>` : (R ? `<p class="muted small prot-local-none">${R.short}에서 별도로 안내한 세부 기준은 현재 확인되지 않았어요. 공통 기준을 먼저 확인하고, 실제 적용은 소속 학교나 교육(지원)청에 확인하세요.${R.hot ? ` 문의 ${this.inlineContacts(R)}` : ''}</p>` : '')}
      </div>
      ${this.actionList('benefit', x.id, x.actions, '지금 확인해 볼 일')}
      ${refsBox(x.refs, x.basis, x.verifiedAt)}
      ${links.length ? `
        <div class="block bf-cross">
          <p class="block-title">${x.supportLinks.q}</p>
          <ul class="link-list cols">${links.map(t => supportChip(t, R)).join('')}</ul>
        </div>` : ''}
      ${this.shareTools({ page: 'care', benefit: x.id, regionId: this.state.regionId }, '회복·보호 · ' + x.t, true)}
    `;
  },

  // 제도 상세의 필드: 왼쪽(무엇·누가·기간) / 오른쪽(언제·어떻게·준비). 좁은 화면은 한 열로 이어져요. 빈 필드는 숨겨요
  fieldGrid(x, phone) {
    const v = k => x[k] ? (phone ? linkifyPhone(x[k]) : x[k]) : '';
    const col = keys => {
      const rows = BENEFIT_FIELDS.filter(([k]) => keys.includes(k)).map(([k, label]) => [k, label, v(k)]).filter(([, , val]) => val);
      // 데이터는 그대로 두고 질문의 의미(언제/어떻게)를 시각적으로만 구분해요.
      return rows.length ? `<dl class="facts bf-col">${rows.map(([key, label, val]) => `<div data-field="${key}"><dt>${label}</dt><dd>${val}</dd></div>`).join('')}</dl>` : '';
    };
    const left = col(['what', 'who', 'limit']);
    const right = col(['when', 'apply', 'prepare']);
    if (!left && !right) return '';
    // 필드가 4개 이상일 때만 두 열로(짧은 지역 상자를 억지로 나누지 않아요)
    const count = BENEFIT_FIELDS.filter(([k]) => ['what', 'who', 'limit', 'when', 'apply', 'prepare'].includes(k) && x[k]).length;
    return `<div class="bf-grid ${left && right && count >= 4 ? '' : 'single'}">${left}${right}</div>`;
  },

  // ══════════════ 회복·보호 = 내가 사용할 수 있는 제도 ══════════════
  // 맨 위 회복 흐름 → 제도 검색 → 상황별 묶음(BENEFIT_CATEGORIES). 기관이 주는 지원은 지원 찾기에 있어요
  renderCare() {
    const S = this.state;
    const card = b => {
      const open = S.benefit === b.id;
      return `
        <li class="action prot ${open ? 'open' : ''}" id="bf-${b.id}" data-bf="${b.id}">
          <button class="action-head" aria-expanded="${open}" onclick="App.toggle('benefit','${b.id}', this)">
            ${iconSvg(b.icon, 'prot-icon')}
            <span class="action-label bf-head"><span class="bf-title">${b.t}</span><span class="prot-sum">${b.d}</span><span class="bf-badges">${benefitBadges(b)}</span></span>
            <span class="chevron" aria-hidden="true"></span>
          </button>
          ${open ? `<div class="action-body" data-print>${this.benefitDetail(b)}</div>` : ''}
        </li>
      `;
    };
    const cats = BENEFIT_CATEGORIES.map(c => {
      const list = BENEFITS.filter(b => b.category === c.id);
      if (!list.length) return '';
      return `
        <section class="care-cat" aria-labelledby="cat-${c.id}">
          <h2 class="care-cat-title" id="cat-${c.id}">${c.t}</h2>
          <ul class="action-list prot-list">${list.map(card).join('')}</ul>
        </section>
      `;
    }).join('');
    const q = this._careQuery || '';
    return `
      <section class="section page">
        ${this.eyebrow('회복·보호')}
        <h1 class="page-title">회복·보호</h1>
        <p class="muted">사건 이후 사용할 수 있는 휴가·병가·휴직과 보호 제도를 확인해 보세요.</p>
        <p class="muted small">제도별 적용 대상과 승인 절차는 교원 신분과 상황에 따라 달라질 수 있어요. 상담·치료비·법률·경호 같은 지원은 <button class="link-btn small" onclick="App.nav('support')">지원 찾기</button>에서 확인하세요.</p>
        ${this.renderRecoveryFlow()}
        ${this.renderCompare()}
        <div class="tool-panel guide-search-panel care-search-panel">
          <label class="guide-search-label" for="care-search">어떤 제도를 찾으세요?</label>
          <div class="guide-search-field">
            <input id="care-search" class="guide-search-input" type="search"
              value="${escapeAttr(q)}"
              placeholder="특별휴가, 병가, 공무상, 휴직, 요양, 전보, 분리..."
              autocomplete="off" enterkeyhint="search"
              oninput="App.onCareInput(event)"
              aria-describedby="care-count">
            <button type="button" id="care-search-clear" class="guide-search-clear" onclick="App.clearCareSearch()" aria-label="검색어 지우기" ${guideSearchTerms(q).length ? '' : 'hidden'}>지우기</button>
          </div>
          <p id="care-count" class="muted small guide-search-hint" aria-live="polite"></p>
        </div>
        <p class="note" id="care-empty" hidden>검색어에 맞는 제도가 없어요. 상담·치료비·변호사·경호는 <button class="link-btn" onclick="App.nav('support')">지원 찾기</button>에서 찾아보세요.</p>
        ${cats}
        ${this.renderSources('care')}
      </section>
    `;
  },

  // ‘제도 차이가 헷갈리나요?’: 정해 둔 비교 묶음(COMPARISONS). 칸 내용은 BENEFITS에서 그대로 가져와요(같은 숫자를 두 군데 적지 않음).
  // 넓은 화면은 표, 좁은 화면은 항목별 카드(CSS)로 보여요
  renderCompare() {
    const S = this.state;
    const c = COMPARISONS.find(x => x.id === S.compare);
    // aria-controls는 비교표가 화면에 있을 때만(닫혀 있으면 가리킬 요소가 없어요)
    const btns = COMPARISONS.map(x => `<button type="button" class="chip" aria-expanded="${S.compare === x.id}"${c ? ' aria-controls="compare-panel"' : ''} onclick="App.toggleCompare('${x.id}', this)">${x.t}</button>`).join('');
    let panel = '';
    if (c) {
      const bs = c.ids.map(benefitById);
      const cell = (b, key) => key === 'keyNote' ? (b.notice || (b.missed || [])[0] || b.caution || '')
        : key === '@return' ? (benefitById('return-to-work') || {}).limit || '' : b[key] || '';
      panel = `
        <div class="cmp-panel" id="compare-panel" data-print>
          ${c.note ? callout('caution', '꼭 확인하세요', c.note) : ''}
          <table class="cmp-table">
            <caption>${c.t}: ${bs.map(b => b.t).join(' · ')}</caption>
            <thead><tr><th scope="col">항목</th>${bs.map(b => `<th scope="col">${b.t}${benefitBadges(b) ? `<span class="bf-badges">${benefitBadges(b)}</span>` : ''}</th>`).join('')}</tr></thead>
            <tbody>${c.rows.map(([key, label]) => `<tr><th scope="row">${label}</th>${bs.map(b => `<td data-col="${b.t}">${cell(b, key)}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>
          <p class="muted small">각 제도의 자세한 내용은 아래 목록에서 펼쳐 보세요. 적용 여부는 교원 신분과 요건·승인 절차에 따라 달라요.</p>
          <div class="bf-list">${bs.map(b => `<button type="button" class="link-btn small" onclick="App.openBenefit('${b.id}')">${b.t} 자세히</button>`).join('')}</div>
          ${this.shareTools({ page: 'care', compare: c.id, regionId: S.regionId }, '회복·보호 · ' + c.t)}
        </div>`;
    }
    return `
      <section class="compare" id="compare">
        <h2 class="care-cat-title">제도 차이가 헷갈리나요?</h2>
        <div class="chip-row">${btns}</div>
        ${panel}
      </section>
    `;
  },

  // ‘회복에 시간이 더 필요하다면’: 특별휴가 → 병가 → 휴직 → 복귀를 한눈에. 자동으로 이어지지 않는다는 안내를 반드시 함께 보여 줘요
  renderRecoveryFlow() {
    const steps = RECOVERY_PATH.map((r, i) => `
      <li class="rec-step">
        <p class="rec-title"><span class="rec-num" aria-hidden="true">${i + 1}</span>${r.t}</p>
        <p class="rec-period bf-badges">${r.badges.map(t => `<span class="bf-badge">${t}</span>`).join('')}<span class="bf-badge bf-scope">${r.scope}</span></p>
        <p class="rec-note-small">${r.note}</p>
        <p class="rec-text">${r.d}</p>
        <div class="rec-links">${r.ids.map(id => `<button class="link-btn small" onclick="App.openBenefit('${id}')">${benefitById(id).t} 자세히 보기</button>`).join('')}</div>
      </li>
    `).join('');
    return `
      <section class="recovery" id="recovery">
        <h2 class="h2">회복에 시간이 더 필요하다면</h2>
        <ol class="rec-flow">${steps}</ol>
        ${callout('caution', '꼭 확인하세요', RECOVERY_NOTE)}
      </section>
    `;
  },

  // ══════════════ 상황별 도움 = 판단 → 선택 → 결과 ══════════════
  // 상황 하나의 안내. ‘관련 대응 절차’·‘관련 지원 보기’는 상황 데이터(stages·supports)로 둘러볼 곳만 안내해요
  // 상황의 supports를 현재 지역에 실제로 있는 지원 유형으로 옮겨요(새 판단 없이 SUPPORT_TYPES.situ 매핑만 사용)
  relatedTypes(s) {
    return this.availableTypes().filter(t => s.supports.some(v => t.situ.includes(v)) || s.typeTags.some(v => (t.tags || []).includes(v)));
  },

  situById(id) {
    return SITUS.find(s => s.id === id) || null;
  },

  // 관련 지원이 여러 개면 지원 찾기에서 그 유형들만 한 번에 보여 줘요
  showRelated(situId) {
    const situ = this.situById(situId);
    if (!situ) return;
    this.nav('support', { supportType: 'related', related: { situId, ids: this.relatedTypes(situ).map(t => t.id) } });
  },

  situDetail(s, withTitle) {
    const step = STAGE_TO_STEP[s.stages[0]];
    const types = this.relatedTypes(s);
    const supportBtn = types.length > 1
      ? `<button class="btn btn-secondary" onclick="App.showRelated('${s.id}')">관련 지원 ${types.length}개 보기 →</button>`
      : `<button class="btn btn-secondary" onclick="App.nav('support', { supportType: '${types.length ? types[0].id : 'all'}' })">${types.length ? `관련 지원 보기(${types[0].label})` : '지원 찾기'} →</button>`;
    return `
      <div class="situ-sub ${this.state.situ === 'situ:' + s.id ? 'is-target' : ''}" id="situ-${s.id}" data-print>
        ${withTitle ? `<h3 class="sub-title situ-title"><span>${s.title}</span>${urgencyBadge(s.urgency)}</h3>` : ''}
        <p class="situ-example"><span class="situ-example-label">예시</span> ${s.example}</p>
        <div class="situ-layout">
          <div class="situ-main">
            ${callout(s.urgency === URGENCY_ORDER[0] ? 'danger' : 'info', '지금 먼저 할 일', s.firstAction, 'callout-strong')}
            ${s.dont ? callout('caution', '피해야 할 행동', s.dont) : ''}
            ${s.legalCaution ? callout('note', '판단할 때 참고할 점', s.legalCaution) : ''}
            ${this.actionList('situ', s.id, SITU_ACTIONS[s.id], '지금 해볼 일')}
            ${this.facts([['학교에 알릴 내용', s.report], ['남겨 두면 좋은 기록', s.evidence]])}
          </div>
          <div class="situ-side">
            ${this.situBenefits(s)}
            <div class="block situ-supports">
              <p class="block-title">연결 가능한 지원</p>
              ${this.facts([['받을 수 있는 지원', s.programs], ['연락할 곳', linkifyPhone(String(s.orgs || '').replace(/\{(HOT1|HOT2|HOT|CARE)\}/g, (_, key) => this.R ? this.R.terms[key] : NEUTRAL_TERMS[key]))]])}
              ${types.length ? `<ul class="link-list">${types.map(t => supportChip(t, this.R)).join('')}</ul>` : ''}
            </div>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-secondary" onclick="App.nav('proc', { step: ${step === undefined ? 0 : step} })">관련 대응 절차 →</button>
          ${supportBtn}
        </div>
        ${this.shareTools({ page: 'guide', situ: 'situ:' + s.id, regionId: this.state.regionId }, '상황별 도움 · ' + s.title, true)}
      </div>
    `;
  },

  // 상황과 관련이 분명한 회복·보호 제도(SITU_BENEFITS)만 작은 버튼으로. 적용을 확정하지 않고 ‘함께 확인’으로 안내해요
  situBenefits(s) {
    const list = (SITU_BENEFITS[s.id] || []).map(benefitById).filter(Boolean);
    if (!list.length) return '';
    return `
      <div class="block block-warm situ-benefits">
        <p class="block-title">함께 확인할 회복·보호 제도</p>
        <p class="block-desc">적용 여부는 교원 신분과 요건·승인 절차에 따라 달라요.</p>
        <ul class="link-list">${list.map(benefitChip).join('')}</ul>
      </div>
    `;
  },

  // 검색어 + 상세 조건(같은 그룹 OR, 다른 그룹 AND). except 그룹은 빼고 봐요(필터 개수 계산용)
  guidePasses(s, query, except) {
    return matchesGuideSearch(s, query) && FILTER_DEFS.every(d => {
      if (d.g === except) return true;
      const sel = this.state.filters[d.g] || [];
      return sel.length === 0 || sel.some(o => d.test(s, o));
    });
  },

  guideMatches(query) {
    return SITUS.filter(s => this.guidePasses(s, query))
      .sort((a, b) => URGENCY_ORDER.indexOf(a.urgency) - URGENCY_ORDER.indexOf(b.urgency));
  },

  // 숫자는 현재 검색어 + 다른 필터 그룹을 적용한 뒤, 이 선택지를 더했을 때 남는 상황 수예요.
  // 같은 필터 그룹 안은 OR라 해당 그룹의 현재 선택은 count 계산에서 제외해요.
  guideFilterRowsHtml() {
    const S = this.state;
    return FILTER_DEFS.map(d => {
      const pool = SITUS.filter(s => this.guidePasses(s, S.query, d.g));
      const chips = d.opts.filter(o => SITUS.some(s => d.test(s, o))).map(o => {
        const n = pool.filter(s => d.test(s, o)).length;
        const on = (S.filters[d.g] || []).includes(o);
        const off = !on && n === 0;
        return `<button class="chip ${on ? 'active' : ''}" aria-pressed="${on}" ${off ? 'disabled title="현재 검색·조건에서는 해당 상황이 없어요"' : ''} onclick="App.toggleFilter('${d.g}','${o}', this)">${o} <span class="chip-count">${n}</span></button>`;
      }).join('');
      return `<div class="filter-row" role="group" aria-label="${d.g}"><span class="filter-label">${d.g}</span><div class="chip-row">${chips}</div></div>`;
    }).join('');
  },

  // 검색어·조건이 없으면 큰 상황 목록, 있으면 결과 개수와 결과 목록(또는 결과 없음 안내)
  guideResultsHtml() {
    const S = this.state;
    const query = S.query || '';
    const queryActive = guideSearchTerms(query).length > 0;
    const selected = FILTER_DEFS.flatMap(d => S.filters[d.g] || []);

    if (!queryActive && !selected.length) {
      const groupRows = SITU_GROUPS.map(g => {
        const subs = SITUS.filter(s => s.group === g.id)
          .sort((a, b) => URGENCY_ORDER.indexOf(a.urgency) - URGENCY_ORDER.indexOf(b.urgency));
        const key = 'group:' + g.id;
        // 공유 주소로 특정 상황(situ:…)이 정해지면 그 상황이 속한 큰 상황을 펼쳐요
        const isOpen = S.situ === key || (!!S.situ && subs.some(x => 'situ:' + x.id === S.situ));
        return `
          <li class="action ${g.urgent ? 'urgent' : ''} ${isOpen ? 'open' : ''}">
            <button class="action-head" aria-expanded="${isOpen}" onclick="App.toggle('situ', '${key}', this)">
              ${g.urgent ? '<span class="tag tag-danger">긴급</span>' : ''}
              <span class="action-label">${g.t}</span>
              <span class="action-count">${subs.length}개 상황</span>
              <span class="chevron" aria-hidden="true"></span>
            </button>
            ${isOpen ? `<div class="action-body">${subs.map(s => this.situDetail(s, subs.length > 1)).join('')}</div>` : ''}
          </li>
        `;
      }).join('');
      return `
        <div class="result-head"><h2 class="result-count">큰 상황으로 바로 찾기</h2></div>
        <ul class="action-list">${groupRows}</ul>
      `;
    }

    const matches = this.guideMatches(query);
    const resultRows = matches.map(s => {
      const key = 'situ:' + s.id;
      const isOpen = S.situ === key;
      const urgent = s.urgency === URGENCY_ORDER[0];
      return `
        <li class="action ${urgent ? 'urgent' : ''} ${isOpen ? 'open' : ''}">
          <button class="action-head" aria-expanded="${isOpen}" onclick="App.toggle('situ', '${key}', this)">
            <span class="action-label">${s.title}</span>
            ${urgencyBadge(s.urgency)}
            <span class="chevron" aria-hidden="true"></span>
          </button>
          ${isOpen ? `<div class="action-body">${this.situDetail(s, false)}</div>` : ''}
        </li>
      `;
    }).join('');

    const conditionParts = [
      queryActive ? `검색 ‘${escapeAttr(query.trim())}’` : '',
      selected.length ? selected.join(' · ') : ''
    ].filter(Boolean);

    const benefitHits = queryActive ? matchBenefits(query) : [];
    const hint = benefitHits.length ? `
      <div class="callout callout-note bf-hint">
        <p class="callout-title">‘${escapeAttr(query.trim())}’은(는) 회복·보호 제도에서 찾을 수 있어요</p>
        <button class="link-btn" data-q="${escapeAttr(query.trim())}" onclick="App.searchCare(this.dataset.q)">회복·보호에서 찾아보기 →</button>
      </div>` : '';
    return `
      ${hint}
      <div class="result-head" aria-live="polite">
        <div>
          <h2 class="result-count">${matches.length}개 상황을 찾았어요</h2>
          <p class="muted small">현재 조건: ${conditionParts.join(' · ')}</p>
        </div>
        <button class="btn btn-secondary" onclick="App.clearGuideTools()">검색·필터 초기화</button>
      </div>
      ${matches.length ? `<ul class="action-list">${resultRows}</ul>` : '<p class="note" id="guide-empty">검색어나 선택한 조건에 맞는 상황이 없어요. 검색어를 조금 짧게 입력하거나 조건을 줄여 다시 찾아보세요. 상담·치료비·변호사·경호 같은 지원은 <button class="link-btn" onclick="App.nav(\'support\')">지원 찾기</button>에서 찾을 수 있어요.</p>'}
    `;
  },

  renderGuide() {
    const S = this.state;
    const query = S.query || '';
    const queryActive = guideSearchTerms(query).length > 0;
    const filterActive = Object.keys(S.filters).length > 0;
    const selected = FILTER_DEFS.flatMap(d => S.filters[d.g] || []);
    const open = S.filterOpen === null ? isDesktop() || filterActive : S.filterOpen;
    // 화면 전체를 다시 그리면 입력창도 새로 만들어지므로 남아 있던 조합 상태는 버려요
    this._guideComposing = false;

    return `
      <section class="section page">
        ${this.eyebrow('판단')}
        <h1 class="page-title">상황별 도움</h1>
        <p class="muted">떠오르는 단어로 검색하거나, 상세 조건과 큰 상황에서 바로 찾아보세요.</p>
        ${this.emergencyNote()}

        <div class="tool-panel guide-search-panel">
          <label class="guide-search-label" for="guide-search">어떤 일이 있었나요?</label>
          <div class="guide-search-field">
            <input id="guide-search" class="guide-search-input" type="search"
              value="${escapeAttr(query)}"
              placeholder="욕설, 담임교체, 녹음, 생기부, 아동학대 신고..."
              autocomplete="off" enterkeyhint="search"
              oninput="App.onGuideInput(event)"
              aria-describedby="guide-search-hint">
            <button type="button" id="guide-search-clear" class="guide-search-clear" onclick="App.clearGuideSearch()" aria-label="검색어 지우기" ${queryActive ? '' : 'hidden'}>지우기</button>
          </div>
          <p id="guide-search-hint" class="muted small guide-search-hint">정확한 용어를 몰라도, 떠오르는 단어로 검색할 수 있어요.</p>
        </div>

        <details class="tool-panel filter-panel disclosure disclosure-box" ${open ? 'open' : ''} ontoggle="App.state.filterOpen = this.open">
          ${disclosureHead('상세 조건으로 찾기', '주체·유형·긴급성 등 5가지 조건으로 좁혀 보기', selected.length ? `<span class="badge badge-accent">${selected.length}개 선택</span>` : '')}
          <div class="filter-rows" id="guide-filter-rows">${this.guideFilterRowsHtml()}</div>
        </details>

        <div id="guide-results" class="guide-results">${this.guideResultsHtml()}</div>
        <p class="muted small">구체적인 사안의 교육활동 침해 해당 여부는 사실관계 조사와 지역교권보호위원회 심의로 판단돼요.</p>
        ${this.renderSources('guide')}
      </section>
    `;
  },

  // ══════════════ 지원 찾기 = 연결 → 유형 선택 → 신청·상담 ══════════════
  // 현재 지역에서 실제로 지원이 있는 유형만
  availableTypes() {
    const R = this.R;
    return R ? SUPPORT_TYPES.filter(t => R.programs.some(p => inType(p, t))) : SUPPORT_TYPES;
  },

  // 지역 지원 허브: 왼쪽 대표 창구, 오른쪽 공식 확인된 바로가기(교육활동 보호 전용 신청·상담·안내만)
  // 시·도교육청 일반 홈페이지는 바로가기에 두지 않아요. 전용 안내보다 먼저 눈에 띄고, 다시 메뉴를 찾아야 해서예요(푸터 ‘최신 안내 확인’에는 남겨요)
  renderHub(R) {
    const links = (R.links || []).slice().sort((a, b) => CHANNEL_ORDER.indexOf(a.type) - CHANNEL_ORDER.indexOf(b.type));
    // 바로가기 줄: 이름(제목) + 종류(보조 글) + ↗. 종류를 버튼 안 배지로 겹쳐 넣지 않아요
    const linkHtml = links.map(l => `
      <li><a class="link-row hub-link" href="${l.url}" target="_blank" rel="noopener" data-ol="${l.type}">
        <span class="link-row-text"><span class="link-row-title">${l.label}</span><span class="link-row-meta">${HUB_TYPE_LABEL[l.type]} · 새 창</span></span><span class="link-row-go" aria-hidden="true">↗</span>
      </a></li>
    `).join('');
    // 좁은 화면(768px 이하)에서는 대표 연락처·전화 버튼 아래의 안내 문장과 ‘바로 이용하기’를 한 줄씩 접어 두어
    // 지원 유형 선택이 첫 화면 가까이에 오게 해요(눌러서 펼치면 내용은 그대로). 넓은 화면은 지금처럼 펼친 채로 그려요.
    // 펼침 상태는 유형을 바꿔 다시 그려도 유지해요(App.state.hubInfo·hubLinks)
    // 넓은 화면에서 펼친 채로 그릴 때 생기는 toggle은 기억하지 않아요(좁은 화면으로 바뀌면 다시 접힌 채로 시작)
    const S = this.state;
    const wide = !isNarrow();
    const fold = (key, label, desc, body) => `
      <details class="disclosure hub-fold" ${wide || S[key] ? 'open' : ''} ontoggle="if (isNarrow()) App.state.${key} = this.open">
        ${disclosureHead(label, desc)}
        ${body}
      </details>`;
    return `
      <div class="hub">
        <div class="hub-main">
          <p class="hub-region">${R.short} 교육활동 보호 지원</p>
          ${this.contactBlock(R)}
          ${R.menu
            ? fold('hubInfo', '전화 연결 순서(ARS)', '번호를 누르면 연결되는 곳', `<ol class="hotline-menu">${R.menu.map(m => `<li>${m}</li>`).join('')}</ol>`)
            : fold('hubInfo', `${R.short} 연락 안내`, '전화하기 전에 알아 두면 좋은 내용', `<p class="muted small hub-summary">${linkifyPhone(R.hotSummary || R.menuNote || '')}</p>`)}
        </div>
        <div class="hub-links">
          ${fold('hubLinks', '바로 이용하기', `공식 지원 링크·${hasAgencyOnly(R) ? '담당 기관 안내' : '교육지원청 찾기'}`, `
          <p class="hub-links-title">바로 이용하기</p>
          <ul class="link-list">
            ${linkHtml}
            <li><button type="button" class="link-row hub-link" onclick="App.goHome('finder')"><span class="link-row-text"><span class="link-row-title">${finderLabel(R)}</span><span class="link-row-meta">${hasAgencyOnly(R) ? '교육지원청 대신 ' + R.agency.name.replace(R.office, '').trim() + '가 맡아요' : '시·군·구로 담당 교육지원청 찾기'}</span></span><span class="chevron right" aria-hidden="true"></span></button></li>
          </ul>`)}
        </div>
      </div>
    `;
  },

  renderSupport() {
    const S = this.state;
    const R = this.R;
    if (!R) {
      return `
        <section class="section page">
          ${this.eyebrow('연결')}
          <h1 class="page-title">지원 찾기</h1>
          <p class="muted">지원 이름·신청 방법·연락처는 시·도교육청마다 달라요.</p>
          ${this.renderRegionPicker('근무 지역을 선택해 주세요')}
        </section>
      `;
    }
    const types = this.availableTypes();
    // 상황별 도움에서 넘어온 ‘관련 지원’ 묶음(여러 유형을 한 번에). 현재 지역에 있는 유형만 남겨요
    const relTypes = S.related ? types.filter(t => S.related.ids.includes(t.id)) : [];
    const relMode = S.supportType === 'related' && relTypes.length > 0;
    const cur = relMode ? null : types.find(t => t.id === S.supportType);
    const areasOf = list => list.flatMap(t => t.areas);
    const chipDefs = [
      ...(relTypes.length ? [{ id: 'related', label: '이 상황 관련', areas: areasOf(relTypes) }] : []),
      { id: 'all', label: '전체' }, ...types
    ];
    const selectedId = relMode ? 'related' : (cur ? cur.id : 'all');
    const chips = chipDefs.map(t => {
      const on = selectedId === t.id;
      const n = t.id === 'all' ? R.programs.length : R.programs.filter(p => inType(p, t)).length;
      return `<button class="chip ${on ? 'active' : ''}" aria-pressed="${on}" onclick="App.setState({ supportType: '${t.id}' }, this)">${t.label} <span class="chip-count">${n}</span></button>`;
    }).join('');
    const programs = R.programs.filter(p => relMode ? relTypes.some(t => inType(p, t)) : (!cur || inType(p, cur)));
    const items = programs.map(p => `
      <li class="support-item" data-sp="${escapeAttr([p.t, p.sum, programAreas(p).join(' '), SUPPORT_TYPES.filter(t => inType(p, t)).map(t => t.label + ' ' + t.desc).join(' '), p.org].join(' '))}">
        <div class="support-head">
          <h3 class="sub-title">${titleHtml(p.t)}</h3>
          ${statusBadgeHtml(p)}
        </div>
        ${periodPassed(p) ? callout('caution', '기간 확인', `공식 안내의 기간(${fmtDate(p.validUntil)}까지)이 지났어요. 지금도 운영하는지, 지원 내용·신청 방법이 바뀌었는지 공식 안내나 담당 기관에 먼저 확인하세요.`, 'support-period') : ''}${p.change ? changeNotice(p.change) : ''}
        <p>${p.sum}</p>
        ${p.criteria ? criteriaBox(p.criteria) : p.amount ? `<p class="support-amount"><span class="support-amount-label">지원 범위 · ${R.short} 기준</span> ${p.amount}</p>` : ''}
        ${p.apply || p.contact || p.contacts ? this.facts([
          ['어디에 신청하나요?', p.apply || ''],
          // 용도가 다른 번호(contacts)는 용도별로 나눠 보여 줘요
          ...(p.contacts ? p.contacts.map(c => [c.label, contactUnits(linkifyPhone(c.value))]) : [['연락처', p.contact ? contactUnits(linkifyPhone(p.contact)) + (p.contactStatus === 'unverified' ? ' <span class="contact-status">현재 운영 여부 확인 전</span>' : '') : '']])
        ]) : `<p class="muted small">신청 방법·연락처는 아래 공식 안내나 소속 학교에 확인하세요.</p>`}
        ${this.supportDetail(p)}
        ${actionButtons(programChannels(p))}
        <p class="muted small">${sourceLine(R, p)}</p>
      </li>
    `).join('');
    const directory = R.orgs.map(o => `
      <li><span class="dir-name">${o.name}</span>${o.contact ? `<span class="dir-contact">${linkifyPhone(o.contact)}</span>` : ''}</li>
    `).join('');
    // 회복·보호 안내 한 줄: 넓은 화면은 제목 아래, 좁은 화면(768px 이하)은 지원 유형 선택 바로 아래(유형 선택이 첫 화면에 오게)
    const narrow = isNarrow();
    const careNote = `<p class="muted small">특별휴가·병가·휴직처럼 직접 사용하는 제도는 <button class="link-btn small" onclick="App.nav('care')">회복·보호</button>에 있어요.</p>`;
    return `
      <section class="section page">
        ${this.eyebrow('연결')}
        <h1 class="page-title">지원 찾기</h1>
        <p class="muted">${R.name}에서 이용할 수 있는 상담·치료·법률·경호 등 지원을 찾아보세요.</p>
        ${narrow ? '' : careNote}
        ${this.renderHub(R)}
        <div class="tool-panel">
          <p class="tool-title">어떤 도움이 필요하신가요?</p>
          <div class="chip-row" role="group" aria-label="도움 유형">${chips}</div>
          ${narrow ? careNote.replace('class="muted small"', 'class="muted small tool-note"') : ''}
        </div>
        <div class="result-head" aria-live="polite">
          <div>
            <h2 class="result-count">${relMode ? `이 상황과 관련된 지원: ${relTypes.map(t => t.label).join(' · ')}` : `${R.short} ${cur ? cur.label + ' 지원' : '지원 전체'} ${programs.length}건`}</h2>
            ${relMode ? `<p class="muted small">${(this.situById(S.related.situId) || { title: '선택한 상황' }).title} · ${R.short} 지원 ${programs.length}건</p>` : ''}
          </div>
          ${relMode || cur ? `<button class="btn btn-secondary" onclick="App.setState({ supportType: 'all' })">전체 보기</button>` : ''}
        </div>
        <div class="sup-print" data-print>
        ${cur ? this.supportGuideBox(cur) : ''}
        <div class="tool-panel guide-search-panel sup-search-panel">
          <label class="guide-search-label" for="sup-search">찾는 지원이 있나요?</label>
          <div class="guide-search-field">
            <input id="sup-search" class="guide-search-input" type="search" value="${escapeAttr(this._supQuery || '')}"
              placeholder="상담, 치료비, 변호사, 경호, 공제, 민원, 갈등조정..." autocomplete="off" enterkeyhint="search"
              oninput="App.filterSupport(this.value)" aria-describedby="sup-count">
            <button type="button" id="sup-search-clear" class="guide-search-clear" onclick="App.clearSupportSearch()" aria-label="검색어 지우기" ${guideSearchTerms(this._supQuery || '').length ? '' : 'hidden'}>지우기</button>
          </div>
          <p id="sup-count" class="muted small guide-search-hint" aria-live="polite"></p>
        </div>
        <ul class="support-list" id="support-results">${items}</ul>
        </div>
        <p class="note" id="sup-empty" hidden>검색어에 맞는 지원이 없어요. 위 유형에서 고르거나 ${contactModel(R).main ? '대표번호' : '학교급별 번호'}(${this.inlineContacts(R)})로 문의하세요.</p>
        <h2 class="h2">기관 연락처</h2>
        <ul class="directory">
          ${directory}
          <li><span class="dir-name">${hasAgencyOnly(R) ? '담당 기관' : '담당 교육지원청'}</span><span class="dir-contact"><button class="link-btn" onclick="App.goHome('finder')">${finderLabel(R)}</button></span></li>
          <li><span class="dir-name">경찰(긴급 상황)</span><span class="dir-contact"><a href="tel:112">112</a></span></li>
        </ul>
        ${this.renderSources('support')}
      </section>
    `;
  },

  // 지원 유형의 공통 기준(접힘) + 회복·보호 제도 연결. 지역 사업은 아래 카드에 있어요
  supportGuideBox(t) {
    const g = t.guide;
    const careIds = t.care ? t.care.ids.map(benefitById).filter(Boolean) : [];
    return `
      <div class="sup-guide">
        ${g ? `
          <details class="disclosure disclosure-box sup-guide-detail">
            ${disclosureHead(`${t.label} 지원 공통 기준`, '지원 내용 · 대상 · 신청 시기 · 신청처')}
            <div class="disclosure-body">
              <div class="bf-grid">${this.facts([['어떤 지원인가요?', g.what], ['누가 받을 수 있나요?', g.who]])}${this.facts([['언제 신청하나요?', g.when], ['어디에 신청하나요?', g.apply]])}</div>
              ${missedBox(g.missed, '놓치기 쉬워요')}
              ${refsBox(g.refs, g.basis)}
            </div>
          </details>` : ''}
        ${careIds.length ? `
          <div class="block block-warm bf-cross">
            <p class="block-title">${t.care.q}</p>
            <p class="block-desc">회복·보호에서 함께 확인할 수 있는 제도예요.</p>
            <ul class="link-list cols">${careIds.map(benefitChip).join('')}</ul>
          </div>` : ''}
        ${t.id === 'office' ? `<button class="btn btn-secondary" onclick="App.goHome('finder')">${finderLabel(this.R)} →</button>` : ''}
        ${this.shareTools({ page: 'support', supportType: t.id, regionId: this.state.regionId }, '지원 찾기 · ' + t.label, true)}
      </div>
    `;
  },

  // 지원 카드의 ‘자세히’: 누가·언제·준비물·주의·담당(공식 자료로 확인한 값만, 없는 항목은 숨겨요)
  supportDetail(p) {
    // 지원 기준(criteria)에 ‘지원 대상’·‘신청 기한’ 행이 있으면 같은 내용을 여기서 다시 보여 주지 않아요
    const moved = new Set((p.criteria || []).map(r => CRITERIA_REPLACES[r.label]).filter(Boolean));
    const rows = [
      ['누가 이용할 수 있나요?', moved.has('eligibility') ? '' : p.eligibility || p.target], ['언제 신청하나요?', moved.has('timing') ? '' : p.timing],
      ['준비하면 좋은 것', p.documents], ['주의할 점', p.caution], ['담당', p.org]
    ].filter(([, v]) => v);
    if (!rows.length) return '';
    // 접힌 줄의 보조 설명은 안에 든 항목 이름을 짧게(대상 · 신청 시기 · 준비물 · 주의할 점 · 담당)
    const short = { '누가 이용할 수 있나요?': '대상', '언제 신청하나요?': '신청 시기', '준비하면 좋은 것': '준비물' };
    return `
      <details class="disclosure disclosure-line support-more">
        ${disclosureHead('신청 전 확인할 내용', rows.map(([k]) => short[k] || k).join(' · '))}
        <div class="disclosure-body">${this.facts(rows)}</div>
      </details>
    `;
  },

  // ══════════════ 화면별 출처 ══════════════
  // 지역을 고르면 그 지역 sources 중 이 화면 용도(uses)에 맞는 자료만 ‘안내 근거 · 지역’으로 보여 주고,
  // 전국 공통 법적·정책 근거(COMMON_PUBLIC_SOURCES)는 그 아래 작게 붙여요(교육지원청 찾기 제외). 다른 시·도 자료나 내부 검증 자료는 보이지 않아요.
  // 지역 자료가 없는 화면(또는 공통 모드)은 ‘공통 안내 근거’만 보여 줘요.
  renderSources(use) {
    const R = this.R;
    const own = R ? R.sources.filter(s => (s.uses || []).includes(use)) : [];
    if (own.length) {
      // 교육지원청 찾기는 관할 자료만(공통 법적·정책 근거는 관할과 무관해 붙이지 않아요)
      return sourceBox(`안내 근거 · ${R.short}`, own, latestDate(own), '', use === 'finder' ? [] : COMMON_PUBLIC_SOURCES);
    }
    if (use === 'finder') return '';
    const note = R ? `${R.office}의 세부 기준은 소속 교육(지원)청 안내를 확인해 주세요.` : '';
    return sourceBox('공통 안내 근거', COMMON_PUBLIC_SOURCES, latestDate(COMMON_PUBLIC_SOURCES), note);
  },

  // ══════════════ 푸터(서비스 안내) ══════════════
  renderFooter() {
    const R = this.R;
    return `
      <footer class="site-footer">
        <div class="footer-inner footer-grid">
          <div class="footer-main">
            <p class="footer-title">선생님 곁에 · 서비스 안내</p>
            <p>교사를 위한 교육활동 보호·대응 가이드예요.</p>
            <p>공식 기관이 운영하는 서비스가 아니며, 시·도교육청 공식 자료를 바탕으로 정리했어요.</p>
            <p>실제 사안의 판단과 절차는 학교와 ${R ? R.office : '소속 시·도교육청'}, 소속 교육지원청의 최신 안내를 따라 주세요.</p>
            <p>선택한 지역, 대응 절차·행동 체크, 업데이트 알림 확인 여부, 공지 숨김 설정은 이 기기에만 저장하고 서버로 보내지 않아요.</p>
            ${this.statsNotice()}
          </div>
          <div class="footer-side">
            <div class="footer-official">
              <p class="footer-side-title">최신 안내 확인</p>
              ${R
                ? `<p>최신 내용은 <a href="${R.officeUrl}" target="_blank" rel="noopener" data-ol="office">${R.office} 홈페이지<span class="sr-only"> (새 창)</span> <span aria-hidden="true">↗</span></a>에서 확인하세요.</p>`
                : `<p>공통 안내는 교육부 「교육활동 보호 매뉴얼」과 관련 법령을 바탕으로 해요. 근무 지역을 고르면 그 시·도교육청 안내를 함께 보여 줘요.</p>`}
              <p>화면마다 아래쪽 ‘안내 근거’에 그 화면에 쓴 공식 자료를 적어 두었어요.</p>
            </div>
            <div id="notice-footer">${window.TCNotice ? TCNotice.footerHtml() : ''}</div>
            ${UpdateUI.footerBlock()}
            ${this.feedbackCard()}
            ${authorCredit()}
          </div>
        </div>
      </footer>
    `;
  },

  // 이용 통계 안내(stats.js가 실제로 보내는 값과 같아야 해요). 통계 파일이 없으면 보이지 않아요
  statsNotice() {
    if (!window.TCStats) return '';
    return `
      <details class="footer-stats">
        <summary>이용 통계 안내</summary>
        <p>서비스 개선을 위해 개인을 알아볼 수 없는 집계 통계만 모아요.</p>
        <ul>
          <li>모으는 것: 본 화면과 펼친 항목(제도·상황·지원 유형 등)의 조회 수, 사이트에서 고른 지역, 기기 종류(PC·모바일·태블릿), 들어온 경로의 종류(검색·카카오톡 등), 이 기기의 오늘 첫 방문 여부, 방문한 시간대(시 단위), 검색 결과가 있었는지(결과 수 구간만), 켠 상황 조건, 누른 신청·상담·안내·전화 버튼의 종류, 인쇄·링크 복사, 공지를 보고 닫은 횟수</li>
          <li>모으지 않는 것: 이름·학교·연락처, IP 주소, 쿠키, 검색어, 체크 내용, 이전 페이지 주소, 누른 링크의 주소·전화번호</li>
          <li>보관: 날짜별 건수로만 저장하고, 개인을 알아볼 수 없는 집계라 서비스 개선 기록으로 계속 보관해요. 운영자(진진쌤)만 집계 화면으로 확인해요.</li>
          <li>브라우저의 추적 거부(Global Privacy Control·Do Not Track)를 켜면 보내지 않아요.</li>
        </ul>
      </details>
    `;
  },

  feedbackCard() {
    if (!feedbackEnabled()) return '';
    const S = this.state;
    const link = (type, text, cls) => `<a class="${cls}" href="${escapeAttr(buildFeedbackUrl(S, type))}" target="_blank" rel="noopener" data-ol="feedback">${text}<span class="sr-only"> (의견 양식, 새 창)</span></a>`;
    return `
      <section class="fb-card" aria-labelledby="fb-title">
        <h2 class="fb-title" id="fb-title">의견을 들려주세요</h2>
        <p class="fb-q">이 안내가 도움이 되었나요?</p>
        <div class="fb-choices">
          ${link('helpful', '도움이 되었어요', 'fb-btn')}
          ${link('needs-improvement', '보완이 필요해요', 'fb-btn')}
        </div>
        <p class="fb-more">정보가 바뀌었거나 잘못된 내용을 발견하셨다면 알려 주세요.</p>
        <p class="fb-more-link">${link('general', '의견 보내기 <span aria-hidden="true">↗</span>', 'fb-link')}</p>
        <p class="fb-privacy">학생·보호자·교직원의 이름, 학교명, 연락처 등 개인을 식별할 수 있는 정보나 구체적인 사건 내용은 입력하지 마세요.</p>
      </section>
    `;
  },

  // ══════════════ 모바일 하단 내비게이션 ══════════════
  renderBottomNav() {
    const S = this.state;
    const tabs = PAGES.map(([id, label]) => `
      <button class="bn-btn ${S.page === id ? 'active' : ''}" ${S.page === id ? 'aria-current="page"' : ''} onclick="App.nav('${id}')">
        <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg><span>${label}</span>
      </button>
    `).join('');
    return `<nav class="bottom-nav" aria-label="하단 메뉴">${tabs}</nav>`;
  }
};

// 화면에 보이는 지역 순서: 가나다순(지역 선택 카드·헤더 지역 목록·공통 화면의 지역 버튼이 같은 순서).
// 데이터 등록 순서(REGION_ORDER)와 지역 id·공유 주소는 그대로예요
const REGION_LIST = REGION_ORDER.slice().sort((a, b) => REGIONS[a].short.localeCompare(REGIONS[b].short, 'ko'));

// ── 단색 선형 아이콘(24×24, 선 색은 글자색을 따라요) ──
// 하단 메뉴(home·proc·guide·care·support)와 홈 입구(HOME_ENTRIES.icon)·회복·보호 제도(BENEFITS.icon)가 같은 모양 규칙을 써요.
// 아이콘은 장식이라 화면 읽기에는 숨기고(aria-hidden), 이름은 옆의 제목이 맡아요. 새 이름은 tools/check-data.js가 이 목록과 대조해요
const ICONS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  proc: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  guide: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4l3 2"/>',
  care: '<path d="M12 20s-7-4.3-8.9-8.6A4.9 4.9 0 0 1 12 6.6a4.9 4.9 0 0 1 8.9 4.8C19 15.7 12 20 12 20z"/>',
  support: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  alert: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  question: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 4.9.7c0 1.7-2.4 2.1-2.4 3.6M12 17h.01"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  medical: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M12 8v8M8 12h8"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M12 11v5M9.5 13.5h5"/>',
  bed: '<path d="M3 18V7M3 14h18v4M21 14v-2.5A2.5 2.5 0 0 0 18.5 9H11v5"/><circle cx="7" cy="11" r="1.6"/>',
  pulse: '<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>',
  document: '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 17h5"/>',
  separate: '<path d="M12 4v16M9 12H3M6 9l-3 3 3 3M15 12h6M18 9l3 3-3 3"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z"/><path d="M9 12l2 2 4-4"/>',
  transfer: '<path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/>',
  sprout: '<path d="M12 20v-8"/><path d="M12 12c0-3.5-2.6-5.5-7-5.5 0 3.6 2.6 5.5 7 5.5zM12 10c0-3.2 2.4-5 6.5-5 0 3.2-2.4 5-6.5 5z"/>'
};

function iconSvg(name, cls) {
  return ICONS[name] ? `<svg class="ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>` : '';
}

// 지원 이름 끝의 괄호 설명(예: ‘교원보호공제(○○학교안전공제회)’)은 이름 아래 보조 줄로 나눠 보여 줘요.
// 데이터(p.t)는 그대로이고 화면만 나눠요. 화면 읽기에는 괄호를 그대로 읽어 줘요. 괄호가 끝에 없거나 앞부분이 너무 짧으면 그대로 둬요
function splitTitle(t) {
  const m = /^(.{2,}?)\s*\(([^()]+)\)$/.exec(t || '');
  return m ? { main: m[1], note: m[2] } : { main: t, note: '' };
}

function titleHtml(t) {
  const { main, note } = splitTitle(t);
  return note ? `${main}<span class="title-note"><span class="sr-only">(</span>${note}<span class="sr-only">)</span></span>` : main;
}

// ── 회복·보호(BENEFITS)·지원 유형(SUPPORT_TYPES) 헬퍼 ──
function benefitById(id) {
  return BENEFITS.find(b => b.id === id) || null;
}

function supportTypeById(id) {
  return SUPPORT_TYPES.find(t => t.id === id) || null;
}

// 지원 항목의 area는 문자열 또는 배열이에요(법률 상담과 수사·소송 지원을 함께 하는 사업)
function programAreas(p) {
  return [].concat(p.area);
}

function inType(p, t) {
  return programAreas(p).some(a => t.areas.includes(a));
}

// 핵심 범위 배지 + 교원 신분 배지(국·공립 기준 / 신분별 확인). 사용자의 신분을 추정하지 않고 적용 범위만 알려요
function benefitBadges(b) {
  const scope = EMPLOYMENT_SCOPES[b.employment];
  const own = (b.badges || []).map((t, i) => `<span class="bf-badge ${i ? 'bf-cond' : ''}">${t}</span>`).join('');
  return own + (scope && scope.badge ? `<span class="bf-badge bf-scope">${scope.badge}</span>` : '');
}

// 회복·보호 제도 바로가기 줄: 제도 이름 + 핵심 조건 한 줄(배지를 버튼 안에 겹쳐 넣지 않아요). <ul class="link-list"> 안에 넣어요
function benefitChip(b) {
  const first = (b.badges || [])[0];
  return `<li><button type="button" class="link-row" onclick="App.openBenefit('${b.id}')"><span class="link-row-text"><span class="link-row-title">${b.t}</span>${first ? `<span class="link-row-meta">${first}</span>` : ''}</span><span class="chevron right" aria-hidden="true"></span></button></li>`;
}

// 지원 유형 바로가기 줄: 지역을 골랐으면 ‘인천 상담·회복 지원’처럼 지역을 붙이고, 보조 글은 유형 설명이에요.
// 설명 길이가 유형마다 달라 늘 ‘제목 위 · 설명 아래’ 두 줄로 그려 목록의 줄 높이를 맞춰요(link-row-stack)
function supportChip(t, R) {
  return `<li><button type="button" class="link-row link-row-stack" onclick="App.openSupport('${t.id}')"><span class="link-row-text"><span class="link-row-title">${R ? R.short + ' ' : ''}${t.label} 지원</span><span class="link-row-meta">${t.desc}</span></span><span class="chevron right" aria-hidden="true"></span></button></li>`;
}

// 접이식 요약 줄: 제목 · 보조 설명 · (선택) 상태 배지 · 펼침 아이콘을 각각 나눠 둬요. 요약 줄 전체가 누르는 영역이에요
function disclosureHead(title, desc, extra) {
  return `<summary><span class="disclosure-text"><span class="disclosure-title">${title}</span>${desc ? `<span class="disclosure-desc">${desc}</span>` : ''}</span>${extra || ''}<span class="chevron" aria-hidden="true"></span></summary>`;
}

// 안내 상자: 제목은 따로 한 줄, 내용은 문단(문자열) 또는 목록(배열).
// kind: info(지금 할 일·다음 단계) · caution(주의) · danger(긴급) · note(참고)
function callout(kind, title, body, cls) {
  const content = Array.isArray(body) ? `<ul>${body.map(x => `<li>${x}</li>`).join('')}</ul>` : `<p>${body}</p>`;
  return `<div class="callout callout-${kind}${cls ? ' ' + cls : ''}"><p class="callout-title">${title}</p>${content}</div>`;
}

// 놓치기 쉬워요 상자(공통·지역 기준을 섞지 않고 각자의 상자에)
function missedBox(list, title) {
  return list && list.length ? callout('note', title, list) : '';
}

// 공식 근거: 조문 요약 + COMMON_PUBLIC_SOURCES 링크(접힘)
// verifiedAt: 제도(BENEFITS)를 공식 근거와 마지막으로 대조한 날(없으면 근거 자료의 확인일)
function refsBox(refs, basis, verifiedAt) {
  const srcs = (refs || []).map(id => COMMON_PUBLIC_SOURCES.find(s => s.id === id)).filter(Boolean);
  if (!basis && !srcs.length) return '';
  return `
    <details class="disclosure disclosure-line bf-refs">
      ${disclosureHead('공식 근거', srcs.length ? `${srcs.length}건 · ${fmtDate(verifiedAt || latestDate(srcs))} 자료 확인` : '')}
      <div class="disclosure-body">
        ${basis ? `<p>${basis}</p>` : ''}
        ${srcs.length ? `<ul class="source-common">${srcs.map(s => `<li><a href="${s.url}" target="_blank" rel="noopener" data-ol="source">${s.title}<span class="sr-only"> (새 창)</span></a></li>`).join('')}</ul>` : ''}
      </div>
    </details>`;
}

// 제도 검색(제목 + keywords + 요약, 공백으로 나눈 검색어는 모두 포함)
function matchesBenefit(b, terms) {
  const corpus = normalizeGuideSearch([b.t, ...(b.keywords || []), b.d].join(' '));
  return terms.every(t => corpus.includes(t));
}

function matchBenefits(query) {
  const terms = guideSearchTerms(query);
  if (!terms.length) return [];
  return BENEFITS.filter(b => {
    const corpus = normalizeGuideSearch([b.t, ...(b.keywords || [])].join(' '));
    return terms.every(t => corpus.includes(t));
  });
}

// ── 공통 모드(지역 미선택) 안내 문구 ──
// 특정 시·도의 번호·기관·사업·처리 기한을 넣지 않아요. 지역과 관계없이 먼저 확인할 기본 대응만 담아요
const COMMON_FIRST = [
  { t: '안전 확보', d: '폭행·협박·난입 등 즉각적인 위험이 있으면 현장을 벗어나고, 긴급하면 <a href="tel:112">112</a>에 신고하세요.', urgent: true },
  { t: '학교에 알리기', d: '관리자 또는 학교 교육활동 보호 담당자에게 상황을 공유하세요.' },
  { t: '사실관계 기록', d: '언제·어디서·어떤 일이 있었는지 시간순으로 적고, 문자·게시물·사진·영상 등은 원본을 보존하세요.' },
  { t: '필요한 지원 확인', d: '법률·심리·치료 지원이 필요하면 소속 학교나 교육(지원)청의 교육활동 보호 창구를 확인하세요.' }
];
// 대응 절차 4단계(STEPS)를 공통 수준으로 요약한 이름·설명(순서는 STEPS와 같아요)
const COMMON_FLOW = [
  { t: '학교 초기 대응', d: '안전 확보, 학교 보고, 보호조치 요청' },
  { t: '교육(지원)청 보고·조사', d: '학교 보고 후 사실관계 조사' },
  { t: '필요한 경우 심의', d: '침해 여부와 조치를 위원회에서 심의' },
  { t: '보호·회복 지원', d: '조치 이행, 심리상담·치료 등 회복 지원' }
];

// ── 신청·상담·안내 경로 ──
// 우선순위: 실제 신청 → 전화 → 카카오톡 → 공식 안내. 한 카드에 최대 3개까지만 보여요
const CHANNEL_ORDER = ['apply', 'phone', 'kakao', 'guide', 'office', 'officeGuide'];
// 지역 지원 허브의 링크 종류 표시
const HUB_TYPE_LABEL = { apply: '신청', kakao: '상담', guide: '안내' };
const CHANNEL_LABEL = { apply: '온라인 신청', kakao: '카카오톡 상담', phone: '전화 문의', guide: '공식 안내', office: '교육지원청 홈페이지', officeGuide: '교육활동보호 안내' };

// 지원 항목: 데이터의 channels + 전화 버튼. 용도별 번호(contacts)가 있으면 call이 붙은 번호로, 없으면 연락처의 첫 번호로 걸어요
function programChannels(p) {
  const list = (p.channels || []).slice();
  const callable = p.contacts && p.contacts.find(c => c.call);
  const phone = firstPhone(callable ? callable.value : p.contact);
  // contactStatus: 'unverified' — 현재 운영 여부를 확인하지 못한 기존 번호는 권하는 경로 뒤 보조 버튼으로 내려요
  if (phone) list.push(p.contactStatus === 'unverified' ? { type: 'phone', tel: phone, unverified: true } : { type: 'phone', tel: phone, label: callable ? callable.call : undefined });
  return list;
}

// 교육지원청: 대표번호 + 홈페이지 + 교육활동보호 안내 페이지(공식 확인된 것만 데이터에 있어요)
function officeChannels(o) {
  const list = [];
  const phone = firstPhone(o.contact);
  if (phone) list.push({ type: 'phone', tel: phone });
  if (o.url) list.push({ type: 'office', url: o.url, label: o.name });
  if (o.guideUrl) list.push({ type: 'officeGuide', url: o.guideUrl });
  return list;
}

function actionButtons(channels) {
  // 확인 전 번호(unverified)는 늘 맨 뒤, 주 버튼이 되지 않아요
  const rank = c => c.unverified ? CHANNEL_ORDER.length : CHANNEL_ORDER.indexOf(c.type);
  const sorted = channels.slice().sort((a, b) => rank(a) - rank(b)).slice(0, 3);
  if (!sorted.length) return '';
  return `<div class="channel-row">${sorted.map((c, i) => {
    const label = c.unverified ? '기존 번호(확인 필요)' : c.label || CHANNEL_LABEL[c.type];
    const cls = c.unverified ? 'btn btn-secondary btn-unverified' : i === 0 ? 'btn btn-primary' : 'btn btn-secondary';
    return c.type === 'phone'
      ? `<a class="${cls} btn-call" href="${telHref(c.tel)}"><span aria-hidden="true">☎</span> <span class="btn-label">${label}</span> <span class="btn-sub">${c.tel}</span></a>`
      : `<a class="${cls}" href="${c.url}" target="_blank" rel="noopener" data-ol="${c.type}">${label} <span aria-hidden="true">↗</span></a>`;
  }).join('')}</div>`;
}

// 긴급성 배지(색만으로 구분하지 않도록 글자로 표시)
function urgencyBadge(u) {
  const cls = u === URGENCY_ORDER[0] ? 'tag tag-danger' : u === URGENCY_ORDER[1] ? 'badge badge-accent' : 'badge';
  return `<span class="${cls}">${u}</span>`;
}

function isDesktop() {
  try { return window.matchMedia('(min-width: 769px)').matches; } catch (e) { return true; }
}

// CSS의 ‘@media (max-width: 768px)’(하단 메뉴·한 열 화면)와 같은 경계. 768~769px 사이 소수 너비에서도 CSS와 어긋나지 않게 max-width로 판단해요
function isNarrow() {
  try { return window.matchMedia('(max-width: 768px)').matches; } catch (e) { return false; }
}

function firstPhone(text) {
  const m = /(?<![\d-])(?:0\d{1,2}|1\d{3})-\d{3,4}(?:-\d{4})?(?![\d-])/.exec(text || '');
  return m ? m[0] : null;
}

// ── 저장소(사생활 보호 모드 등에서 실패해도 동작하도록 모두 try/catch) ──
function storeGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}

function storeSet(key, value) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch (e) {}
}

function loadChecks() {
  LEGACY_CHECK_KEYS.forEach(k => storeSet(k, null));
  try {
    const v = JSON.parse(storeGet(STORAGE_CHECKS) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch (e) { return {}; }
}

function loadActionChecks() {
  try {
    const v = JSON.parse(storeGet(STORAGE_ACTIONS) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch (e) { return {}; }
}

// ── 공유 주소 ──
// ?region=incheon&page=care&benefit=special-leave · ?region=seoul&page=guide&situ=physical-assault · ?region=gyeonggi&page=support&type=legal
// ?region=common&page=proc&step=2 · ?region=common&page=care&compare=leave
// 화면마다 그 화면의 항목 하나만 넣어요. 검색어·체크·스크롤·사소한 펼침 상태는 넣지 않아요.
// 지역은 늘 적어요(공통이면 region=common). 그래야 받는 사람이 저장해 둔 지역과 관계없이 보낸 사람이 보던 지역 그대로 열려요.
// 지역 선택 첫 화면(onboarding)에서만 지역을 적지 않아요
function shareParamsOf(st) {
  const q = new URLSearchParams();
  if (st.regionId && REGIONS[st.regionId]) q.set('region', st.regionId);
  else if (!st.onboarding) q.set('region', COMMON_REGION);
  const page = st.page || 'home';
  if (page !== 'home') q.set('page', page);
  // 회복·보호: 펼친 제도가 더 구체적이라 먼저, 없으면 비교표
  if (page === 'care' && st.benefit && benefitById(st.benefit)) q.set('benefit', st.benefit);
  else if (page === 'care' && st.compare && COMPARISONS.some(c => c.id === st.compare)) q.set('compare', st.compare);
  if (page === 'guide' && typeof st.situ === 'string' && st.situ.startsWith('situ:') && SITUS.some(x => 'situ:' + x.id === st.situ)) q.set('situ', st.situ.slice(5));
  if (page === 'support' && st.supportType && SUPPORT_TYPES.some(t => t.id === st.supportType)) q.set('type', st.supportType);
  if (page === 'proc' && Number.isInteger(st.step) && st.step > 0) q.set('step', String(st.step + 1));
  return q;
}

// relative: 주소창용(경로 + 쿼리), 아니면 다른 사람에게 보낼 전체 주소
function shareUrlOf(st, relative) {
  const qs = shareParamsOf(st).toString();
  const rel = location.pathname + (qs ? '?' + qs : '');
  return relative ? rel : location.origin + rel;
}

// 처음 들어온 주소의 공유 상태를 읽어요. 알 수 없는 값은 무시하고 기본 화면으로. 화면(page)이 정해졌으면 true
function applySharedQuery(S) {
  let q;
  try { q = new URLSearchParams(location.search); } catch (e) { return false; }
  const page = q.get('page');
  if (!page || !PAGES.some(([id]) => id === page)) return false;
  S.page = page;
  const benefit = q.get('benefit');
  const compare = q.get('compare');
  const situ = q.get('situ');
  const type = q.get('type');
  const step = parseInt(q.get('step'), 10);
  if (page === 'care' && compare && COMPARISONS.some(c => c.id === compare)) S.compare = compare;
  if (page === 'care' && benefit && benefitById(benefit)) S.benefit = benefit;
  if (page === 'guide' && situ && SITUS.some(x => x.id === situ)) S.situ = 'situ:' + situ;
  if (page === 'support' && type && SUPPORT_TYPES.some(t => t.id === type)) S.supportType = type;
  if (page === 'proc' && step >= 1 && step <= STEPS.length) S.step = step - 1;
  return true;
}

// Clipboard API를 못 쓸 때(권한·http 등) 선택 후 복사
function copyWithSelection(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) { return false; }
}

// ── 인쇄 ──
// 인쇄 머리: 서비스 이름 · 화면 > 항목 · 지역 기준 · 인쇄 날짜와 공유 주소
function fillPrintHead(title) {
  const head = document.getElementById('print-head');
  if (!head) return;
  const S = App.state;
  const R = App.R;
  const pageLabel = (PAGES.find(([id]) => id === S.page) || [, ''])[1];
  const today = new Date();
  head.innerHTML = `
    <p class="print-brand">선생님 곁에 · 교육활동 보호·대응 가이드</p>
    <p class="print-title">${title || pageLabel}</p>
    <p class="print-meta">${R ? R.name + ' 기준' : '전국 공통 기준'} · 2026년 공식 자료 기준 · 인쇄 ${today.getFullYear()}. ${today.getMonth() + 1}. ${today.getDate()}.</p>
    <p class="print-meta print-url">${escapeAttr(shareUrlOf(S, false))}</p>`;
}

// 이 내용만 인쇄할 때: 대상의 조상마다 형제 요소를 인쇄에서 숨기고, 대상 안의 접힌 상자(근거 등)는 펼쳐요
function preparePrint(target, title) {
  cleanupPrint();
  document.body.classList.add('print-focus');
  let el = target;
  while (el && el.id !== 'main' && el.parentElement) {
    [...el.parentElement.children].forEach(sib => { if (sib !== el && sib.id !== 'print-head') sib.setAttribute('data-print-hide', ''); });
    el = el.parentElement;
  }
  target.querySelectorAll('details:not([open])').forEach(d => { d.open = true; d.setAttribute('data-print-opened', ''); });
  fillPrintHead(title);
}

function cleanupPrint() {
  document.body.classList.remove('print-focus');
  document.querySelectorAll('[data-print-hide]').forEach(e => e.removeAttribute('data-print-hide'));
  document.querySelectorAll('[data-print-opened]').forEach(d => { d.open = false; d.removeAttribute('data-print-opened'); });
}

// 브라우저 메뉴로 인쇄할 때도 머리를 채우고, 펼쳐 둔 상세 안의 접힌 근거는 펼쳐요(닫힌 항목 전체를 펼치지는 않아요)
window.addEventListener('beforeprint', () => {
  if (document.body.classList.contains('print-focus')) return;
  fillPrintHead();
  document.querySelectorAll('.action.open details:not([open]), .sup-guide details:not([open])').forEach(d => { d.open = true; d.setAttribute('data-print-opened', ''); });
});
window.addEventListener('afterprint', cleanupPrint);

// 주소의 region: 시·도 id면 그 지역, common이면 공통(null), 없거나 알 수 없는 값이면 undefined(무시하고 저장된 지역을 써요)
function urlRegion() {
  let q = null;
  try { q = new URLSearchParams(location.search).get('region'); } catch (e) {}
  if (q === COMMON_REGION) return null;
  return q && REGIONS[q] ? q : undefined;
}

// 주소의 region → 저장된 지역 → 미선택 순.
// 공유 받은 주소의 지역은 이 탭의 화면에만 적용하고, 받는 사람이 저장해 둔 지역은 덮어쓰지 않아요
// (저장된 지역이 없을 때만 그 시·도를 저장해 다음 방문에 이어 써요. 일반 진입은 지금처럼 저장된 지역으로 열려요)
function initialRegionId() {
  const fromUrl = urlRegion();
  let saved = storeGet(STORAGE_REGION);
  if (saved && !REGIONS[saved]) { storeSet(STORAGE_REGION, null); saved = null; }
  if (fromUrl === undefined) return saved || null;
  if (fromUrl && !saved) storeSet(STORAGE_REGION, fromUrl);
  return fromUrl;
}

// ── 지역 데이터 도우미 ──
// 교육지원청 목록 → [{ area, office }] (시·군·구 가나다순)
// 교육지원청이 없고 담당 기관 하나(agency)만 있는 지역(세종). 지역을 고르지 않았으면 false
function hasAgencyOnly(R) {
  return !!(R && R.agency && !R.offices.length);
}
// ‘내 교육지원청 찾기’ 자리의 이름: 교육지원청이 없는 지역은 ‘담당 기관 안내’
function finderLabel(R) {
  return hasAgencyOnly(R) ? '담당 기관 안내' : '내 교육지원청 찾기';
}

function regionAreas(R) {
  return R.offices
    .flatMap(o => o.areas.map(area => ({ area, office: o })))
    .sort((a, b) => a.area.localeCompare(b.area, 'ko'));
}

// 연도·공제기간이 정해진 지원: validUntil(공식 안내에 적힌 운영·공제 기간의 마지막 날)이 한국 날짜로 지나면 카드에 ‘기간 확인 필요’를 보여요.
// 종료로 단정하지 않고 다시 확인하도록만 알려요. status(예: ‘2026 신청 마감’)가 있으면 그 배지는 그대로 두고 아래 ‘기간 확인’ 안내만 더해요.
// validUntil이 없는 항목(법령 절차·기간 미기재 제도)은 그대로예요. 운영자 재확인일은 reviewBy(도구만 읽음)
function periodPassed(p) {
  return !!p.validUntil && UpdateUI.today() > p.validUntil;
}

// ── 검증 상태 표시(Phase C1, docs/audit/verification-status-design-20261107.md) ──
// 날짜 문구는 ‘무엇을 확인했는지’만 말해요. 날짜가 지금 신청할 수 있다는 보장은 아니에요.
//  · checks가 없는 항목(기존 데이터): ‘YYYY. M. D. 자료 확인’ — 공식 자료와 대조한 날
//  · checks.terms: 대상·금액·기한·제외 조건을 원문으로 확인한 날 → ‘신청 조건 확인’
//  · checks.route: 신청 페이지·서식·접수처를 확인한 날 → ‘신청 경로 확인’
//  · 둘 다 있으면 더 이른 날짜를 써요(확인 범위를 넘겨 말하지 않게)
// checks는 선택 필드예요. 근거 없이 채우지 않고, verifiedAt에서 자동으로 만들지 않아요(점검 도구가 출처 연결을 검사).
function checkedScope(item) {
  const c = item && item.checks;
  if (!c) return null;
  if (c.terms && c.route) return { label: '신청 조건·경로 확인', date: c.terms < c.route ? c.terms : c.route };
  if (c.terms) return { label: '신청 조건 확인', date: c.terms };
  if (c.route) return { label: '신청 경로 확인', date: c.route };
  return null;
}

// 지원 카드 제목 옆 상태 배지는 하나만 보여요(배지가 늘지 않게). 앞에 있는 것이 우선해요.
//  1) 운영 상태(status가 ‘현재 시행 중’이 아님: 신청 마감·시범 운영·신청 전 확인) — 운영 여부·방식이 다를 때
//  2) 공식 기간이 지남(validUntil) — 운영 여부 재확인
//  3) 원문 게시물을 열 수 없음(reviewStatus: source-unavailable)
//  4) 공식 자료끼리 내용이 다름(checks.conflict) — 무엇이 다른지는 카드의 기간·주의 문구에 있어요
//  5) 일부 신청 조건 미확인(reviewStatus: review-needed) — 제도가 없다는 뜻도, 신청할 수 없다는 뜻도 아니에요
// 4)·5)는 경고색이 아닌 테두리 배지로 보여 주고, 색 없이 글자로 뜻이 전달돼요(화면 읽기 프로그램은 ‘상태:’를 함께 읽어요).
function statusBadge(p) {
  if (p.status && p.status !== '현재 시행 중') return { text: p.status, cls: 'badge badge-accent' };
  if (periodPassed(p)) return { text: '기간 확인 필요', cls: 'badge badge-accent' };
  if (p.reviewStatus === 'source-unavailable') return { text: '원문 열람 불가', cls: 'badge badge-check' };
  if (p.checks && p.checks.conflict) return { text: '자료 간 차이', cls: 'badge badge-check' };
  if (p.reviewStatus === 'review-needed') return { text: '조건 확인 필요', cls: 'badge badge-check' };
  return null;
}
function statusBadgeHtml(p) {
  const b = statusBadge(p);
  return b ? `<span class="${b.cls}"><span class="sr-only">상태: </span>${b.text}</span>` : '';
}

// source는 sources 배열 번호 하나 또는 번호 배열이에요(근거 자료가 둘 이상이면 ‘근거 자료 1·2’)
function sourceLine(R, item) {
  const ids = item.source === undefined ? [] : [].concat(item.source);
  const srcs = ids.map(i => R.sources[i]).filter(Boolean);
  // 확인 범위가 기록된 항목(checks)은 그 범위와 날짜, 아니면 자료와 대조한 날(verifiedAt, 없으면 근거 자료의 확인일)
  const scope = checkedScope(item);
  // 변경 안내(change)가 있는 카드는 ‘변경 확인’(바뀐 내용만 확인한 날)과 ‘전체 자료 확인’(verifiedAt)을 나눠 적어요
  const when = scope ? `${fmtDate(scope.date)} ${scope.label}` : `${fmtDate(item.verifiedAt || latestDate(srcs.length ? srcs : [R]) || R.verifiedAt)} ${item.change ? '전체 자료 확인' : '자료 확인'}`;
  const changed = item.change ? `${fmtDate(item.change.checkedAt)} 변경 확인 · ` : '';
  const links = srcs.filter(s => s.url).map((s, i, arr) =>
    `<a href="${s.url}" target="_blank" rel="noopener" data-ol="source" title="${escapeAttr(s.title)}" aria-label="${escapeAttr(`근거 자료${arr.length > 1 ? ' ' + (i + 1) : ''}: ${s.title} (새 창)`)}">근거 자료${arr.length > 1 ? ' ' + (i + 1) : ''}</a>`);
  // 원문 게시물이 사라진 항목은 날짜 옆에 짧게 알려요(reviewStatus: source-unavailable)
  const gone = item.reviewStatus === 'source-unavailable' ? ' · 원문 게시물을 지금 열 수 없어요' : '';
  return `${changed}${when}${gone}${links.length ? ' · ' + links.join(' · ') : ''}`;
}

// ── 지원 카드의 변경 안내·확인 수준별 지원 기준(선택 필드, docs/design-system.md ‘지원 카드 변경 안내·지원 기준’) ──
// 필드가 없는 카드는 지금 모양 그대로예요.
//  · change: { label, effectiveAt?, checkedAt, text } — 무엇이 바뀌었거나 열리지 않는지와 확인할 곳을 카드에서 한 번만, 제목·배지 바로 아래에
//  · criteria: [{ basis, label, value, ref? }] — 지원 범위(amount) 대신 확인 수준별 행. 현재 지원 기준 값만 굵게 보여요
const CRITERIA_BASIS = { current: '현재 지원 기준', prior: '기존 지원 기준', revision: '개정 안내(세부 조건 확인 필요)' };
// 지원 기준 행 이름 → 접힌 ‘신청 전 확인할 내용’에서 대신하는 항목(같은 내용을 두 곳에 두지 않아요)
const CRITERIA_REPLACES = { '지원 대상': 'eligibility', '신청 기한': 'timing', '지원 기간': 'timing' };
function changeNotice(c) {
  return callout('caution', `${c.label}${c.effectiveAt ? ` · ${fmtDate(c.effectiveAt)} 시행` : ''}`, c.text, 'support-change');
}
function criteriaBox(rows) {
  const groups = [];
  rows.forEach(r => {
    const last = groups[groups.length - 1];
    if (last && last.basis === r.basis) last.rows.push(r); else groups.push({ basis: r.basis, rows: [r] });
  });
  return `<div class="support-amount support-criteria">${groups.map(g => `<div class="criteria-group is-${g.basis}"><p class="support-amount-label">${CRITERIA_BASIS[g.basis]}</p><dl class="criteria-rows">${g.rows.map(r =>
    `<div><dt>${r.label}</dt><dd>${r.value}${r.ref ? `<span class="criteria-ref">${r.ref}</span>` : ''}</dd></div>`).join('')}</dl></div>`).join('')}</div>`;
}

// 접이식 출처 상자: 제목 · 자료 확인일 → 출처 목록(자료의 게시·시행일이 있으면 함께, + 안내 문구, + 공통 법적·정책 근거를 작게)
function sourceBox(label, sources, verifiedAt, note, common) {
  const dates = s => [s.sourceUpdatedAt ? `${fmtDate(s.sourceUpdatedAt)} 게시·시행` : '', s.verifiedAt ? `${fmtDate(s.verifiedAt)} 확인` : ''].filter(Boolean).join(', ');
  const list = arr => arr.map(s => `
    <li>${s.url ? `<a href="${s.url}" target="_blank" rel="noopener" data-ol="source">${s.title}<span class="sr-only"> (새 창)</span></a>` : s.title}${dates(s) ? ` <span class="muted">· ${dates(s)}</span>` : ''}</li>
  `).join('');
  return `
    <details class="disclosure disclosure-box source-box">
      ${disclosureHead(label, `${fmtDate(verifiedAt)} 자료 확인 · 자료 ${sources.length + (common ? common.length : 0)}건`)}
      <div class="disclosure-body">
        <ul>${list(sources)}</ul>
        ${note ? `<p>${note}</p>` : ''}
        ${common && common.length ? `<p class="source-sub">공통 법적·정책 근거</p><ul class="source-common">${list(common)}</ul>` : ''}
      </div>
    </details>
  `;
}

// ── 의견 받기(Google Form) ──
// 양식 주소(FEEDBACK_URL)와 미리 채우기 칸(FEEDBACK_FIELDS)은 data/common.js 한 곳에서만 정해요.
// 주소가 비어 있으면 의견 카드·링크를 아예 그리지 않아요(누를 수 없는 버튼·‘준비 중’ 표시 없음).
// 보내는 값: 의견 종류와 지금 보는 화면(공유 주소와 같은 지역·화면·항목). 검색어·체크·입력 내용은 보내지 않아요
const FEEDBACK_TYPES = ['helpful', 'needs-improvement', 'general'];
const FEEDBACK_HOST = /^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)/;

function feedbackEnabled() {
  return typeof FEEDBACK_URL === 'string' && FEEDBACK_HOST.test(FEEDBACK_URL);
}

// 공유 주소를 만드는 함수(shareParamsOf·shareUrlOf)를 그대로 써서 같은 상태만 꺼내요
function feedbackContext(st) {
  const q = shareParamsOf(st);
  const step = q.get('step');
  return {
    region: q.get('region') || COMMON_REGION,
    page: q.get('page') || 'home',
    item: q.get('benefit') || q.get('compare') || q.get('situ') || q.get('type') || (step ? 'step-' + step : ''),
    url: shareUrlOf(st, false)
  };
}

// FEEDBACK_FIELDS에 entry 번호가 적힌 칸만 미리 채워요(번호가 없으면 양식 주소만 열어요)
function buildFeedbackUrl(st, type) {
  if (!feedbackEnabled()) return '';
  let url;
  try { url = new URL(FEEDBACK_URL); } catch (e) { return ''; }
  const fields = (typeof FEEDBACK_FIELDS === 'object' && FEEDBACK_FIELDS) || {};
  const values = { type: FEEDBACK_TYPES.includes(type) ? type : 'general', ...feedbackContext(st) };
  let filled = false;
  for (const [key, value] of Object.entries(values)) {
    const entry = fields[key];
    if (value && typeof entry === 'string' && /^entry\.\d+$/.test(entry)) { url.searchParams.set(entry, value); filled = true; }
  }
  if (filled) url.searchParams.set('usp', 'pp_url');
  return url.toString();
}

// 상세(상황·제도·지원 유형) 아래의 한 줄 의견 링크. 큰 카드는 서비스 안내에만 있어요
function feedbackLine(st, label) {
  if (!feedbackEnabled()) return '';
  return `<p class="fb-line">정보가 달라졌거나 보완이 필요하면 알려 주세요. <a href="${escapeAttr(buildFeedbackUrl(st, 'general'))}" target="_blank" rel="noopener" data-ol="feedback" aria-label="${escapeAttr(label)} 의견 보내기 (의견 양식, 새 창)">의견 보내기 <span aria-hidden="true">↗</span></a></p>`;
}

function latestDate(sources) {
  return sources.map(s => s.verifiedAt).filter(Boolean).sort().pop();
}

function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${+m[1]}. ${+m[2]}. ${+m[3]}.` : '확인일 미기재';
}

// 이용 통계(stats.js)에 알리기 — 통계 파일이 없거나 실패해도 화면 동작은 그대로예요
function statsCall(fn, ...args) {
  try { if (window.TCStats && typeof window.TCStats[fn] === 'function') window.TCStats[fn](...args); } catch (e) { /* 무시 */ }
}

function telHref(num) {
  return 'tel:' + String(num).replace(/\(.*?\)/g, '').replace(/[^0-9]/g, '');
}

// 지역 연락처 모델: 대표(main) 0~1개 + 학교급별(levels) 번호. hotContacts가 없으면 hot 하나가 대표(라벨은 hotName)예요.
// hotContacts에서는 role: 'main'인 항목이 대표, 나머지는 학교급별 직통이에요. 대표가 없는 지역(예: 강원)은 학교급별 번호만 있어요
function contactModel(R) {
  if (!R.hotContacts) return { main: { label: R.hotName, value: R.hot }, levels: [] };
  const main = R.hotContacts.find(c => c.role === 'main') || null;
  return { main, levels: R.hotContacts.filter(c => c !== main) };
}

// 전화 버튼의 화면 읽기 이름: ‘{지역} {역할} {번호} 전화 걸기’(역할이 지역 이름으로 시작하면 지역은 한 번만)
function callAria(R, c) {
  return `${c.label.startsWith(R.short) ? '' : R.short + ' '}${c.label} ${c.value} 전화 걸기`;
}

function escapeAttr(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function normalizeGuideSearch(text) {
  return String(text == null ? '' : text).toLocaleLowerCase('ko-KR').replace(/\s+/g, '');
}

function guideSearchTerms(query) {
  return String(query || '').trim().toLocaleLowerCase('ko-KR').split(/\s+/).map(normalizeGuideSearch).filter(Boolean);
}

function matchesGuideSearch(situ, query) {
  const terms = guideSearchTerms(query);
  if (!terms.length) return true;
  const corpus = normalizeGuideSearch([
    situ.title,
    ...(situ.keywords || []),
    ...(situ.contexts || []),
    ...(situ.officialTypes || []),
    situ.example
  ].filter(Boolean).join(' '));
  return terms.every(term => corpus.includes(term));
}

// 공통 데이터 안의 지역 토큰을 현재 지역 값으로 바꿔요. 지역 미선택이면 중립 문구를 써요.
// 화면 글자 속 번호(전화번호·‘제2026-200호’ 같은 문서 번호)는 한 덩어리로 묶어 ‘052-’ / ‘243-8722’처럼 줄이 갈라지지 않게 해요.
// 지역 토큰 값뿐 아니라 데이터 문장(신청 방법·시기·주의할 점·근거 제목) 속 번호도 같아요. 태그 속성 값은 건드리지 않아요.
// 번호 뒤 ‘)가’ 같은 조사도 번호에 붙여 ‘…0344)’ / ‘가 안내해요’로 갈라지지 않게 해요.
// 가운뎃점은 앞 글자에 붙어 줄 맨 앞에 혼자 오지 않아요(줄은 점 뒤에서만 바뀌어요). 짧은 괄호 묶음(‘(중·고)’)과 뒤가 두 글자 이하인 묶음(‘유·초·특수’)은 갈리지 않아요
const TEXT_KEEP = /\d{2,4}-\d{3,4}(?:-\d{4})?(?:\(\d번\))?(?:\)[가-힣]+)?|\((?=[^()\s]*·)[^()\s]{3,7}\)|[^\s·]·(?:[^\s·]·)*(?:[가-힣]{1,2}(?![가-힣·]))?/g;
function T(str) {
  const R = REGIONS[App.state.regionId];
  const terms = R ? R.terms : NEUTRAL_TERMS;
  const token = (_, k) => k === 'TEL' ? (R ? telHref(R.hot) : 'tel:112') : terms[k];
  return String(str).split(/(<[^>]*>)/).map(part => {
    const filled = part.replace(/\{(HOT1|HOT2|HOT|CARE|TEL|OFFICER|LEGAL|MUTUAL|SOS|MEDIATE)\}/g, token);
    return part[0] === '<' ? filled : filled.replace(TEXT_KEEP, m => `<span class="${/^\d{2,4}-/.test(m) ? 'nowrap' : 'keep'}">${m}</span>`);
  }).join('');
}

// 구분 기호로 이어진 글을 의미 단위(.unit)로 나눠 줄이 단위 사이에서만 바뀌게 해요. 구분 기호 글자도 DOM에 그대로 남겨요
function units(parts, seps = []) {
  return `<span class="unit-list">${parts.map((p, i) => `<span class="unit">${i ? `<span class="unit-sep">${seps[i - 1] || ' · '}</span>` : ''}${p}</span>`).join('')}</span>`;
}
// ‘장학사 063-… · 주무관 063-…’처럼 ‘·’나 ‘/’로 이어진 연락처. 괄호 안의 구분 기호(‘(심리 … · 법률 …)’)는 나누지 않아요
function contactUnits(text) {
  const parts = String(text).split(/( · | \/ )(?![^()]*\))/);
  return parts.length < 3 ? text : units(parts.filter((_, i) => i % 2 === 0), parts.filter((_, i) => i % 2));
}

// 02-1234-5678, 1600-8787, 032-1395(1번), 112 형태의 번호에 전화 링크를 걸어요
// 109(자살예방 상담전화)는 번호 뒤에 ‘·’·‘(’·빈칸·끝이 올 때만 잡아요(‘109쪽’ 같은 숫자는 그대로 둬요)
function linkifyPhone(text) {
  return String(text).replace(/(\d{2,4}-\d{3,4}(?:-\d{4})?(?:\(\d번\))?|\b112\b|(?<![\d-])109(?=[·(\s]|$))/g, m => {
    return '<a href="' + telHref(m) + '" class="tel-link">' + m + '</a>';
  });
}

// ── 만든 사람(data/common.js SITE_AUTHOR) ──
// 공통 하단 서비스 안내의 맨 끝과 업데이트 내역 창 맨 아래에만 한 줄로 작게 보여요. 헤더·첫 화면·하단 메뉴에는 넣지 않아요.
// 블로그는 새 창으로 열고(지금 화면은 그대로), 화면 읽기 프로그램에는 ‘진진쌤 블로그(새 창에서 열기)’로 읽혀요
function authorCredit() {
  const A = typeof SITE_AUTHOR === 'object' && SITE_AUTHOR;
  if (!A || !A.name || !/^https:\/\//.test(A.blogUrl || '')) return '';
  return `<p class="author-credit">만든 사람 · <a href="${A.blogUrl}" target="_blank" rel="noopener noreferrer">${A.name}<span class="sr-only"> 블로그(새 창에서 열기)</span> <span aria-hidden="true">↗</span></a></p>`;
}

// ── 업데이트 알림(data/updates.js 하나로 헤더 표시·상단 안내바·내역 창·푸터를 만들어요) ──
// 자동으로 뜨는 창은 없어요. 내역 창은 누를 때만 열고, 주소(URL)·기록(history)은 바꾸지 않아요.
// 창은 #app 밖(body)에 두어 화면을 다시 그려도 닫히지 않아요. 저장이 막힌 브라우저에서도 이번 방문 동안은 메모리로 동작해요
const UpdateUI = {
  _seen: null,          // 저장이 실패해도 이번 방문에서는 읽음·닫음을 기억해요
  _bannerClosed: null,
  _trigger: null,

  // 공개 화면에서는 실제 지원 내용 변경만 표시합니다. 숨긴 항목의 id는 원본 기록에 유지합니다.
  list() { return typeof UPDATES !== 'undefined' && Array.isArray(UPDATES) ? UPDATES.filter(u => u.visibility !== 'internal' && u.type !== '기능 개선') : []; },
  latest() { return this.list()[0] || null; },
  // 정기점검과 실제 공개 변경을 구분하여 읽음 상태를 유지합니다.
  reviews() { return typeof WEEKLY_REVIEWS !== 'undefined' && Array.isArray(WEEKLY_REVIEWS) ? WEEKLY_REVIEWS : []; },
  latestReview() { return this.reviews()[0] || null; },
  // 날짜 최신순 통합 이력. 같은 날짜라면 실제 정보 변경을 정기점검보다 먼저 표시해요.
  history() {
    return [...this.list().map(u => ({kind: 'update', date: u.date, entry: u})),
      ...this.reviews().map(r => ({kind: 'review', date: r.checkedAt, entry: r}))]
      .sort((a,b) => b.date.localeCompare(a.date) || (a.kind === b.kind ? 0 : a.kind === 'update' ? -1 : 1));
  },
  // 정기점검은 정보를 확인한 기록이라 한 줄(날짜 · 정기점검 · 제목)로 간결하게 보여 줘요. 그 줄을 누르면 요약·점검 상세·후속 확인이 열려요(기본 접힘)
  reviewHtml(r) {
    const detailList = ds => ds && ds.length ? `<ul class="update-details">${ds.map(d => `<li>${d}</li>`).join('')}</ul>` : '';
    const followUp = r.followUpAt ? `<p class="update-follow-up">후속 확인 <time datetime="${r.followUpAt}">${this.day(r.followUpAt).full}</time></p>` : '';
    const details = detailList(r.details) + (r.followUpAt ? followUp + detailList(r.followUpDetails) : '');
    return `<li class="update-item is-review" data-history-kind="review" data-history-date="${r.checkedAt}"><details class="update-review-details"><summary><time datetime="${r.checkedAt}">${this.day(r.checkedAt).full}</time><span class="update-type is-review">정기점검</span><span class="update-review-title">${r.title}${r.followUpAt ? `<span class="update-review-follow"> · 후속 확인 ${this.day(r.followUpAt).short}</span>` : ''}</span></summary><p class="update-summary">${r.summary}</p>${details}</details></li>`;
  },
  // 3개월보다 오래된 기록은 달별로 접어요. 접는 것은 달 전체가 3개월보다 오래된 달뿐이에요(한 달이 둘로 나뉘지 않게).
  // 가장 최근 정보 변경과 정기점검은 오래되어도 접지 않아요. 반환: 이 달(YYYY-MM)보다 앞선 달을 접어요
  foldBefore() {
    const [y, m] = this.today().split('-').map(Number);
    let cut = new Date(Date.UTC(y, m - 1 - 3, 1)).toISOString().slice(0, 7);
    const u = this.latest(), r = this.latestReview();
    if (u && u.date.slice(0, 7) < cut) cut = u.date.slice(0, 7);
    if (r && r.checkedAt.slice(0, 7) < cut) cut = r.checkedAt.slice(0, 7);
    return cut;
  },
  // 통합 이력 → 화면 목록. 최신순 그대로 이어서 그리고, 접는 달은 ‘2026년 9월 · 정보 변경 2건 · 정기점검 4건’ 한 줄 아래에 모아요.
  // 달 안에는 더 묶지 않아요(정기점검 한 줄의 상세 접기만 그대로)
  historyHtml() {
    const cut = this.foldBefore();
    const row = h => h.kind === 'review' ? this.reviewHtml(h.entry) : this.updateHtml(h.entry);
    const months = [];
    let html = '';
    for (const h of this.history()) {
      const key = h.date.slice(0, 7);
      if (key >= cut) { html += row(h); continue; }
      const last = months[months.length - 1];
      if (last && last.key === key) last.items.push(h); else months.push({ key, items: [h] });
    }
    return html + months.map(({ key, items }) => {
      const [yy, mm] = key.split('-');
      const n = kind => items.filter(h => h.kind === kind).length;
      const counts = [n('update') ? `정보 변경 ${n('update')}건` : '', n('review') ? `정기점검 ${n('review')}건` : ''].filter(Boolean).join(' · ');
      return `<li class="update-month"><details class="update-month-details"><summary><span class="update-month-name">${yy}년 ${Number(mm)}월</span><span class="update-month-count">${counts}</span></summary><ol class="update-list">${items.map(row).join('')}</ol></details></li>`;
    }).join('');
  },
  seenId() {
    const id = this._seen || storeGet(STORAGE_UPDATE_SEEN);
    if (!id || typeof UPDATES === 'undefined' || !Array.isArray(UPDATES)) return id;
    // 예전 최신 UI 소식을 이미 읽었다면, 그보다 오래된 공개 정보 변경을 '새 소식'으로 다시 알리지 않아요.
    const seenIndex = UPDATES.findIndex(u => u.id === id);
    const latest = this.latest();
    const publicIndex = latest ? UPDATES.findIndex(u => u.id === latest.id) : -1;
    return seenIndex !== -1 && publicIndex !== -1 && seenIndex <= publicIndex ? latest.id : id;
  },
  unread() { const u = this.latest(); return !!u && this.seenId() !== u.id; },
  day(iso) { const [y, m, d] = iso.split('-'); return { full: `${y}.${m}.${d}`, short: `${m}.${d}` }; },
  today() { return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); }, // 한국 날짜

  // 상단 안내바: showBanner인 가장 최근 업데이트 하나. 닫았거나, 그 뒤(또는 그) 업데이트 내역을 이미 열어 봤거나, 기간이 지나면 숨겨요.
  // ‘지역 확대’ 안내바는 그 뒤에 지역 확대가 또 있으면 지난 소식이라 띄우지 않아요(내역·id·읽음 상태는 그대로)
  banner() {
    const list = this.list();
    const b = list.find(u => u.showBanner);
    if (!b || (b.bannerUntil && this.today() > b.bannerUntil)) return null;
    if (b.type === '지역 확대' && list.slice(0, list.indexOf(b)).some(u => u.type === '지역 확대')) return null;
    if (this._bannerClosed === b.id || storeGet(STORAGE_UPDATE_BANNER) === b.id) return null;
    const seen = list.findIndex(u => u.id === this.seenId());
    if (seen !== -1 && seen <= list.indexOf(b)) return null;
    return b;
  },

  // PC 헤더: 지역 선택 옆의 작은 글자 버튼(920px 이하에서는 CSS로 숨기고 strip·푸터로 안내해요)
  chip() {
    const u = this.latest();
    if (!u) return '';
    const isNew = this.unread();
    const review = this.latestReview();
    const label = !isNew && review && review.checkedAt > u.date ? `정기점검 ${this.day(review.checkedAt).short}` : `업데이트 ${this.day(u.date).short}`;
    return `<button type="button" class="update-chip${isNew ? ' is-new' : ''}" id="update-chip" aria-haspopup="dialog" onclick="UpdateUI.open('update-chip')">${isNew ? '<span class="update-dot" aria-hidden="true"></span>새 ' : ''}${label}<span class="sr-only"> 내역 보기</span></button>`;
  },

  // 헤더 바로 아래 한 줄: 큰 업데이트면 안내바(모든 폭), 아니면 920px 이하에서만 ‘새 업데이트’ 한 줄(읽으면 사라져요)
  strip() {
    const b = this.banner();
    if (b) {
      return `<div class="update-banner" id="update-strip" role="region" aria-label="새 소식">
        <div class="update-banner-inner">
          <p><span class="update-banner-label">새 소식</span> ${b.banner || b.title}</p>
          <button type="button" class="update-banner-more" id="update-banner-more" aria-haspopup="dialog" onclick="UpdateUI.open('update-banner-more')">자세히 보기</button>
          <button type="button" class="update-banner-close" aria-label="새 소식 안내 닫기" onclick="UpdateUI.closeBanner()"><span aria-hidden="true">×</span></button>
        </div>
      </div>`;
    }
    const u = this.latest();
    if (!u || !this.unread()) return '';
    return `<div class="update-line" id="update-strip">
      <button type="button" class="update-line-btn" id="update-line-btn" aria-haspopup="dialog" onclick="UpdateUI.open('update-line-btn')">
        <span class="update-dot" aria-hidden="true"></span><span class="update-line-text">새 업데이트 ${this.day(u.date).short} · ${u.title}</span><span aria-hidden="true">›</span>
      </button>
    </div>`;
  },

  // 공통 하단(서비스 안내): 최근 업데이트 한 건과 지원 지역 수, 전체 내역 열기
  footerBlock() {
    const u = this.latest();
    if (!u) return '';
    return `<div class="footer-update">
      <p class="footer-side-title">최근 지원 정보 변경</p>
      <p><span class="footer-update-date">${this.day(u.date).full}</span> ${u.title}</p>
      ${this.latestReview() ? `<p class="footer-update-meta">최근 정기점검 <span class="footer-update-date">${this.day(this.latestReview().checkedAt).full}</span> · 매주 점검</p>` : ''}
      <p class="footer-update-meta">${REGION_ORDER.length}개 시·도 안내</p>
      <button type="button" class="link-btn small" id="footer-update-btn" aria-haspopup="dialog" onclick="UpdateUI.open('footer-update-btn')">지원 정보 변경 내역 보기 <span aria-hidden="true">→</span></button>
    </div>`;
  },

  dialogHtml() {
    const items = this.historyHtml();
    return `<div class="update-dialog-body">
      <div class="update-dialog-head">
        <h2 class="update-dialog-title" id="update-dialog-title" tabindex="-1">지원 정보 변경 내역</h2>
        <button type="button" class="update-dialog-close" aria-label="지원 정보 변경 내역 닫기" onclick="UpdateUI.close()"><span aria-hidden="true">×</span></button>
      </div>
      <p class="update-dialog-note">실제 지원 정보 변경과 주간 정기점검을 날짜순(최신순)으로 안내해 드려요. 정기점검은 정보를 확인한 기록이며, 지원 내용이 바뀌었다는 뜻은 아니에요. 이전 변경 내역의 금액과 조건은 당시 기준이므로 신청할 때는 지역별 최신 안내를 확인해 주세요.</p>
      <ol class="update-list">${items}</ol>
      <div class="update-dialog-foot">${authorCredit()}<button type="button" class="btn btn-secondary" onclick="UpdateUI.close()">닫기</button></div>
    </div>`;
  },
  updateHtml(u) {
    return `
      <li class="update-item" data-history-kind="update" data-history-date="${u.date}">
        <p class="update-meta"><time datetime="${u.date}">${this.day(u.date).full}</time><span class="update-type">${u.type}</span></p>
        <h3 class="update-title">${u.title}</h3>
        <p class="update-summary">${u.summary}</p>
        ${u.details && u.details.length ? `<ul class="update-details">${u.details.map(d => `<li>${d}</li>`).join('')}</ul>` : ''}
      </li>`;
  },

  open(triggerId) {
    if (!this.list().length) return;
    this._trigger = triggerId;
    let d = document.getElementById('update-dialog');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'update-dialog';
      d.className = 'update-dialog';
      d.setAttribute('aria-labelledby', 'update-dialog-title');
      d.addEventListener('close', () => UpdateUI.afterClose());
      // 창 바깥(배경)을 누르면 닫아요
      d.addEventListener('click', e => { if (e.target === d) UpdateUI.close(); });
      document.body.appendChild(d);
    }
    d.innerHTML = this.dialogHtml();
    if (!d.open) {
      if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    }
    const title = document.getElementById('update-dialog-title');
    if (title) title.focus();
    this.markSeen();
  },

  close() {
    const d = document.getElementById('update-dialog');
    if (!d || !d.open) return;
    if (typeof d.close === 'function') d.close(); else { d.removeAttribute('open'); this.afterClose(); }
  },

  // 닫으면 연 버튼으로 포커스를 돌려줘요. 그 버튼이 사라졌으면(안내바·모바일 한 줄) 보이는 업데이트 버튼이나 본문으로
  // 브라우저가 닫힘 처리를 끝낸 뒤에 옮겨야 포커스가 덮어써지지 않아요
  afterClose() {
    const trigger = this._trigger;
    this._trigger = null;
    setTimeout(() => {
      const visible = el => el && el.offsetParent !== null;
      const target = [trigger, 'update-chip'].map(id => id && document.getElementById(id)).find(visible);
      if (target) target.focus();
      else {
        const main = document.getElementById('main');
        if (main) { main.setAttribute('tabindex', '-1'); main.focus({ preventScroll: true }); }
      }
    }, 0);
  },

  // 최신 업데이트를 읽음으로 표시하고, 다시 그리지 않고 헤더 표시·한 줄 안내만 바꿔요(스크롤·입력 상태 유지)
  markSeen() {
    const u = this.latest();
    if (!u) return;
    this._seen = u.id;
    storeSet(STORAGE_UPDATE_SEEN, u.id);
    this.swap('update-chip', this.chip());
    this.swap('update-strip', this.strip());
  },

  closeBanner() {
    const b = this.banner();
    if (!b) return;
    this._bannerClosed = b.id;
    storeSet(STORAGE_UPDATE_BANNER, b.id);
    this.swap('update-strip', this.strip());
    const next = ['update-chip', 'update-line-btn'].map(id => document.getElementById(id)).find(el => el && el.offsetParent !== null);
    if (next) next.focus();
  },

  swap(id, html) {
    const el = document.getElementById(id);
    if (!el) return;
    if (!html) { el.remove(); return; }
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    const next = t.content.firstElementChild;
    // 같은 종류의 요소면 그 자리에서 내용만 바꿔요(포커스·연 버튼이 그대로 남아요)
    if (next.tagName === el.tagName) {
      [...el.attributes].forEach(a => el.removeAttribute(a.name));
      [...next.attributes].forEach(a => el.setAttribute(a.name, a.value));
      el.innerHTML = next.innerHTML;
    }
    else el.replaceWith(next);
  }
};

// ── 헤더 지역 선택 목록(listbox) ──
// 열림 상태는 화면을 다시 그리지 않고 DOM에서만 바꿔요. 지역을 고르면 App.setRegion()이 저장·렌더링을 맡아요.
// 769px 이상은 버튼 아래 4열 상자(바깥 누르기·Tab으로 닫힘), 768px 이하는 화면 아래 시트(배경·제목·닫기, 본문 스크롤 잠금,
// 안에서만 스크롤, 초점이 시트 안에서만 돌아요). 지역 변경 메뉴를 열고 닫아도 보던 화면 위치는 그대로예요.
// 키보드: 버튼에서 Enter·Space·↓·↑로 열기, 목록에서 ←→(한 칸)·↑↓(한 줄)·Home·End로 이동, Enter·Space로 선택, Esc로 닫기
const RegionMenu = {
  sheetQuery: '(max-width: 768px)',
  els() {
    return {
      box: document.getElementById('region-dd'), btn: document.getElementById('region-dd-btn'),
      panel: document.getElementById('region-dd-panel'), list: document.getElementById('region-dd-list'), more: document.getElementById('region-dd-more'),
      backdrop: document.getElementById('region-dd-backdrop'), closeBtn: document.getElementById('region-dd-close')
    };
  },
  isOpen() {
    const { panel } = this.els();
    return !!panel && !panel.hidden;
  },
  isSheet() {
    return window.matchMedia(this.sheetQuery).matches;
  },
  open(toEnd) {
    const { btn, panel, list, backdrop } = this.els();
    if (!list) return;
    const sheet = this.isSheet();
    this._sheet = sheet;
    panel.hidden = false;
    if (sheet) {
      // 시트: 높이는 CSS(100dvh·안전 영역)가 정해요. 본문은 잠그고 시트 안만 스크롤해요(스크롤 위치는 그대로)
      panel.style.maxHeight = '';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      backdrop.hidden = false;
      document.body.classList.add('region-sheet-open');
    } else {
      // 글자를 크게 키워 헤더가 높아져도 목록 상자가 화면 아래로 넘치지 않게, 남은 높이 안에서 스크롤해요
      panel.style.maxHeight = Math.max(160, window.innerHeight - panel.getBoundingClientRect().top - 12) + 'px';
      // 헤더가 두 줄로 접혀 지역 버튼이 왼쪽에 오면, 상자가 화면 왼쪽 밖으로 나가지 않게 오른쪽으로 밀어요
      panel.style.right = '';
      const left = panel.getBoundingClientRect().left;
      if (left < 16) panel.style.right = (left - 16) + 'px';
    }
    btn.setAttribute('aria-expanded', 'true');
    const start = App.state.regionId || REGION_LIST[toEnd ? REGION_LIST.length - 1 : 0];
    this.focusOpt(start);
    list.focus({ preventScroll: true });
  },
  close(returnFocus) {
    const { btn, panel, backdrop } = this.els();
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    panel.removeAttribute('role');
    panel.removeAttribute('aria-modal');
    if (backdrop) backdrop.hidden = true;
    document.body.classList.remove('region-sheet-open');
    this._sheet = false;
    btn.setAttribute('aria-expanded', 'false');
    if (returnFocus) btn.focus({ preventScroll: true });
  },
  toggle() {
    this.isOpen() ? this.close(true) : this.open();
  },
  // 키보드·마우스로 가리킨 항목(aria-activedescendant). 시트 안에서 보이지 않으면 시트 안에서만 스크롤해요
  focusOpt(id) {
    const { list } = this.els();
    if (!list) return;
    list.querySelectorAll('.region-dd-opt').forEach(li => li.classList.toggle('focused', li.dataset.id === id));
    list.setAttribute('aria-activedescendant', 'region-opt-' + id);
    // 목록 칸(시트는 목록, 상자는 상자 자체)만 스크롤해요. scrollIntoView는 뒤의 화면까지 움직일 수 있어 쓰지 않아요
    const li = document.getElementById('region-opt-' + id);
    const { panel } = this.els();
    const box = li && this.isOpen() && [list, panel].find(el => el.scrollHeight > el.clientHeight + 1);
    if (box) {
      const r = li.getBoundingClientRect(), b = box.getBoundingClientRect();
      if (r.top < b.top) box.scrollTop -= b.top - r.top;
      else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
    }
  },
  // 마우스를 실제로 움직였을 때만 가리킨 항목을 바꿔요(Safari는 마우스가 멈춰 있어도 화면이 바뀌면 mousemove를 보내,
  // 방향키로 옮긴 항목이 마우스 아래 항목으로 되돌아가요)
  hover(e, id) {
    if (this._mx === e.clientX && this._my === e.clientY) return;
    this._mx = e.clientX; this._my = e.clientY;
    this.focusOpt(id);
  },
  current() {
    const { list } = this.els();
    const li = list && list.querySelector('.region-dd-opt.focused');
    return li ? li.dataset.id : null;
  },
  // 목록의 열 수(화면 너비에 따라 2~4열)
  cols() {
    const { list } = this.els();
    if (!list) return 1;
    return getComputedStyle(list).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
  },
  pick(id) {
    this.close(false);
    App.setRegion(id);
    // 다시 그려진 헤더의 버튼으로 초점을 돌려요(키보드 사용자가 위치를 잃지 않도록)
    const { btn } = this.els();
    if (btn) btn.focus({ preventScroll: true });
  },
  buttonKey(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      this.open(e.key === 'ArrowUp');
    }
  },
  listKey(e) {
    const n = REGION_LIST.length;
    const i = Math.max(0, REGION_LIST.indexOf(this.current()));
    const cols = this.cols();
    const move = to => { e.preventDefault(); this.focusOpt(REGION_LIST[Math.min(n - 1, Math.max(0, to))]); };
    const { more, closeBtn } = this.els();
    if (e.key === 'ArrowRight') move(i + 1);
    else if (e.key === 'ArrowLeft') move(i - 1);
    else if (e.key === 'ArrowDown') move(i + cols < n ? i + cols : i);
    else if (e.key === 'ArrowUp') move(i - cols >= 0 ? i - cols : i);
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(n - 1);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (this.current()) this.pick(this.current()); }
    else if (e.key === 'Escape') { e.preventDefault(); this.close(true); }
    else if (e.key === 'Tab' && this._sheet) {
      // 시트: 닫기 → 목록 → ‘지역 선택 화면 열기’ 사이에서만 초점이 돌아요
      e.preventDefault();
      (e.shiftKey ? closeBtn : (more || closeBtn)).focus();
    }
    // 상자: Tab은 목록 아래 ‘지역 선택 화면 열기’로 가요(그 버튼이 없으면 닫아요). Shift+Tab은 닫고 지역 버튼으로 돌아가요
    else if (e.key === 'Tab' && (e.shiftKey || !more)) this.close(false);
  },
  // 목록 아래 ‘지역 선택 화면 열기’: Esc로 닫고, 상자에서는 Tab으로 나가면 닫아요(시트에서는 닫기 버튼으로 돌아가요)
  moreKey(e) {
    const { list, closeBtn } = this.els();
    if (e.key === 'Escape') { e.preventDefault(); this.close(true); }
    else if (e.key === 'Tab' && e.shiftKey) { e.preventDefault(); list.focus({ preventScroll: true }); }
    else if (e.key === 'Tab' && this._sheet) { e.preventDefault(); closeBtn.focus(); }
    else if (e.key === 'Tab') this.close(false);
  },
  // 시트의 닫기 버튼: Esc로 닫고, Tab은 목록으로, Shift+Tab은 마지막 버튼으로(시트 밖으로 나가지 않아요)
  closeKey(e) {
    const { list, more } = this.els();
    if (e.key === 'Escape') { e.preventDefault(); this.close(true); }
    else if (e.key === 'Tab') { e.preventDefault(); (e.shiftKey ? (more || list) : list).focus({ preventScroll: true }); }
  },
  // 처음 방문 때의 지역 선택 화면을 다시 열어요. 저장된 지역·체크는 다른 지역을 고를 때만 바뀌어요
  openChooser() {
    this.close(false);
    App.openRegionChooser('region-dd-btn');
  }
};

// ‘지역 다시 선택’으로 연 지역 선택 화면은 Esc로도 닫아요(처음 방문 화면은 돌아갈 곳이 없어 그대로예요)
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && App.state.onboarding && App.R) App.closeRegionChooser();
});

// 화면 너비가 바뀌어 상자 ↔ 시트가 달라지면 닫아요(회전 등). 다시 열면 맞는 모양으로 열려요
window.addEventListener('resize', () => {
  if (RegionMenu.isOpen() && RegionMenu._sheet !== RegionMenu.isSheet()) RegionMenu.close(false);
});

// 창 크기·브라우저 확대가 바뀌면 헤더가 접히는지 다시 재요(한 화면에 한 번만)
let headerFitFrame = 0;
window.addEventListener('resize', () => {
  if (headerFitFrame) return;
  headerFitFrame = requestAnimationFrame(() => { headerFitFrame = 0; App.fitHeader(); });
});

// 목록 바깥을 누르면 닫아요
document.addEventListener('pointerdown', e => {
  const { box } = RegionMenu.els();
  if (RegionMenu.isOpen() && box && !box.contains(e.target)) RegionMenu.close(false);
});

// 한글 조합 이벤트는 oncompositionstart 같은 HTML 속성이 없어(속성으로 적으면 실행되지 않아요) 문서에서 받아요
document.addEventListener('compositionstart', e => {
  if (e.target.id === 'guide-search') App.guideCompositionStart();
});
document.addEventListener('compositionend', e => {
  if (e.target.id === 'guide-search') App.guideCompositionEnd(e);
  if (e.target.id === 'care-search') App.filterCare(e.target.value);
  if (e.target.id === 'sup-search') App.filterSupport(e.target.value);
});

// 브라우저 뒤로가기·앞으로가기 → 기록에 담아 둔 메뉴로 복원(이때는 새 기록을 쌓지 않아요)
// 업데이트 내역 창은 기록을 쌓지 않으므로, 뒤로가기를 누르면 창을 닫고 이전 화면으로 돌아가요
// 공지 창도 기록을 쌓지 않아요. 뒤로가기는 공지 창을 닫고(자동 팝업이면 닫기와 같아요) 이전 화면으로 돌아가요
window.addEventListener('popstate', e => { UpdateUI.close(); if (window.TCNotice) TCNotice.close('nav'); App.restoreHistory(e.state); });

document.addEventListener('DOMContentLoaded', () => App.init());
