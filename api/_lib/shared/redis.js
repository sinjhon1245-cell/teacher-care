// 공용(공개 사이트 api/ · 운영자 admin/api/) — 이 파일은 tools/sync-admin-shared.js가 admin/api/_lib/shared/로 똑같이 복사해요.
// Upstash Redis REST 클라이언트(외부 패키지 없음). 서버 함수에서만 쓰고, 토큰은 Vercel 환경 변수에만 있어요.
// 로컬 개발용 메모리 저장소(TC_DEV_STORE)는 Vercel 밖에서만 켜져요. Vercel에서는 저장소 환경 변수가 없으면 null(=미연결)이에요.
'use strict';

const TIMEOUT_MS = 3000;

class StoreError extends Error {
  constructor(message, code) { super(message); this.name = 'StoreError'; this.code = code || 'store_error'; }
}

function restClient(baseUrl, token) {
  const base = String(baseUrl).replace(/\/+$/, '');
  async function post(path, body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    let res;
    try {
      res = await fetch(base + path, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
        cache: 'no-store'
      });
    } catch (e) {
      throw new StoreError(e.name === 'AbortError' ? '저장소 응답 시간이 초과됐어요' : '저장소에 연결하지 못했어요', 'store_unreachable');
    } finally { clearTimeout(timer); }
    let data = null;
    try { data = await res.json(); } catch (e) { /* 아래에서 처리 */ }
    if (!res.ok || data === null) throw new StoreError('저장소 오류(' + res.status + ')', res.status === 401 ? 'store_unauthorized' : 'store_error');
    return data;
  }
  return {
    kind: 'upstash',
    async cmd(...args) {
      const d = await post('', args.map(String));
      if (d.error) throw new StoreError(String(d.error));
      return d.result;
    },
    async pipeline(cmds) {
      if (!cmds.length) return [];
      const d = await post('/pipeline', cmds.map(c => c.map(String)));
      if (!Array.isArray(d)) throw new StoreError('저장소 응답 형식이 달라요');
      return d.map(x => { if (x && x.error) throw new StoreError(String(x.error)); return x ? x.result : null; });
    }
  };
}

