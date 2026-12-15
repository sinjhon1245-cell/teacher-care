// 공지 저장·상태 관리(운영자 API 전용)
// 저장소 키(tc:{prod|dev}:…)
//   notices          해시: 공지 id → 공지 전체(JSON). 초안·중지·종료·보관 공지와 작성·수정 시각이 들어 있어요(공개 안 됨)
//   notices:public   문자열: ‘게시’ 상태 공지의 공개용 칸만 모은 묶음. 공개 API는 이것만 읽고 게시 기간을 요청 시각으로 판정해요
//   notices:log      목록: 작성·수정·게시·중지·종료·보관 이력(영구 보존 · 2026-12-16부터 개수 제한 없음. 화면에는 최근 것만 보여요)
//   notices:seeded   첫 공지(제작자의 편지) 초안을 만들었는지
// 상태(status): draft 임시 저장 · published 게시(시작 전이면 ‘예약’) · paused 게시 중지 · ended 종료 · archived 보관(삭제)
'use strict';

const crypto = require('crypto');
const { key, kstDate } = require('./shared/env');
const { hashToObject } = require('./shared/redis');
const N = require('./shared/notice-shared');
const FIRST_LETTER = require('./first-letter');

const STATUSES = ['draft', 'published', 'paused', 'ended', 'archived'];

function newId() {
  return 'n-' + kstDate().replace(/-/g, '') + '-' + crypto.randomBytes(3).toString('hex');
}

function parse(json) {
  try { const v = JSON.parse(json); return v && typeof v === 'object' && v.id ? v : null; } catch (e) { return null; }
}

async function listAll(kv) {
  const all = hashToObject(await kv.cmd('HGETALL', key('notices')));
  return Object.values(all).map(parse).filter(Boolean);
}

async function getOne(kv, id) {
  return parse(await kv.cmd('HGET', key('notices'), id));
}

// 화면에 보이는 상태(게시 상태는 지금 시각으로 예약·게시 중·기간 끝을 나눠요)
function stateOf(n, now = Date.now()) {
  if (n.status !== 'published') return n.status;
  const s = N.ms(n.startAt);
  const e = N.ms(n.endAt);
  if (s !== null && s > now) return 'scheduled';
  if (e !== null && e <= now) return n.keepInList ? 'expired-listed' : 'expired';
  return 'live';
}

// 서명은 줄을 바꿔 최대 3줄까지(빈 줄은 지우고 줄 안의 공백은 하나로)
function signLines(s, errors) {
  const lines = s.split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (lines.length > 3) errors.push('작성자 표기는 3줄 이내로 적어 주세요.');
  return lines.slice(0, 3).join('\n');
}

// 입력 검사·정리. forPublish면 제목·본문이 꼭 있어야 해요
function clean(input, prev) {
  const errors = [];
  const src = input && typeof input === 'object' ? input : {};
  const str = (v, max, name) => {
    const s = typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim() : '';
    if (s.length > max) errors.push(`${name}은(는) ${max}자 이내로 적어 주세요(지금 ${s.length}자).`);
    return s.slice(0, max);
  };
  const date = (v, name) => {
    if (v === null || v === undefined || v === '') return null;
    const t = Date.parse(v);
    if (!Number.isFinite(t)) { errors.push(`${name} 형식이 올바르지 않아요.`); return null; }
    return new Date(t).toISOString();
  };
  const out = {
    type: N.TYPES.includes(src.type) ? src.type : 'popup',
    style: N.STYLES.includes(src.style) ? src.style : 'plain',
    title: str(src.title, N.LIMITS.title, '제목'),
    body: str(src.body, N.LIMITS.body, '본문'),
    author: signLines(str(src.author, N.LIMITS.author, '작성자 표기'), errors),
    image: N.IMAGES.includes(src.image) ? src.image : '',
    link: null,
    startAt: date(src.startAt, '게시 시작 일시'),
    endAt: date(src.endAt, '게시 종료 일시'),
    keepInList: !!src.keepInList,
    priority: Math.max(0, Math.min(9, parseInt(src.priority, 10) || 0)),
    memo: str(src.memo, 200, '운영 메모')
  };
  const label = str(src.link && src.link.label, N.LIMITS.linkLabel, '링크 버튼 글자');
  const url = typeof (src.link && src.link.url) === 'string' ? src.link.url.trim() : '';
  if (label || url) {
    const ok = N.allowedLink(url);
    if (!label) errors.push('링크 버튼 글자를 적어 주세요.');
    if (!ok) errors.push('링크 주소는 사이트 안 공유 주소(?로 시작) 또는 https 주소(정부·교육청·공공기관·학교 등 허용한 사이트)만 쓸 수 있어요.');
    if (label && ok) out.link = { label, url: ok };
  }
  if (src.image && !N.IMAGES.includes(src.image)) errors.push('삽화는 목록에 있는 것만 고를 수 있어요.');
  if (out.startAt && out.endAt && Date.parse(out.endAt) <= Date.parse(out.startAt)) errors.push('게시 종료 일시는 시작 일시보다 뒤여야 해요.');
  return { value: { ...(prev || {}), ...out }, errors };
}

function publishProblems(n) {
  const p = [];
  if (!n.title) p.push('제목을 적어 주세요.');
  if (!n.body) p.push('본문을 적어 주세요.');
  if (n.endAt && Date.parse(n.endAt) <= Date.now()) p.push('게시 종료 일시가 이미 지났어요. 종료 일시를 고쳐 주세요.');
  return p;
}

