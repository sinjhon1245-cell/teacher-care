// 자동 백업(운영자 프로젝트 전용) — Redis 운영 데이터 전체를 비공개 Vercel Blob에 압축해 보관해요
// 원칙
//   - 원본(날짜별 집계·공지·공지 이력)은 읽기 전용 토큰으로만 읽어요. 자동 작업이 쓰는 곳은 아래 META 키뿐이에요(limitedWriter가 막아요).
//   - 백업 파일은 같은 이름으로 다시 쓰지 않아요(Blob x-allow-overwrite: 0). 두 번 실행돼도 ‘이미 있음’으로 끝나요.
//   - 순환 삭제는 중복 사본(daily·weekly·monthly·manual)만, 이번 백업이 검증까지 성공했을 때만 해요.
//     월별 원본 묶음(archive/)은 지우지 않고, 그달 값이 뒤늦게 바뀌면 새 버전(v2, v3 …)을 더해요(예전 버전도 그대로).
//   - 복원 점검은 바꾸지 않는 시험(dryRun)이에요. 자동 작업은 복원을 실행하지 않아요.
// 파일 형식: 운영자 화면 ‘전체 백업 내려받기’와 같은 teacher-care-backup 형식(1)을 gzip으로 압축(.json.gz)
//   월별 원본 묶음: teacher-care-archive 형식(1) — 그달 날짜별 집계 + 요약 + SHA-256
'use strict';

const zlib = require('zlib');
const crypto = require('crypto');
const { key, kstDate, namespace } = require('./shared/env');
const ST = require('./stats-store');
const NS = require('./notices-store');
const SS = require('./shared/stats-schema');

const FORMAT = 'teacher-care-backup';
const FORMAT_VERSION = 1;
const ARCHIVE_FORMAT = 'teacher-care-archive';
const ARCHIVE_VERSION = 1;
const KEEP = { daily: 14, weekly: 8, monthly: 24, manual: 10 };
const STALE_HOURS = 36;             // 마지막 성공이 이보다 오래되면 경고
const RESTORE_CHECK_DAYS = 7;       // 복원 점검 주기
const WATCH_STALE_DAYS = 7;         // GitHub 점검(/api/health)이 이보다 오래 없으면 경고(운영만 — 감시는 운영 공개 주소만 확인해요)
const LOCK_SEC = 900;
const BLOB_LIMIT_BYTES = 1024 * 1024 * 1024;   // Vercel Blob Hobby 포함량 1GB(2026-12 확인)
const BLOB_ADV_OPS_LIMIT = 2000;                // 고급 작업(올리기·목록) 월 포함량
const BLOB_SIMPLE_OPS_LIMIT = 10000;            // 간단 작업(읽기) 월 포함량
const SCHEDULE = { cron: '0 19 * * *', kst: '매일 04:00~04:59(한국 시간)' };   // admin/vercel.json crons와 같아야 해요
const ABOUT = '선생님 곁에 운영 데이터 전체 백업. 날짜별 이용 통계 집계(개인 식별 정보 없음)와 공지·공지 이력. 공개 저장소·공개 주소에 올리지 마세요.';

const prefix = () => `tc-backup/${namespace()}/`;
const META = () => ({
  last: key('meta', 'autoBackup'),          // 마지막 시도 결과
  ok: key('meta', 'autoBackupOk'),          // 마지막 성공 결과
  log: key('meta', 'backupLog'),            // 성공·실패 이력(영구, 한 건 약 300B)
  restore: key('meta', 'restoreCheck'),     // 마지막 복원 점검
  archives: key('meta', 'archives'),        // 월 → 최신 원본 묶음 버전·확인값
  lock: key('meta', 'backupLock'),          // 동시에 두 번 돌지 않게(기술용 잠금이라 15분 뒤 저절로 풀려요)
  ops: key('meta', 'blobOps'),              // 이번 달 Blob 작업 수(추정)
  watch: key('meta', 'lastWatch')           // GitHub 점검이 마지막으로 확인한 시각(/api/health)
});

