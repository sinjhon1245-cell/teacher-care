// 운영자 공지 미리보기(iframe 안). 운영자 화면이 보낸 공지 내용을 공개 사이트와 같은 notice.js로 그려요.
// 이 틀은 sandbox(스크립트만 허용, 별도 출처)로 열려 운영자 화면의 쿠키·저장소에 닿지 못해요. 저장·전송은 하지 않아요.
(function () {
  'use strict';
  const empty = document.getElementById('pv-empty');
  const backdrop = document.querySelector('.pv-backdrop');

  function show(msg) {
    if (!msg || typeof msg !== 'object' || msg.type !== 'tc-preview') return;
    const n = msg.notice && typeof msg.notice === 'object' ? msg.notice : {};
    const item = {
      id: 'n-preview',
      type: n.type === 'general' ? 'general' : 'popup',
      style: n.style === 'letter' ? 'letter' : 'plain',
      title: typeof n.title === 'string' ? n.title : '',
      body: typeof n.body === 'string' ? n.body : '',
      author: typeof n.author === 'string' ? n.author : '',
      image: typeof n.image === 'string' ? n.image : '',
      link: n.link && typeof n.link === 'object' ? { label: String(n.link.label || ''), url: String(n.link.url || '') } : null,
      date: typeof n.date === 'string' ? n.date : new Date().toISOString(),
      popup: true
    };
    const ok = !!(item.title.trim() && item.body.trim()) && window.TCNotice && window.TCNotice.preview(item, msg.mode);
    empty.hidden = !!ok;
    backdrop.hidden = !ok;
    if (!ok && window.TCNotice) window.TCNotice.preview({}, msg.mode);
  }

  window.addEventListener('message', e => {
    if (e.source !== window.parent || e.origin !== location.origin) return; // 이 틀을 연 운영자 화면이 보낸 것만
    show(e.data);
  });
  // 공개 화면과 달리 미리보기 안의 링크는 열지 않아요
  document.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); });
  window.parent.postMessage({ type: 'tc-preview-ready' }, location.origin);
})();
