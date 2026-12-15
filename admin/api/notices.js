// 운영자 공지 관리 API — /api/notices (로그인 필요)
//   GET                 → 공지 목록(처음이면 ‘제작자의 편지’ 초안을 한 번 만들어 둬요)
//   GET ?id=…           → 공지 하나 + 그 공지의 이력
//   GET ?log=1          → 최근 이력
//   POST { action, id, rev, data }
//     create · update(임시 저장/수정) · publish(즉시·예약 게시, 다시 게시) · pause(게시 중지) · end(종료)
//     archive(보관 = 기본 삭제) · restore(보관함에서 되돌리기 → 임시 저장) · duplicate(복제 → 임시 저장) · purge(보관함에서 영구 삭제)
//   rev가 저장된 값과 다르면(다른 창에서 먼저 고침) 409로 막아요
'use strict';

const { readJson, query } = require('./_lib/shared/http');
const { guard, reply } = require('./_lib/guard');
const S = require('./_lib/notices-store');
const { LIMITS } = require('./_lib/shared/notice-shared');

const ALLOWED_FROM = {
  update: ['draft', 'published', 'paused', 'ended'],
  publish: ['draft', 'paused', 'ended', 'published'],
  pause: ['published'],
  end: ['published', 'paused'],
  archive: ['draft', 'published', 'paused', 'ended'],
  restore: ['archived'],
  purge: ['archived']
};

const view = n => ({ ...n, state: S.stateOf(n) });

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    const g = await guard(req, res);
    if (!g) return;
    try {
      const q = query(req);
      if (q.get('log')) { reply(res, 200, { log: await S.readLog(g.kv, null, 100) }); return; }
      const id = q.get('id');
      if (id) {
        const n = await S.getOne(g.kv, id);
        if (!n) { reply(res, 404, { error: 'not_found', message: '공지를 찾지 못했어요.' }); return; }
        reply(res, 200, { notice: view(n), log: await S.readLog(g.kv, id, 100), now: new Date().toISOString() });
        return;
      }
      await S.seedFirstLetter(g.kv);
      const list = (await S.listAll(g.kv)).map(view).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      reply(res, 200, { notices: list, now: new Date().toISOString() });
    } catch (e) {
      reply(res, 503, { error: 'store_error', message: '저장소에서 공지를 읽지 못했어요. 잠시 뒤 다시 시도해 주세요.' });
    }
    return;
  }
  if (req.method !== 'POST') { reply(res, 405, { error: 'method_not_allowed' }, { Allow: 'GET, POST' }); return; }

  const g = await guard(req, res, { mutating: true });
  if (!g) return;
  const { value: body, error } = await readJson(req, 16 * 1024);
  if (error || !body || typeof body !== 'object') { reply(res, 400, { error: 'bad_request', message: '요청 형식이 올바르지 않아요.' }); return; }
  const { action } = body;
  const now = new Date().toISOString();

  try {
    const list = await S.listAll(g.kv);

    if (action === 'create') {
      const { value, errors } = S.clean(body.data);
      if (errors.length) { reply(res, 400, { error: 'invalid', errors }); return; }
      const n = { ...value, id: S.newId(), rev: 1, status: 'draft', createdAt: now, updatedAt: now, publishedAt: null, endedAt: null };
      reply(res, 200, { notice: view(await S.write(g.kv, list, n, 'create')) });
      return;
    }

    const prev = list.find(x => x.id === body.id);
    if (!prev) { reply(res, 404, { error: 'not_found', message: '공지를 찾지 못했어요. 목록을 새로 불러와 주세요.' }); return; }
    if (action !== 'duplicate' && Number(body.rev) !== prev.rev) {
      reply(res, 409, { error: 'conflict', message: '다른 창에서 이 공지를 먼저 고쳤어요. 새로 불러온 뒤 다시 시도해 주세요.' });
      return;
    }
    if (ALLOWED_FROM[action] && !ALLOWED_FROM[action].includes(prev.status)) {
      reply(res, 400, { error: 'invalid_state', message: '지금 상태에서는 할 수 없는 작업이에요.' });
      return;
    }

    if (action === 'duplicate') {
      const copy = { ...prev, id: S.newId(), rev: 1, status: 'draft', createdAt: now, updatedAt: now, publishedAt: null, endedAt: null, startAt: null, endAt: null, seed: undefined,
        title: ('(사본) ' + prev.title).slice(0, LIMITS.title) };
      delete copy.seed;
      delete copy.archivedFrom;
      reply(res, 200, { notice: view(await S.write(g.kv, list, copy, 'duplicate', { from: prev.id })) });
      return;
    }

    if (action === 'purge') {
      await S.remove(g.kv, list, prev);
      reply(res, 200, { ok: true });
      return;
    }

    // 내용 변경(update·publish는 data를 함께 받을 수 있어요)
    let next = { ...prev };
    if (body.data && (action === 'update' || action === 'publish')) {
      const { value, errors } = S.clean(body.data, prev);
      if (errors.length) { reply(res, 400, { error: 'invalid', errors }); return; }
      next = value;
    }

    if (action === 'update') {
      // 게시 중인 공지를 고치면 같은 id로 바로 반영돼요(숨김을 고른 이용자에게는 다시 뜨지 않아요)
      if (next.status === 'published') {
        const p = S.publishProblems(next);
        if (p.length) { reply(res, 400, { error: 'invalid', errors: p }); return; }
      }
    } else if (action === 'publish') {
      if (!next.startAt) next.startAt = now; // 시작 일시를 비워 두면 즉시 게시
      const p = S.publishProblems(next);
      if (p.length) { reply(res, 400, { error: 'invalid', errors: p }); return; }
      next.status = 'published';
      next.publishedAt = now;
      next.endedAt = null;
    } else if (action === 'pause') {
      next.status = 'paused';
    } else if (action === 'end') {
      next.status = 'ended';
      next.endedAt = now;
    } else if (action === 'archive') {
      next.archivedFrom = prev.status;
      next.status = 'archived';
    } else if (action === 'restore') {
      next.status = 'draft';
      delete next.archivedFrom;
    } else {
      reply(res, 400, { error: 'bad_action', message: '알 수 없는 작업이에요.' });
      return;
    }
    next.rev = prev.rev + 1;
    next.updatedAt = now;
    const extra = action === 'publish' ? { startAt: next.startAt, endAt: next.endAt } : undefined;
    reply(res, 200, { notice: view(await S.write(g.kv, list, next, action, extra)) });
  } catch (e) {
    reply(res, 503, { error: 'store_error', message: '저장소에 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요. 저장되지 않았을 수 있으니 목록에서 확인해 주세요.' });
  }
};