// ── 공용 계산(운영자 화면 admin.js의 canonical·summarizeDays와 같아야 해요) ──
function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
const sha256 = text => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
function bodyOf(doc) { const o = { ...doc }; delete o.integrity; return o; }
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
// 백업 문서 확인: 확인값·요약이 맞는지 → 문제 목록(비었으면 정상)
function checkDoc(doc, format) {
  const problems = [];
  if (!doc || doc.format !== format) { problems.push('백업 형식이 아니에요'); return problems; }
  const sha = doc.integrity && doc.integrity.sha256;
  if (!sha || sha !== sha256(canonical(bodyOf(doc)))) problems.push('확인값(SHA-256)이 맞지 않아요');
  const days = format === FORMAT ? doc.stats && doc.stats.days : doc.days;
  const s = summarizeDays(days);
  if (doc.summary && (doc.summary.days !== s.days || doc.summary.fields !== s.fields || doc.summary.visits !== s.visits || doc.summary.pageviews !== s.pageviews)) problems.push('요약과 실제 기록 수가 달라요');
  return problems;
}
const gzip = text => zlib.gzipSync(Buffer.from(text, 'utf8'), { level: 9 });
const gunzipJson = buf => JSON.parse(zlib.gunzipSync(buf).toString('utf8'));

// ── 한국 시간 ──
function kstParts(ms) {
  const d = new Date(ms + 9 * 3600 * 1000);
  const iso = d.toISOString();
  return { date: iso.slice(0, 10), stamp: `${iso.slice(0, 10)}_${iso.slice(11, 13)}${iso.slice(14, 16)}`, ym: iso.slice(0, 7) };
}
// ISO 주(월요일 시작) 예: 2026-W51
function isoWeek(date) {
  const d = new Date(date + 'T00:00:00Z');
  const wd = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - wd + 3);
  const y = d.getUTCFullYear();
  const first = new Date(Date.UTC(y, 0, 4));
  const w = 1 + Math.round(((d - first) / 86400000 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
// 다음 예정 실행(Vercel Cron 19:00 UTC = 04:00 KST, Hobby는 그 시각부터 59분 안 아무 때나)
function nextRun(ms) {
  const d = new Date(ms);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 19, 0, 0));
  if (t.getTime() <= ms) t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString();
}

// 자동 작업이 쓸 수 있는 키만 허용하는 쓰기 연결(원본·공지·요약 키에는 쓰지 못해요)
function limitedWriter(kv) {
  const allowed = new Set(Object.values(META()));
  const verbs = ['SET', 'LPUSH', 'HSET', 'HINCRBY', 'DEL'];
  const ok = c => verbs.includes(String(c[0]).toUpperCase()) && allowed.has(String(c[1])) && !(String(c[0]).toUpperCase() === 'DEL' && c[1] !== META().lock);
  return {
    async cmd(...c) { if (!ok(c)) throw new Error('write_not_allowed'); return kv.cmd(...c); },
    async pipeline(cmds) { if (!cmds.every(ok)) throw new Error('write_not_allowed'); return kv.pipeline(cmds); }
  };
}

// ── 전체 백업 문서(운영자 화면 ‘전체 백업 내려받기’와 같은 형식) ──
async function buildDoc(kv, now) {
  const today = kstDate(now);
  const since = (await kv.cmd('GET', key('st', 'since'))) || null;
  const [items, log, pub] = await Promise.all([NS.listAll(kv), NS.readLogAll(kv), kv.cmd('GET', key('notices', 'public'))]);
  let publicSnapshot = null;
  try { publicSnapshot = pub ? JSON.parse(pub) : null; } catch (e) { publicSnapshot = null; }
  const days = {};
  if (since) {
    for (let f = since; f <= today; f = ST.shift(f, 400)) {
      const t = ST.shift(f, 399) < today ? ST.shift(f, 399) : today;
      Object.assign(days, (await ST.exportDays(kv, { from: f, to: t })).days);
    }
  }
  const sum = summarizeDays(days);
  const doc = {
    format: FORMAT, formatVersion: FORMAT_VERSION, statsSchema: SS.STATS_SCHEMA, rollupVersion: ST.ROLLUP_V,
    namespace: namespace(), tz: 'Asia/Seoul', since, through: today, createdAt: new Date(now).toISOString(),
    about: ABOUT,
    summary: { days: sum.days, fields: sum.fields, visitorsDailySum: sum.visitorsDailySum, visits: sum.visits, pageviews: sum.pageviews, itemViews: sum.itemViews, notices: items.length, log: log.length },
    stats: { days },
    notices: { items, log, public: publicSnapshot }
  };
  doc.integrity = { algorithm: 'SHA-256', of: 'integrity 칸을 뺀 나머지를 키 순서대로 정렬한 JSON', sha256: sha256(canonical(bodyOf(doc))) };
  return doc;
}

