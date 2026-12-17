// 자동 백업 실행 — Vercel Cron이 매일 부르는 주소(GET /api/cron/backup, admin/vercel.json crons)
// - Vercel이 보내는 Authorization: Bearer CRON_SECRET이 맞을 때만 실행해요(값은 Vercel 환경 변수에만, 16자 이상).
// - 운영(prod)은 AUTO_BACKUP=on일 때만 실제로 백업해요(운영자 승인 뒤 켜요). 꺼져 있으면 아무것도 쓰지 않고 끝나요.
// - 원본은 읽기 전용 토큰으로 읽고, 쓰기는 백업 기록 키(meta:*)만 해요(admin/api/_lib/backup.js limitedWriter).
// - 일주일에 한 번 복원 점검(바꾸지 않는 시험)도 해요.
// 응답에는 건수·확인값 앞부분만 담고 통계 값·공지 내용은 담지 않아요.
'use strict';

const crypto = require('crypto');
const { kvFromEnv } = require('../_lib/shared/redis');
const { send, header } = require('../_lib/shared/http');
const { blobFromEnv } = require('../_lib/blob');
const BK = require('../_lib/backup');

const PRIVATE = { 'Cache-Control': 'no-store, private, max-age=0', 'X-Robots-Tag': 'noindex, nofollow, noarchive' };

function authorized(req) {
  const secret = process.env.CRON_SECRET || '';
  if (secret.length < 16) return false;
  const got = Buffer.from(header(req, 'authorization'));
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') { send(res, 405, { error: 'method_not_allowed' }, { ...PRIVATE, Allow: 'GET' }); return; }
  if (!authorized(req)) { send(res, 401, { error: 'unauthorized' }, PRIVATE); return; }
  const blob = blobFromEnv();
  if (!BK.enabled(blob)) { send(res, 200, { ok: true, skipped: blob ? 'disabled' : 'no_blob_store' }, PRIVATE); return; }
  const kvRead = kvFromEnv({ readOnly: true });
  const kvWrite = kvFromEnv();
  if (!kvRead || !kvWrite) { send(res, 503, { ok: false, error: 'store_unavailable' }, PRIVATE); return; }
  const writer = BK.limitedWriter(kvWrite);
  const now = Date.now();
  const rec = await BK.runBackup({ kvRead, writer, blob, trigger: 'cron', now });
  let check = null;
  if (rec.ok) {
    let last = null;
    try { last = JSON.parse((await kvRead.cmd('GET', BK.META().restore)) || 'null'); } catch (e) { last = null; }
    if (BK.restoreDue(last, now)) check = await BK.restoreCheck({ kvRead, writer, blob, now });
  }
  send(res, rec.ok ? 200 : 500, {
    ok: rec.ok, skipped: rec.skipped || null, path: rec.path || null, days: rec.days || 0, sha256: rec.sha256 ? rec.sha256.slice(0, 12) : null,
    archives: rec.archives || [], deleted: rec.deleted || 0, error: rec.error || null,
    restoreCheck: check ? { ok: check.ok, error: check.error || null } : null
  }, PRIVATE);
};