// ── 로컬 개발·검증용 메모리 저장소(Upstash REST와 같은 결과 모양) ──
// TC_DEV_STORE=memory(기본) | down(모든 명령 실패: 장애 시험). Vercel 환경(process.env.VERCEL)에서는 절대 쓰지 않아요
// 공개 사이트 api/와 운영자 admin/api/의 복사본이 한 프로세스(tools/dev-server.js·tools/check-admin.js)에서 같은 저장소를 보도록 전역 하나만 둬요
const DEV_KEY = Symbol.for('teacher-care.dev-store');
function devStore() {
  if (globalThis[DEV_KEY]) return globalThis[DEV_KEY];
  const data = new Map();     // key -> { type, value }
  const expires = new Map();  // key -> ms
  const down = () => process.env.TC_DEV_STORE === 'down';
  const alive = k => {
    const t = expires.get(k);
    if (t !== undefined && t <= Date.now()) { data.delete(k); expires.delete(k); }
    return data.get(k);
  };
  const hash = (k, create) => {
    let e = alive(k);
    if (!e && create) { e = { type: 'hash', value: new Map() }; data.set(k, e); }
    if (e && e.type !== 'hash') throw new StoreError('WRONGTYPE');
    return e ? e.value : null;
  };
  const list = (k, create) => {
    let e = alive(k);
    if (!e && create) { e = { type: 'list', value: [] }; data.set(k, e); }
    if (e && e.type !== 'list') throw new StoreError('WRONGTYPE');
    return e ? e.value : null;
  };
  const range = (arr, a, b) => {
    const n = arr.length;
    let s = Number(a), t = Number(b);
    if (s < 0) s = Math.max(0, n + s);
    if (t < 0) t = n + t;
    return [s, Math.min(t, n - 1)];
  };
  const run = (args) => {
    const [name, ...a] = args.map(String);
    const op = name.toUpperCase();
    switch (op) {
      case 'PING': return 'PONG';
      case 'GET': { const e = alive(a[0]); return e ? e.value : null; }
      case 'SET': {
        const opts = a.slice(2).map(x => x.toUpperCase());
        if (opts.includes('NX') && alive(a[0])) return null;
        data.set(a[0], { type: 'string', value: a[1] });
        const ex = opts.indexOf('EX');
        if (ex !== -1) expires.set(a[0], Date.now() + Number(a.slice(2)[ex + 1]) * 1000); else expires.delete(a[0]);
        return 'OK';
      }
      case 'DEL': { let n = 0; a.forEach(k => { if (alive(k)) { data.delete(k); expires.delete(k); n++; } }); return n; }
      case 'INCR': {
        const e = alive(a[0]);
        const v = (e ? Number(e.value) : 0) + 1;
        data.set(a[0], { type: 'string', value: String(v) });
        return v;
      }
      case 'EXPIRE': { if (!alive(a[0])) return 0; expires.set(a[0], Date.now() + Number(a[1]) * 1000); return 1; }
      case 'TTL': { if (!alive(a[0])) return -2; const t = expires.get(a[0]); return t === undefined ? -1 : Math.ceil((t - Date.now()) / 1000); }
      case 'PERSIST': { if (!alive(a[0]) || !expires.has(a[0])) return 0; expires.delete(a[0]); return 1; }
      case 'EXISTS': return a.filter(k => alive(k)).length;
      case 'STRLEN': { const e = alive(a[0]); return e && e.type === 'string' ? Buffer.byteLength(e.value) : 0; }
      case 'RENAME': {
        const e = alive(a[0]);
        if (!e) throw new StoreError('ERR no such key');
        data.set(a[1], e); data.delete(a[0]);
        const t = expires.get(a[0]); expires.delete(a[0]); if (t !== undefined) expires.set(a[1], t); else expires.delete(a[1]);
        return 'OK';
      }
      case 'HLEN': { const h = hash(a[0]); return h ? h.size : 0; }
      case 'HSETNX': { const h = hash(a[0], true); if (h.has(a[1])) return 0; h.set(a[1], a[2]); return 1; }
      case 'RPUSH': { const l = list(a[0], true); a.slice(1).forEach(v => l.push(v)); return l.length; }
      case 'LLEN': { const l = list(a[0]); return l ? l.length : 0; }
      case 'HGET': { const h = hash(a[0]); return h && h.has(a[1]) ? h.get(a[1]) : null; }
      case 'HSET': { const h = hash(a[0], true); let n = 0; for (let i = 1; i < a.length; i += 2) { if (!h.has(a[i])) n++; h.set(a[i], a[i + 1]); } return n; }
      case 'HDEL': { const h = hash(a[0]); if (!h) return 0; let n = 0; a.slice(1).forEach(f => { if (h.delete(f)) n++; }); return n; }
      case 'HGETALL': { const h = hash(a[0]); return h ? [...h.entries()].flat() : []; }
      case 'HINCRBY': { const h = hash(a[0], true); const v = Number(h.get(a[1]) || 0) + Number(a[2]); h.set(a[1], String(v)); return v; }
      case 'LPUSH': { const l = list(a[0], true); a.slice(1).forEach(v => l.unshift(v)); return l.length; }
      case 'LTRIM': { const l = list(a[0]); if (!l) return 'OK'; const [s, t] = range(l, a[1], a[2]); const kept = l.slice(s, t + 1); l.length = 0; l.push(...kept); return 'OK'; }
      case 'LRANGE': { const l = list(a[0]); if (!l) return []; const [s, t] = range(l, a[1], a[2]); return l.slice(s, t + 1); }
      default: throw new StoreError('개발 저장소가 모르는 명령: ' + op);
    }
  };
  globalThis[DEV_KEY] = {
    kind: 'dev-memory',
    async cmd(...args) { if (down()) throw new StoreError('개발 저장소 장애 시험', 'store_unreachable'); return run(args); },
    async pipeline(cmds) { if (down()) throw new StoreError('개발 저장소 장애 시험', 'store_unreachable'); return cmds.map(run); },
    _reset() { data.clear(); expires.clear(); }
  };
  return globalThis[DEV_KEY];
}

// readOnly: 공개 공지 읽기처럼 쓰지 않는 곳은 읽기 전용 토큰을 써요(최소 권한)
function kvFromEnv(opts = {}) {
  const env = process.env;
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = opts.readOnly
    ? (env.KV_REST_API_READ_ONLY_TOKEN || env.UPSTASH_REDIS_REST_READ_ONLY_TOKEN || env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)
    : (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN);
  if (url && token) return restClient(url, token);
  if (!env.VERCEL && env.TC_DEV_STORE) return devStore();
  return null;
}

// HGETALL 결과(평평한 배열 또는 객체)를 객체로
function hashToObject(raw) {
  if (!raw) return {};
  if (!Array.isArray(raw)) return { ...raw };
  const o = {};
  for (let i = 0; i + 1 < raw.length; i += 2) o[raw[i]] = raw[i + 1];
  return o;
}

module.exports = { kvFromEnv, hashToObject, StoreError };