// 월별 원본 묶음(그달 날짜별 집계 전체)
function archiveDoc(ym, days, version, now) {
  const sum = summarizeDays(days);
  const doc = {
    format: ARCHIVE_FORMAT, formatVersion: ARCHIVE_VERSION, namespace: namespace(), tz: 'Asia/Seoul', month: ym, version, createdAt: new Date(now).toISOString(),
    about: '선생님 곁에 월별 원본 집계 묶음(날짜별 이용 통계 집계, 개인 식별 정보 없음). 영구 보관용 · 지우지 않아요.',
    summary: { days: sum.days, fields: sum.fields, visitorsDailySum: sum.visitorsDailySum, visits: sum.visits, pageviews: sum.pageviews, itemViews: sum.itemViews },
    days
  };
  doc.integrity = { algorithm: 'SHA-256', of: 'integrity 칸을 뺀 나머지를 키 순서대로 정렬한 JSON', sha256: sha256(canonical(bodyOf(doc))) };
  return doc;
}
// 그달 내용의 확인값(버전 비교용 — 만든 시각·버전 번호와 상관없이 날짜별 값만)
const monthSha = days => sha256(canonical(days));

function safeError(e) {
  const m = String((e && e.message) || e || '알 수 없는 오류');
  return m.replace(/(Bearer\s+)\S+/gi, '$1***').replace(/vercel_blob_rw_\S+/gi, '***').slice(0, 200);
}

function enabled(blob) {
  if (!blob) return false;
  return namespace() === 'dev' || process.env.AUTO_BACKUP === 'on';
}

