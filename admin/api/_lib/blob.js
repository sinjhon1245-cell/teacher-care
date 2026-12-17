// 비공개 Vercel Blob 저장소 연결(자동 백업 전용) — 운영자 프로젝트에서만 써요
// 공식 SDK(@vercel/blob 2.9)와 같은 REST 요청을 직접 보내요(이 저장소는 npm 패키지를 쓰지 않아요).
//   올리기  PUT  https://vercel.com/api/blob/?pathname=…   x-vercel-blob-access: private · x-allow-overwrite: 0(덮어쓰기 금지)
//   목록    GET  https://vercel.com/api/blob?prefix=…&cursor=…
//   지우기  POST https://vercel.com/api/blob/delete {urls}
//   읽기    GET  https://{storeId}.private.blob.vercel-storage.com/{pathname} (Authorization: Bearer 토큰)
// 인증은 두 가지 중 하나예요(SDK와 같은 순서).
//   ① BLOB_READ_WRITE_TOKEN(고정 토큰, 저장소 ID가 토큰 안에 있어요)
//   ② OIDC(요즘 연결 기본값): BLOB_STORE_ID + 요청마다 Vercel이 주는 짧은 토큰(x-vercel-oidc-token 헤더, 자동 갱신)
// 토큰은 Vercel 환경 변수·요청 헤더에만 있어요. 로그·응답·오류 문구에 넣지 않아요.
// 로컬 검증: TC_DEV_BLOB=memory(기본 메모리) | down(모든 요청 실패) — Vercel 환경(process.env.VERCEL)에서는 쓰지 않아요.
'use strict';

const API = 'https://vercel.com/api/blob';
const API_VERSION = '13';
const TIMEOUT_MS = 20000;

class BlobFail extends Error {
  constructor(message, code) { super(message); this.code = code || 'blob_error'; }
}

function restBlob(token, storeIdIn) {
  const storeId = storeIdIn || String(token).split('_')[3] || '';
  if (!storeId || !token) return null;
  const headers = extra => ({ authorization: `Bearer ${token}`, 'x-api-version': API_VERSION, 'x-vercel-blob-store-id': storeId, ...(extra || {}) });
  async function call(url, init) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    let res;
    try { res = await fetch(url, { ...init, signal: ctrl.signal, cache: 'no-store' }); } catch (e) {
      throw new BlobFail(e.name === 'AbortError' ? '백업 저장소 응답 시간이 초과됐어요' : '백업 저장소에 연결하지 못했어요', 'blob_unreachable');
    } finally { clearTimeout(timer); }
    return res;
  }
  async function errorOf(res) {
    let code = 'blob_error';
    try { const j = await res.json(); code = (j && j.error && j.error.code) || code; } catch (e) { /* 그대로 */ }
    return new BlobFail(`백업 저장소 오류(${res.status} ${code})`, code);
  }
  return {
    kind: 'vercel-blob',
    storeId,
    // 같은 이름이 이미 있으면 실패해요(덮어쓰지 않아요) → { exists: true }
    async put(pathname, body, contentType) {
      const res = await call(`${API}/?${new URLSearchParams({ pathname })}`, {
        method: 'PUT', body,
        headers: headers({ 'x-vercel-blob-access': 'private', 'x-add-random-suffix': '0', 'x-allow-overwrite': '0', 'x-content-type': contentType || 'application/octet-stream', 'x-content-length': String(body.length) })
      });
      if (res.ok) { const j = await res.json(); return { pathname: j.pathname, url: j.url, size: body.length }; }
      const err = await errorOf(res);
      if (await this.head(pathname)) return { exists: true, pathname };
      throw err;
    },
    async head(pathname) {
      const res = await call(`${API}?${new URLSearchParams({ url: `https://${storeId}.private.blob.vercel-storage.com/${pathname}` })}`, { method: 'GET', headers: headers() });
      if (res.status === 404) return null;
      if (!res.ok) return null;
      const j = await res.json();
      return { pathname: j.pathname, size: j.size, uploadedAt: j.uploadedAt, url: j.url };
    },
    async list(prefix) {
      const out = [];
      let cursor = null; let pages = 0;
      do {
        const q = new URLSearchParams({ prefix, limit: '1000' });
        if (cursor) q.set('cursor', cursor);
        const res = await call(`${API}?${q}`, { method: 'GET', headers: headers() });
        if (!res.ok) throw await errorOf(res);
        const j = await res.json();
        for (const b of j.blobs || []) out.push({ pathname: b.pathname, size: Number(b.size) || 0, uploadedAt: b.uploadedAt, url: b.url });
        cursor = j.hasMore ? j.cursor : null;
        pages++;
      } while (cursor && pages < 50);
      return { blobs: out, ops: pages };
    },
    async get(pathname) {
      const res = await call(`https://${storeId}.private.blob.vercel-storage.com/${pathname}?cache=0`, { method: 'GET', headers: { authorization: `Bearer ${token}` } });
      if (res.status === 404) return null;
      if (!res.ok) throw await errorOf(res);
      return Buffer.from(await res.arrayBuffer());
    },
    async del(urls) {
      if (!urls.length) return;
      const res = await call(`${API}/delete`, { method: 'POST', headers: headers({ 'content-type': 'application/json' }), body: JSON.stringify({ urls }) });
      if (!res.ok) throw await errorOf(res);
    }
  };
}

