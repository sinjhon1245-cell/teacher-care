// 운영자 데이터 관리 API — /api/data (로그인 필요)
//   GET  ?status=1     보존 상태: 수집 시작일·기록한 날·만료가 남은 키·요약·공지 이력·마지막 백업·저장 용량 추정
//   POST { action }    (요청 위조 검사 · 응답 no-store)
//     persist          남아 있는 만료 시간(이전 버전이 건 400일 자동 삭제)을 풀어요. 값은 바꾸지 않아요
//     verify           월·연 요약을 날짜별 원본에서 다시 계산해 비교하고, 다르면 고쳐요(cursor로 나눠 진행)
//     export-meta      백업 머리말 + 공지 전체 + 공지 이력 전체
//     export-days      날짜별 원본(from~to, 한 번에 400일까지) — 화면이 나눠 받아 한 파일로 묶고 SHA-256을 붙여요
//     backup-done      내려받기를 마친 백업의 요약(날짜 수·필드 수·SHA-256)을 ‘마지막 백업’으로 기록
//     restore          백업 파일의 날짜별 원본을 병합(dryRun이면 바꾸지 않고 결과만). 필드마다 큰 값을 남겨 중복 집계가 없어요
//     restore-notices  백업 파일의 공지·이력 가운데 지금 없는 것만 되살려요(공지는 보관함으로)
// 지우는 기능은 없어요. 저장 공간이 부족해져도 자동으로 지우지 않고 알리기만 해요.
// 백업 파일은 운영자 기기로만 내려받아요(공개 저장소·공개 주소에 올리지 않아요).
'use strict';

const { query, readJson } = require('./_lib/shared/http');
const { key, kstDate, namespace } = require('./_lib/shared/env');
const { guard, reply } = require('./_lib/guard');
const SS = require('./_lib/shared/stats-schema');
const ST = require('./_lib/stats-store');
const NS = require('./_lib/notices-store');

const BACKUP_FORMAT = 'teacher-care-backup';
const BACKUP_VERSION = 1;
const MAX_CHUNK_DAYS = 400;
const BODY_LIMIT = 4000000;            // Vercel 함수 요청 한도(4.5MB) 안쪽
// 무료 한도(2026-12 확인: Upstash Free · 실제 값은 Upstash 콘솔 Usage에서 확인)
const LIMITS = { storageBytes: 250 * 1024 * 1024, commandsPerMonth: 500000 };
// 저장 용량 추정 계수(바이트): 날짜별 필드 하나 · 날짜 키 하나 · 요약 키 하나(실측 486B/7필드에 맞춘 보수적 값)
const EST = { field: 64, dayKey: 80, rollupKey: 2500 };
const BACKUP_DUE_DAYS = 35;
// 하루에 쓰일 수 있는 칸 수(최대): 화면 × 지역(+지역 선택 첫 화면) + 항목 + 기기 × 유입 + 기기 — 목록(catalog)에서 계산해요
const MAX_FIELDS_PER_DAY = (() => {
  const C = SS.CATALOG;
  const pages = Object.keys(C.pages).filter(p => p !== 'landing').length;
  const items = SS.ITEM_KINDS.reduce((n, k) => n + Object.keys(C[k] || {}).length, 0);
  return pages * Object.keys(C.regions).length + 1 + items + SS.DEVICES.length * SS.REFERRERS.length + SS.DEVICES.length;
})();

async function dataLog(kv, entry) {
  try { await kv.cmd('LPUSH', key('data', 'log'), JSON.stringify({ at: new Date().toISOString(), ...entry })); } catch (e) { /* 기록 실패는 작업을 막지 않아요 */ }
}

