// 운영자 비밀번호 해시·세션 비밀값 만들기(내 컴퓨터에서만 실행해요)
//   node tools/admin-password-hash.js
// - 비밀번호는 화면에 보이지 않게 두 번 입력받아요. 원문은 어디에도 저장하거나 출력하지 않아요.
// - 출력된 두 값을 Vercel 운영자 프로젝트(teacher-care-admin)의 환경 변수에 넣어요:
//     ADMIN_PASSWORD_HASH   (scrypt 해시 — 비밀번호를 바꿀 때마다 새로 만들어요)
//     ADMIN_SESSION_SECRET  (로그인 쿠키 서명용 임의값 — 바꾸면 모든 로그인이 끝나요)
// - 이 값들을 저장소 파일·채팅·메모에 붙여 넣지 마세요. 저장소는 공개예요.
'use strict';

const crypto = require('crypto');
const path = require('path');
const { hashPassword } = require(path.join(__dirname, '../admin/api/_lib/auth.js'));

function askHidden(prompt) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) { reject(new Error('터미널에서 직접 실행해 주세요(비밀번호를 화면에 보이지 않게 입력받아요).')); return; }
    process.stdout.write(prompt);
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = ch => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') { done(); return; }
        if (c === '\u0003') { cleanup(); process.stdout.write('\n'); process.exit(130); }
        if (c === '\u007f' || c === '\b') { value = value.slice(0, -1); continue; }
        if (c >= ' ') value += c;
      }
    };
    const cleanup = () => { stdin.removeListener('data', onData); stdin.setRawMode(false); stdin.pause(); };
    const done = () => { cleanup(); process.stdout.write('\n'); resolve(value); };
    stdin.on('data', onData);
  });
}

(async () => {
  const pw = await askHidden('새 운영자 비밀번호(12자 이상): ');
  if (pw.length < 12) { console.error('12자 이상으로 정해 주세요(문장처럼 길게 정하면 기억하기 쉬워요).'); process.exit(1); }
  if (pw.length > 256) { console.error('256자 이하로 정해 주세요.'); process.exit(1); }
  const again = await askHidden('한 번 더 입력: ');
  if (again !== pw) { console.error('두 번 입력한 비밀번호가 달라요.'); process.exit(1); }
  const hash = await hashPassword(pw);
  const secret = crypto.randomBytes(32).toString('base64url');
  console.log('\nVercel → teacher-care-admin → Settings → Environment Variables (Production·Preview 모두, Sensitive로):\n');
  console.log('ADMIN_PASSWORD_HASH=' + hash);
  console.log('ADMIN_SESSION_SECRET=' + secret);
  console.log('\n넣은 뒤 다시 배포해야 적용돼요. 이 창의 내용은 복사한 뒤 지워 주세요.');
})().catch(e => { console.error(e.message || e); process.exit(1); });