function snapshot(list) {
  return list.filter(n => n.status === 'published').map(N.toPublicRecord);
}

function logEntry(action, n, extra) {
  return JSON.stringify({ at: new Date().toISOString(), action, id: n.id, title: n.title, status: n.status, ...(extra || {}) });
}

// 한 공지를 저장하고(공개 묶음·이력까지 한 번에) 저장한 공지를 돌려줘요
async function write(kv, list, n, action, extra) {
  const next = list.filter(x => x.id !== n.id).concat([n]);
  await kv.pipeline([
    ['HSET', key('notices'), n.id, JSON.stringify(n)],
    ['SET', key('notices', 'public'), JSON.stringify(snapshot(next))],
    ['LPUSH', key('notices', 'log'), logEntry(action, n, extra)]
  ]);
  return n;
}

async function remove(kv, list, n) {
  const next = list.filter(x => x.id !== n.id);
  await kv.pipeline([
    ['HDEL', key('notices'), n.id],
    ['SET', key('notices', 'public'), JSON.stringify(snapshot(next))],
    ['LPUSH', key('notices', 'log'), logEntry('purge', n)]
  ]);
}

// 첫 공지(제작자의 편지) 초안: 처음 한 번만 ‘임시 저장’으로 만들어요(지워도 다시 만들지 않아요)
async function seedFirstLetter(kv) {
  const set = await kv.cmd('SET', key('notices', 'seeded'), '1', 'NX');
  if (set !== 'OK') return null;
  const now = new Date().toISOString();
  const n = { id: newId(), rev: 1, status: 'draft', createdAt: now, updatedAt: now, publishedAt: null, endedAt: null, memo: '', ...FIRST_LETTER };
  const list = await listAll(kv);
  return write(kv, list, n, 'create', { note: '첫 공지 초안 준비' });
}

// 화면용: 최근 500건에서 찾아요(전체 이력은 백업 readLogAll)
async function readLog(kv, id, limit = 200) {
  const rows = (await kv.cmd('LRANGE', key('notices', 'log'), 0, 499) || []).map(r => { try { return JSON.parse(r); } catch (e) { return null; } }).filter(Boolean);
  return (id ? rows.filter(r => r.id === id) : rows).slice(0, limit);
}

// 백업용: 이력 전체를 저장된 글자 그대로(새 것이 앞)
async function readLogAll(kv) {
  return (await kv.cmd('LRANGE', key('notices', 'log'), 0, -1)) || [];
}

// 백업에서 되살리기 — 지금 없는 것만 더해요(있는 공지·이력은 그대로).
// 되살린 공지는 바로 게시되지 않게 ‘보관함’으로 넣어요(원래 상태는 이력에 남겨요). 게시는 운영자가 직접 해요.
async function restoreFromBackup(kv, backup, { apply }) {
  const items = Array.isArray(backup && backup.items) ? backup.items.filter(n => n && typeof n === 'object' && typeof n.id === 'string' && /^n-[A-Za-z0-9-]{1,40}$/.test(n.id)) : [];
  const logIn = Array.isArray(backup && backup.log) ? backup.log.filter(r => typeof r === 'string' && r.length <= 4000) : [];
  const list = await listAll(kv);
  const have = new Set(list.map(n => n.id));
  const missing = items.filter(n => !have.has(n.id));
  const curLog = await readLogAll(kv);
  const seen = new Set(curLog);
  const addLog = [...new Set(logIn.filter(r => !seen.has(r) && parse(r) && parse(r).at))];
  const report = { notices: items.length, missingNotices: missing.length, logInBackup: logIn.length, missingLog: addLog.length };
  if (!apply || (!missing.length && !addLog.length)) return report;
  const now = new Date().toISOString();
  const restored = missing.map(n => ({ ...n, status: 'archived', restoredAt: now }));
  const notes = missing.map(n => logEntry('restore-backup', { ...n, status: 'archived' }, { note: '백업 파일에서 되살림(보관함)', from: n.status }));
  // 이력은 시각 순으로 다시 엮어 임시 키에 쓴 뒤 바꿔 끼워요(새 것이 앞)
  const merged = curLog.concat(addLog).concat(notes);
  const at = r => { const v = parse(r); return v ? String(v.at || '') : ''; };
  merged.sort((a, b) => (at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : 0));
  const next = list.concat(restored);
  // 요청이 커지지 않게 나눠 보내요. 중간에 실패해도 원래 이력은 그대로예요(마지막 RENAME 전까지 임시 키에만 써요)
  if (restored.length) {
    await kv.pipeline([
      ['HSET', key('notices'), ...restored.flatMap(n => [n.id, JSON.stringify(n)])],
      ['SET', key('notices', 'public'), JSON.stringify(snapshot(next))]
    ]);
  }
  const tmp = key('notices', 'log', 'restore');
  await kv.cmd('DEL', tmp);
  for (let i = 0; i < merged.length; i += 200) await kv.cmd('RPUSH', tmp, ...merged.slice(i, i + 200));
  await kv.cmd('RENAME', tmp, key('notices', 'log'));
  return { ...report, applied: true };
}

module.exports = { STATUSES, newId, listAll, getOne, stateOf, clean, publishProblems, snapshot, write, remove, seedFirstLetter, readLog, readLogAll, restoreFromBackup };
