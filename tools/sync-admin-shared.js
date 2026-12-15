// 공개 사이트와 운영자 화면(admin/ — 별도 Vercel 프로젝트)이 함께 쓰는 파일을 맞춰요.
// 운영자 프로젝트는 admin/ 폴더만 배포하므로 공용 파일을 복사본으로 들고 있어요. 원본은 언제나 저장소 루트 쪽이에요.
//   node tools/sync-admin-shared.js          → 원본을 admin/로 복사
//   node tools/sync-admin-shared.js --check  → 다르면 실패(CI)
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PAIRS = [];
const add = (from, to) => PAIRS.push([from, to]);

// 서버 공용 모듈(저장소 연결·공개 규칙·통계 형식·화면 목록)
for (const f of fs.readdirSync(path.join(ROOT, 'api/_lib/shared'))) add(`api/_lib/shared/${f}`, `admin/api/_lib/shared/${f}`);
// 공지 창 그리기(미리보기가 공개 화면과 같도록)
add('notice.js', 'admin/preview/notice.js');
add('notice.css', 'admin/preview/notice.css');
for (const f of fs.readdirSync(path.join(ROOT, 'assets/notice'))) add(`assets/notice/${f}`, `admin/assets/notice/${f}`);
// 운영자 화면 머리의 로고·파비콘(사이트와 같은 파일)
['logo-symbol.png', 'favicon-32.png'].forEach(f => add(`assets/brand/${f}`, `admin/assets/brand/${f}`));

const check = process.argv.includes('--check');
const stale = [];
for (const [from, to] of PAIRS) {
  const src = fs.readFileSync(path.join(ROOT, from));
  const dst = path.join(ROOT, to);
  const same = fs.existsSync(dst) && Buffer.compare(fs.readFileSync(dst), src) === 0;
  if (same) continue;
  if (check) { stale.push(`${to} ← ${from}`); continue; }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, src);
  console.log('복사:', from, '→', to);
}
// 원본에서 사라진 공용 모듈 복사본이 남아 있지 않은지
const sharedDst = path.join(ROOT, 'admin/api/_lib/shared');
if (fs.existsSync(sharedDst)) {
  for (const f of fs.readdirSync(sharedDst)) {
    if (!fs.existsSync(path.join(ROOT, 'api/_lib/shared', f))) {
      if (check) stale.push(`admin/api/_lib/shared/${f}(원본 없음)`);
      else { fs.unlinkSync(path.join(sharedDst, f)); console.log('삭제:', `admin/api/_lib/shared/${f}`); }
    }
  }
}
if (check) {
  if (stale.length) {
    console.error('운영자 화면 공용 파일이 원본과 달라요. node tools/sync-admin-shared.js 를 실행해 주세요.\n - ' + stale.join('\n - '));
    process.exit(1);
  }
  console.log(`운영자 화면 공용 파일 ${PAIRS.length}개 일치`);
}