// ── 백업 한 번 ──
// trigger: 'cron'(매일 자동) | 'manual'(운영자 화면 ‘지금 백업’)
async function runBackup({ kvRead, writer, blob, trigger, now = Date.now() }) {
  const M = META();
  const P = prefix();
  const K = kstParts(now);
  const rec = { at: new Date(now).toISOString(), trigger, ok: false, namespace: namespace() };
  const ops = { adv: 0, simple: 0 };
  const locked = await writer.cmd('SET', M.lock, rec.at, 'NX', 'EX', String(LOCK_SEC));
  if (locked !== 'OK') return { ...rec, skipped: 'running' };
  try {
    const doc = await buildDoc(kvRead, now);
    const text = JSON.stringify(doc);
    const gz = gzip(text);
    rec.sha256 = doc.integrity.sha256;
    rec.since = doc.since; rec.through = doc.through;
    rec.days = doc.summary.days; rec.fields = doc.summary.fields; rec.notices = doc.summary.notices; rec.log = doc.summary.log;
    rec.bytes = Buffer.byteLength(text); rec.gzBytes = gz.length;

    // 지금 있는 파일을 한 번만 훑어요 — 이미 있는 사본은 다시 올리지 않고(작업 수 절약), 순환 정리에도 같은 목록을 써요
    const all = await blob.list(P);
    ops.adv += all.ops;
    const have = new Set(all.blobs.map(b => b.pathname));
    const blobs = all.blobs.slice();
    async function putNew(path, body) {
      if (have.has(path)) return { exists: true, pathname: path };
      const r = await blob.put(path, body, 'application/gzip');
      ops.adv++;
      if (r.exists) ops.simple++;          // 같은 이름이 생겨 있었으면 확인(head) 한 번 더
      else { blobs.push({ pathname: path, size: r.size || body.length, url: r.url }); have.add(path); }
      return r;
    }

    const main = trigger === 'manual' ? `${P}manual/${K.stamp}.json.gz` : `${P}daily/${K.date}.json.gz`;
    const put = await putNew(main, gz);
    rec.path = main.slice(P.length);
    rec.reused = !!put.exists;   // 같은 날 두 번째 실행: 이미 있는 파일을 그대로 두고 그 파일을 검증해요

    // 올린(또는 이미 있던) 파일을 다시 읽어 확인
    const back = await blob.get(main);
    ops.simple++;
    if (!back) throw new Error('올린 백업 파일을 다시 읽지 못했어요');
    const stored = gunzipJson(back);
    const problems = checkDoc(stored, FORMAT);
    if (problems.length) throw new Error('백업 파일 검증 실패: ' + problems.join(', '));
    rec.verified = true;
    rec.storedSha256 = stored.integrity.sha256;

    // 주간·월간 사본(그 주·그달 것이 아직 없을 때만)
    const extra = [];
    for (const [kind, name] of [['weekly', isoWeek(K.date)], ['monthly', K.ym]]) {
      const r = await putNew(`${P}${kind}/${name}.json.gz`, gz);
      if (!r.exists) extra.push(`${kind}/${name}`);
    }
    rec.copies = extra;

    // 월별 원본 묶음: 끝난 달마다, 처음이거나 값이 달라졌을 때만 새 버전
    const closed = ST.ymOf(ST.shift(K.date, -1));
    const known = await kvRead.cmd('HGETALL', M.archives);
    const idx = {};
    if (Array.isArray(known)) for (let i = 0; i + 1 < known.length; i += 2) { try { idx[known[i]] = JSON.parse(known[i + 1]); } catch (e) { /* 다시 만들어요 */ } }
    else if (known && typeof known === 'object') for (const [k, v] of Object.entries(known)) { try { idx[k] = JSON.parse(v); } catch (e) { /* 다시 */ } }
    const byMonth = {};
    for (const [d, f] of Object.entries(doc.stats.days)) {
      const ym = `${d.slice(0, 4)}-${d.slice(4, 6)}`;
      if (ym < closed) (byMonth[ym] = byMonth[ym] || {})[d] = f;
    }
    rec.archives = [];
    for (const ym of Object.keys(byMonth).sort()) {
      const sha = monthSha(byMonth[ym]);
      const cur = idx[ym];
      if (cur && cur.sha === sha) continue;
      const version = cur ? Number(cur.v) + 1 : 1;
      const ad = archiveDoc(ym, byMonth[ym], version, now);
      const path = `${P}archive/${ym}/v${version}.json.gz`;
      const r = await putNew(path, gzip(JSON.stringify(ad)));
      const chk = await blob.get(path);
      ops.simple++;
      if (!chk || checkDoc(gunzipJson(chk), ARCHIVE_FORMAT).length) throw new Error(`월별 원본 묶음 검증 실패(${ym} v${version})`);
      await writer.cmd('HSET', M.archives, ym, JSON.stringify({ v: version, sha, days: ad.summary.days, fields: ad.summary.fields, at: rec.at, path: path.slice(P.length), prev: cur ? cur.v : null, reused: !!r.exists }));
      rec.archives.push(`${ym} v${version}`);
    }

    // 순환 정리: 검증까지 성공했을 때만, 중복 사본만(archive/는 건드리지 않아요)
    let deleted = 0;
    for (const [kind, keep] of Object.entries(KEEP)) {
      const list = blobs.filter(b => b.pathname.startsWith(`${P}${kind}/`)).sort((a, b) => (a.pathname < b.pathname ? 1 : -1));
      const old = list.slice(keep);
      if (old.length && list.length > keep) {
        await blob.del(old.map(b => b.url));
        deleted += old.length;
        old.forEach(o => { o.deleted = true; });
      }
    }
    const remain = blobs.filter(b => !b.deleted);
    rec.deleted = deleted;
    rec.blob = {
      bytes: remain.reduce((s, b) => s + b.size, 0), count: remain.length,
      byKind: Object.fromEntries(['daily', 'weekly', 'monthly', 'manual', 'archive'].map(k => [k, remain.filter(b => b.pathname.startsWith(`${P}${k}/`)).length]))
    };
    rec.ok = true;
  } catch (e) {
    rec.ok = false;
    rec.error = safeError(e);
  } finally {
    rec.ops = ops;
    const cmds = [['SET', M.last, JSON.stringify(rec)], ['LPUSH', M.log, JSON.stringify({ kind: 'backup', ...rec })],
      ['HINCRBY', M.ops, `${K.ym}|adv`, String(ops.adv)], ['HINCRBY', M.ops, `${K.ym}|simple`, String(ops.simple)], ['DEL', M.lock]];
    if (rec.ok) cmds.unshift(['SET', M.ok, JSON.stringify(rec)]);
    try { await writer.pipeline(cmds); } catch (e) { /* 기록 실패는 다음 점검에서 ‘오래됨’으로 드러나요 */ }
  }
  return rec;
}