// ── 로컬 검증용 메모리 Blob(올리기·목록·읽기·지우기 결과 모양만 같아요) ──
function devBlob() {
  const g = globalThis;
  if (!g.__tcDevBlob) g.__tcDevBlob = new Map();
  const m = g.__tcDevBlob;
  const down = () => process.env.TC_DEV_BLOB === 'down';
  const fail = () => { throw new BlobFail('백업 저장소에 연결하지 못했어요(시험)', 'blob_unreachable'); };
  const url = p => `https://dev.private.blob.local/${p}`;
  return {
    kind: 'dev-blob',
    storeId: 'dev',
    async put(pathname, body) {
      if (down()) fail();
      if (m.has(pathname)) return { exists: true, pathname };
      m.set(pathname, { body: Buffer.from(body), uploadedAt: new Date().toISOString() });
      return { pathname, url: url(pathname), size: body.length };
    },
    async head(pathname) { if (down()) fail(); const v = m.get(pathname); return v ? { pathname, size: v.body.length, uploadedAt: v.uploadedAt, url: url(pathname) } : null; },
    async list(prefix) {
      if (down()) fail();
      return { blobs: [...m.entries()].filter(([p]) => p.startsWith(prefix)).map(([p, v]) => ({ pathname: p, size: v.body.length, uploadedAt: v.uploadedAt, url: url(p) })), ops: 1 };
    },
    async get(pathname) { if (down()) fail(); const v = m.get(pathname); return v ? Buffer.from(v.body) : null; },
    async del(urls) { if (down()) fail(); for (const u of urls) m.delete(String(u).replace('https://dev.private.blob.local/', '')); },
    // 시험 전용: 저장된 파일을 직접 바꿔 손상을 흉내 내요(Vercel에서는 없어요)
    _tamper(pathname, body) { const v = m.get(pathname); if (v) v.body = Buffer.from(body); }
  };
}

// Vercel 함수 안에서 이번 요청의 OIDC 토큰(@vercel/oidc의 getContext와 같은 방법)
function oidcToken() {
  let t;
  try { const ctx = globalThis[Symbol.for('@vercel/request-context')]; t = ctx && ctx.get && ctx.get(); t = t && t.headers && t.headers['x-vercel-oidc-token']; } catch (e) { t = null; }
  t = String(t || process.env.VERCEL_OIDC_TOKEN || '').trim();
  return t || null;
}
const normStoreId = id => String(id || '').trim().replace(/^store_/, '');

function blobFromEnv() {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (token) return restBlob(token);
  const storeId = normStoreId(process.env.BLOB_STORE_ID);
  if (storeId) { const t = oidcToken(); if (t) return restBlob(t, storeId); }
  if (!process.env.VERCEL && process.env.TC_DEV_BLOB) return devBlob();
  return null;
}

module.exports = { blobFromEnv, restBlob, devBlob, BlobFail, oidcToken };