async function status(g, res) {
  const kv = g.kv;
  const today = kstDate();
  const since = (await kv.cmd('GET', key('st', 'since'))) || null;
  let range = null;
  if (since) {
    range = await ST.readRange(kv, { from: since, to: today, today, daily: false });
    if (range.pending) { reply(res, 202, { pending: range.pending, message: `월별 요약을 만드는 중이에요(${range.pending}개월 남음).` }); return; }
  }
  const ttl = await ST.persistAll(kv, { today, apply: false });
  const [noticesRaw, logLen, lastBackupRaw, dataLogRaw, lastVerifyRaw] = await kv.pipeline([
    ['HGETALL', key('notices')], ['LLEN', key('notices', 'log')], ['GET', key('meta', 'lastBackup')],
    ['LRANGE', key('data', 'log'), 0, 19], ['GET', key('meta', 'lastVerify')]
  ]);
  const noticeBytes = Array.isArray(noticesRaw) ? noticesRaw.reduce((s, v) => s + Buffer.byteLength(String(v)), 0) : 0;
  const parse = v => { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } };
  const lastBackup = parse(lastBackupRaw);
  const months = range ? range.months.filter(m => m.visitors !== null) : [];
  const thisMonth = months.length ? months[months.length - 1] : null;
  // 통계 기록 명령 수 추정: 화면 조회·항목 조회 1회씩, 방문 2회(+처음 온 기기 1회)
  const cmdEstimate = thisMonth ? thisMonth.pageviews + thisMonth.itemViews + thisMonth.visits * 2 + thisMonth.visitors : 0;
  const fieldCount = range ? range.fieldCount : 0;
  const recordedDays = range ? range.recordedDays : 0;
  const rollupKeys = months.length + (range ? range.years.length : 0);
  const statsBytes = fieldCount * EST.field + recordedDays * EST.dayKey + rollupKeys * EST.rollupKey;
  const estBytes = statsBytes + noticeBytes + Number(logLen || 0) * 220;
  const backupAge = lastBackup && lastBackup.at ? Math.floor((Date.now() - Date.parse(lastBackup.at)) / 86400000) : null;
  reply(res, 200, {
    namespace: namespace(), today, retention: SS.RETENTION, statsSchema: SS.STATS_SCHEMA, rollupVersion: ST.ROLLUP_V, backupVersion: BACKUP_VERSION,
    since, spanDays: since ? ST.daysBetween(since, today) : 0, recordedDays, fieldCount,
    totals: range ? { visitorsDailySum: range.months.reduce((s, m) => s + (m.visitors || 0), 0), visits: months.reduce((s, m) => s + m.visits, 0), pageviews: months.reduce((s, m) => s + m.pageviews, 0), itemViews: months.reduce((s, m) => s + m.itemViews, 0) } : null,
    months: months.length, years: range ? range.years.filter(y => y.visitors !== null).length : 0,
    rollups: range ? range.rollups : { months: 0, years: 0 },
    expiry: { checked: ttl.checked, existing: ttl.existing, withTtl: ttl.withTtl, samples: ttl.samples },
    notices: { count: Array.isArray(noticesRaw) ? noticesRaw.length / 2 : 0, log: Number(logLen || 0) },
    lastBackup, backupDue: !lastBackup || backupAge === null || backupAge >= BACKUP_DUE_DAYS, backupAgeDays: backupAge, backupDueDays: BACKUP_DUE_DAYS,
    lastVerify: parse(lastVerifyRaw),
    storage: { estimatedBytes: estBytes, limitBytes: LIMITS.storageBytes, ratio: estBytes / LIMITS.storageBytes },
    // 장기 예상(문서 7절과 같은 기준): 지금 수준은 실측 칸당 약 70B, 최대는 칸당 100B로 넉넉하게
    estimate: { fieldBytes: 70, maxFieldBytes: 100, dayKeyBytes: EST.dayKey, rollupKeyBytes: EST.rollupKey, maxFieldsPerDay: MAX_FIELDS_PER_DAY },
    commands: { month: thisMonth ? thisMonth.month : null, estimatedStatsWrites: cmdEstimate, limitPerMonth: LIMITS.commandsPerMonth, ratio: cmdEstimate / LIMITS.commandsPerMonth },
    log: (dataLogRaw || []).map(parse).filter(Boolean),
    generatedAt: new Date().toISOString()
  });
}