// ── 복원 점검(바꾸지 않음): 가장 최근 백업 파일로 dryRun → 채울 값 0 · 빠진 공지 0이어야 정상 ──
async function restoreCheck({ kvRead, writer, blob, now = Date.now() }) {
  const M = META();
  const P = prefix();
  const K = kstParts(now);
  const rec = { at: new Date(now).toISOString(), ok: false };
  const ops = { adv: 0, simple: 0 };
  try {
    const all = await blob.list(P);
    ops.adv += all.ops;
    const cands = all.blobs.filter(b => b.pathname.startsWith(`${P}daily/`) || b.pathname.startsWith(`${P}manual/`))
      .sort((a, b) => (String(a.uploadedAt) < String(b.uploadedAt) ? 1 : -1));
    if (!cands.length) throw new Error('점검할 백업 파일이 없어요');
    const pick = cands[0];
    rec.path = pick.pathname.slice(P.length);
    const buf = await blob.get(pick.pathname);
    ops.simple++;
    if (!buf) throw new Error('백업 파일을 읽지 못했어요');
    const doc = gunzipJson(buf);
    const problems = checkDoc(doc, FORMAT);
    rec.sha256 = doc.integrity && doc.integrity.sha256;
    rec.days = doc.summary && doc.summary.days;
    if (problems.length) throw new Error('백업 파일 검증 실패: ' + problems.join(', '));
    if (doc.namespace !== namespace()) throw new Error('다른 저장 공간의 백업이에요');
    const today = kstDate(now);
    const entries = Object.entries(doc.stats.days || {});
    const acc = { raised: 0, rejectedDays: 0, days: 0 };
    for (let i = 0; i < entries.length; i += 400) {
      const r = await ST.mergeDays(kvRead, { days: Object.fromEntries(entries.slice(i, i + 400)), today, apply: false });
      acc.raised += r.raised; acc.rejectedDays += r.rejectedDays; acc.days += r.days;
    }
    const n = await NS.restoreFromBackup(kvRead, doc.notices || {}, { apply: false });
    // days = 백업에 든 날 수(위에서 넣음), changedDays = 복원하면 값이 바뀔 날 수(정상이면 0)
    Object.assign(rec, { raised: acc.raised, rejectedDays: acc.rejectedDays, changedDays: acc.days, missingNotices: n.missingNotices, missingLog: n.missingLog });
    // 정상: 지금 저장소가 백업보다 같거나 크다(새 방문은 늘 더해지기만 해요)
    rec.ok = !acc.raised && !acc.rejectedDays && !n.missingNotices && !n.missingLog;
    if (!rec.ok) rec.error = acc.raised ? `저장소에 백업보다 작은 값이 ${acc.raised}칸 있어요(기록이 줄었을 수 있어요 — 복원 점검 필요)` : '백업에만 있는 공지·이력이 있어요';
  } catch (e) {
    rec.ok = false;
    rec.error = safeError(e);
  } finally {
    rec.ops = ops;
    try {
      await writer.pipeline([['SET', M.restore, JSON.stringify(rec)], ['LPUSH', M.log, JSON.stringify({ kind: 'restore-check', ...rec })],
        ['HINCRBY', M.ops, `${K.ym}|adv`, String(ops.adv)], ['HINCRBY', M.ops, `${K.ym}|simple`, String(ops.simple)]]);
    } catch (e) { /* 다음 점검에서 드러나요 */ }
  }
  return rec;
}

function restoreDue(last, now) {
  return !last || !last.at || now - Date.parse(last.at) >= (RESTORE_CHECK_DAYS - 0.5) * 86400000;
}

// 사용률 단계: 70% 사전 경고 · 85% 대안 안내 · 95% 긴급
function level(ratio) { return ratio >= 0.95 ? 'urgent' : ratio >= 0.85 ? 'plan' : ratio >= 0.7 ? 'warn' : 'ok'; }

