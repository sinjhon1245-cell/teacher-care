// 자동 백업 감시 — GET /api/health (GitHub Actions ‘backup-watch’가 하루 한 번 불러요)
// - 머리글 x-health-token이 환경 변수 HEALTH_TOKEN(16자 이상)과 같을 때만 답하고, 아니면 404예요(주소가 있는지도 알리지 않아요).
// - 돌려주는 값은 ‘자동 백업이 제때 됐는지’ 세 가지뿐이에요. 통계 값·공지·파일 위치는 담지 않아요.
// - 확인한 시각을 meta:lastWatch에 남겨요 → 운영자 화면이 ‘감시가 멈췄는지’도 알려 줘요(GitHub가 예약 작업을 멈추는 경우).
'use strict';

const crypto = require('crypto');
const { kvFromEnv } = require('./_lib/shared/redis');
const { key } = require('./_lib/shared/env');
const { send, header } = require('./_lib/shared/http');

const NO = { 'Cache-Control': 'no-store, private, max-age=0', 'X-Robots-Tag': 'noindex, nofollow, noarchive' };
const STALE_HOURS = 36;
const RESTORE_DAYS = 8;

function authorized(req) {
  const token = process.env.HEALTH_TOKEN || '';
  if (token.length < 16) return false;
  const got = Buffer.from(header(req, 'x-health-token'));
  const want = Buffer.from(token);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' || !authorized(req)) { send(res, 404, { error: 'not_found' }, NO); return; }
  const kv = kvFromEnv();
  if (!kv) { send(res, 200, { ok: false, reason: 'store_unavailable' }, NO); return; }
  const now = Date.now();
  try {
    const [okRaw, restoreRaw] = await kv.pipeline([['GET', key('meta', 'autoBackupOk')], ['GET', key('meta', 'restoreCheck')]]);
    await kv.cmd('SET', key('meta', 'lastWatch'), new Date(now).toISOString());
    const parse = v => { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } };
    const last = parse(okRaw); const rc = parse(restoreRaw);
    const ageHours = last && last.at ? Math.round((now - Date.parse(last.at)) / 360000) / 10 : null;
    const backupOk = ageHours !== null && ageHours < STALE_HOURS;
    const restoreOk = !!rc && rc.ok === true && now - Date.parse(rc.at) < RESTORE_DAYS * 86400000;
    send(res, 200, { ok: backupOk && restoreOk, backupOk, ageHours, restoreCheckOk: restoreOk, checkedAt: new Date(now).toISOString() }, NO);
  } catch (e) {
    send(res, 200, { ok: false, reason: 'store_error' }, NO);
  }
};