function chunkRange(body, today) {
  const from = body.from; const to = body.to;
  if (!ST.validDate(from) || !ST.validDate(to) || from > to || to > today) return null;
  if (ST.daysBetween(from, to) > MAX_CHUNK_DAYS) return null;
  return { from, to };
}

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    const g = await guard(req, res);
    if (!g) return;
    const q = query(req);
    if (!q.get('status')) { reply(res, 400, { error: 'bad_request' }); return; }
    try { await status(g, res); } catch (e) { reply(res, 503, { error: 'store_error', message: '저장소에서 상태를 읽지 못했어요. 잠시 뒤 다시 시도해 주세요.' }); }
    return;
  }
  if (req.method !== 'POST') { reply(res, 405, { error: 'method_not_allowed' }, { Allow: 'GET, POST' }); return; }
  const g = await guard(req, res, { mutating: true });
  if (!g) return;
  const { value: body, error } = await readJson(req, BODY_LIMIT);
  if (error || !body || typeof body !== 'object') { reply(res, 400, { error: error || 'bad_request', message: '요청 내용을 읽지 못했어요.' }); return; }
  const kv = g.kv;
  const today = kstDate();
  try {
    switch (body.action) {
      case 'persist': {
        const r = await ST.persistAll(kv, { today, apply: true });
        await dataLog(kv, { action: 'persist', checked: r.checked, withTtl: r.withTtl, persisted: r.persisted });
        reply(res, 200, r);
        return;
      }
      case 'verify': {
        const cursor = typeof body.cursor === 'string' ? body.cursor : null;
        const r = await ST.verifyRollups(kv, { today, cursor, limit: 12 });
        if (!r.next) {
          const acc = body.acc && typeof body.acc === 'object' ? body.acc : {};
          const summary = { at: new Date().toISOString(), months: (Number(acc.checked) || 0) + r.checked, rebuilt: (Number(acc.rebuilt) || 0) + r.rebuilt, years: r.years.checked, yearsRebuilt: r.years.rebuilt };
          await kv.cmd('SET', key('meta', 'lastVerify'), JSON.stringify(summary));
          await dataLog(kv, { action: 'verify', ...summary });
        }
        reply(res, 200, r);
        return;
      }
      case 'export-meta': {
        const since = (await kv.cmd('GET', key('st', 'since'))) || null;
        const [items, log, pub] = await Promise.all([NS.listAll(kv), NS.readLogAll(kv), kv.cmd('GET', key('notices', 'public'))]);
        let publicSnapshot = null;
        try { publicSnapshot = pub ? JSON.parse(pub) : null; } catch (e) { publicSnapshot = null; }
        reply(res, 200, {
          format: BACKUP_FORMAT, formatVersion: BACKUP_VERSION, statsSchema: SS.STATS_SCHEMA, rollupVersion: ST.ROLLUP_V,
          namespace: namespace(), since, through: today, createdAt: new Date().toISOString(), tz: 'Asia/Seoul',
          notices: { items, log, public: publicSnapshot }
        });
        return;
      }
      case 'export-days': {
        const r = chunkRange(body, today);
        if (!r) { reply(res, 400, { error: 'bad_range', message: `날짜 범위가 올바르지 않아요(한 번에 ${MAX_CHUNK_DAYS}일까지).` }); return; }
        reply(res, 200, { from: r.from, to: r.to, ...(await ST.exportDays(kv, r)) });
        return;
      }
      case 'backup-done': {
        const s = body.summary && typeof body.summary === 'object' ? body.summary : {};
        const sha = typeof body.sha256 === 'string' && /^[0-9a-f]{64}$/.test(body.sha256) ? body.sha256 : null;
        if (!sha) { reply(res, 400, { error: 'bad_request', message: '백업 확인값이 없어요.' }); return; }
        const rec = {
          at: new Date().toISOString(), sha256: sha, through: ST.validDate(s.through) ? s.through : null, since: ST.validDate(s.since) ? s.since : null,
          days: Number(s.days) || 0, fields: Number(s.fields) || 0, bytes: Number(s.bytes) || 0, notices: Number(s.notices) || 0, log: Number(s.log) || 0
        };
        await kv.cmd('SET', key('meta', 'lastBackup'), JSON.stringify(rec));
        await dataLog(kv, { action: 'backup', ...rec });
        reply(res, 200, { lastBackup: rec });
        return;
      }
      case 'restore': {
        if (body.source !== namespace() && !(body.source === 'prod' && namespace() === 'dev' && body.allowOtherNamespace === true)) {
          reply(res, 400, { error: 'namespace_mismatch', message: namespace() === 'prod' ? '시험(dev) 백업은 운영 저장소에 복원할 수 없어요.' : '다른 저장 공간의 백업이에요. 화면에서 확인한 뒤 다시 시도해 주세요.' });
          return;
        }
        const days = body.days && typeof body.days === 'object' ? body.days : null;
        if (!days || Object.keys(days).length > MAX_CHUNK_DAYS) { reply(res, 400, { error: 'bad_request', message: `한 번에 ${MAX_CHUNK_DAYS}일까지 보낼 수 있어요.` }); return; }
        const r = await ST.mergeDays(kv, { days, today, apply: body.dryRun !== true });
        if (body.dryRun !== true && r.days) await dataLog(kv, { action: 'restore', days: r.days, newDays: r.newDays, raised: r.raised, months: r.months.length });
        reply(res, 200, { dryRun: body.dryRun === true, ...r });
        return;
      }
      case 'restore-notices': {
        if (body.source !== namespace() && !(body.source === 'prod' && namespace() === 'dev' && body.allowOtherNamespace === true)) {
          reply(res, 400, { error: 'namespace_mismatch', message: '다른 저장 공간의 백업이에요.' });
          return;
        }
        const r = await NS.restoreFromBackup(kv, body.notices, { apply: body.dryRun !== true });
        if (r.applied) await dataLog(kv, { action: 'restore-notices', missingNotices: r.missingNotices, missingLog: r.missingLog });
        reply(res, 200, { dryRun: body.dryRun === true, ...r });
        return;
      }
      default:
        reply(res, 400, { error: 'unknown_action' });
    }
  } catch (e) {
    reply(res, 503, { error: 'store_error', message: '저장소 작업을 끝내지 못했어요. 바뀐 내용이 없거나 일부만 반영됐을 수 있어요. 상태를 다시 불러와 확인해 주세요.' });
  }
};