// ── 상태(운영자 화면·/api/health) ──
async function status(kvRead, { blob, now = Date.now(), logCount = 30 } = {}) {
  const M = META();
  const K = kstParts(now);
  const parse = v => { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } };
  const [last, okRaw, restoreRaw, logRaw, archRaw, opsRaw, watchRaw] = await kvRead.pipeline([
    ['GET', M.last], ['GET', M.ok], ['GET', M.restore], ['LRANGE', M.log, 0, logCount - 1], ['HGETALL', M.archives], ['HGETALL', M.ops], ['GET', M.watch]
  ]);
  const lastOk = parse(okRaw);
  const lastTry = parse(last);
  const restore = parse(restoreRaw);
  const obj = raw => { const o = {}; if (Array.isArray(raw)) for (let i = 0; i + 1 < raw.length; i += 2) o[raw[i]] = raw[i + 1]; else if (raw) Object.assign(o, raw); return o; };
  const archives = Object.entries(obj(archRaw)).map(([ym, v]) => ({ month: ym, ...(parse(v) || {}) })).sort((a, b) => (a.month < b.month ? 1 : -1));
  const opsMap = obj(opsRaw);
  const adv = Number(opsMap[`${K.ym}|adv`] || 0); const simple = Number(opsMap[`${K.ym}|simple`] || 0);
  const ageHours = lastOk ? (now - Date.parse(lastOk.at)) / 3600000 : null;
  const bytes = lastOk && lastOk.blob ? lastOk.blob.bytes : 0;
  const isOn = enabled(blob);
  const watchAt = watchRaw || null;
  return {
    configured: !!blob, enabled: isOn, namespace: namespace(), store: blob ? blob.kind : null,
    schedule: { ...SCHEDULE, next: isOn ? nextRun(now) : null },
    keep: KEEP, staleHours: STALE_HOURS, restoreEveryDays: RESTORE_CHECK_DAYS,
    lastOk, lastTry, restore, archives,
    stale: isOn && (ageHours === null || ageHours >= STALE_HOURS),
    ageHours: ageHours === null ? null : Math.round(ageHours * 10) / 10,
    restoreStale: isOn && (!restore || now - Date.parse(restore.at) > (RESTORE_CHECK_DAYS + 1) * 86400000),
    watch: { at: watchAt, stale: isOn && namespace() === 'prod' && (!watchAt || now - Date.parse(watchAt) > WATCH_STALE_DAYS * 86400000), staleDays: WATCH_STALE_DAYS },
    usage: {
      bytes, limitBytes: BLOB_LIMIT_BYTES, ratio: bytes / BLOB_LIMIT_BYTES, level: level(bytes / BLOB_LIMIT_BYTES),
      count: lastOk && lastOk.blob ? lastOk.blob.count : 0, byKind: lastOk && lastOk.blob ? lastOk.blob.byKind : null,
      month: K.ym, advOps: adv, advLimit: BLOB_ADV_OPS_LIMIT, advRatio: adv / BLOB_ADV_OPS_LIMIT, simpleOps: simple, simpleLimit: BLOB_SIMPLE_OPS_LIMIT, simpleRatio: simple / BLOB_SIMPLE_OPS_LIMIT
    },
    log: (logRaw || []).map(parse).filter(Boolean)
  };
}

// Blob의 백업 파일 하나(운영자 내려받기) — 우리 접두사 안의 .json.gz만
function validPath(p) { return typeof p === 'string' && /^(daily|weekly|monthly|manual)\/[0-9A-Za-z_-]{4,20}\.json\.gz$|^archive\/\d{4}-\d{2}\/v\d{1,4}\.json\.gz$/.test(p); }
// 운영자 화면에서 부른 목록·내려받기도 이번 달 작업 수에 더해요(writer가 있으면)
async function countOps(writer, adv, simple, now = Date.now()) {
  if (!writer) return;
  const K = kstParts(now); const M = META();
  try { await writer.pipeline([['HINCRBY', M.ops, `${K.ym}|adv`, String(adv || 0)], ['HINCRBY', M.ops, `${K.ym}|simple`, String(simple || 0)]]); } catch (e) { /* 추정치라 넘어가요 */ }
}
async function listFiles(blob, writer) {
  const P = prefix();
  const all = await blob.list(P);
  await countOps(writer, all.ops, 0);
  return all.blobs.map(b => ({ path: b.pathname.slice(P.length), size: b.size, uploadedAt: b.uploadedAt })).sort((a, b) => (a.path < b.path ? 1 : -1));
}
async function readFile(blob, path, writer) {
  if (!validPath(path)) return null;
  const buf = await blob.get(prefix() + path);
  await countOps(writer, 0, 1);
  return buf;
}

module.exports = {
  FORMAT, FORMAT_VERSION, ARCHIVE_FORMAT, KEEP, STALE_HOURS, BLOB_LIMIT_BYTES, SCHEDULE, META,
  canonical, sha256, summarizeDays, checkDoc, buildDoc, archiveDoc, monthSha, isoWeek, nextRun, kstParts, gzip, gunzipJson,
  limitedWriter, enabled, runBackup, restoreCheck, restoreDue, status, level, validPath, listFiles, readFile, countOps, prefix
};
