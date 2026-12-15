// (선택) 운영자 비밀번호 해시·세션 비밀값 만들기(내 컴퓨터에서만 실행해요)
// 기본은 비밀번호 없이 Vercel 계정으로 접속해요. Vercel 로그인 위에 비밀번호를 한 겹 더 두고 싶을 때만 써요
//   node tools/admin-password-hash.js           두 값을 클립보드에만 복사(화면에 표시 안 함)
//   node tools/admin-password-hash.js --print   클립보드를 쓸 수 없을 때만: 화면에 표시
// - 비밀번호는 화면에 보이지 않게 두 번 입력받아요. 원문은 어디에도 저장하거나 출력하지 않아요.
// - 복사된 두 줄을 Vercel 운영자 프로젝트(teacher-care-admin) → Settings → Environment Variables의
//   Key 칸에 그대로 붙여 넣으면 두 변수가 한 번에 채워져요:
//     ADMIN_PASSWORD_HASH   (scrypt 해시 — 비밀번호를 바꿀 때마다 새로 만들어요)
//     ADMIN_SESSION_SECRET  (로그인 쿠키 서명용 임의값 — 바꾸면 모든 로그인이 끝나요)
//   두 변수를 지우고 다시 배포하면 비밀번호 없이 Vercel 계정 방식으로 돌아가요
// - 이 값들을 저장소 파일·채팅·메모에 붙여 넣지 마세요. 저장소는 공개예요.
'use strict';

const crypto = require('crypto');
const path = require('path');
const { spawnSync } = require('child_process');
const { hashPassword } = require(path.join(__dirname, '../admin/api/_lib/auth.js'));

// 운영체제 클립보드에 넣어요(값은 화면·파일·로그에 남지 않아요)
function copyToClipboard(text) {
  const cmds = process.platform === 'win32' ? [['clip', []]]
    : process.platform === 'darwin' ? [['pbcopy', []]]
    : [['wl-copy', []], ['xclip', ['-selection', 'clipboard']], ['xsel', ['--clipboard', '--input']]];
  for (const [cmd, args] of cmds) {
    const r = spawnSync(cmd, args, { input: text, stdio: ['pipe', 'ignore', 'ignore'] });
    if (!r.error && r.status === 0) return true;
  }
  return false;
}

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
  const pw = await askHidden('새 운영자 비밀번호: ');
  if (!pw) { console.error('비밀번호를 적어 주세요.'); process.exit(1); }
  if (pw.length > 256) { console.error('256자 이하로 정해 주세요.'); process.exit(1); }
  const again = await askHidden('한 번 더 입력: ');
  if (again !== pw) { console.error('두 번 입력한 비밀번호가 달라요.'); process.exit(1); }
  const hash = await hashPassword(pw);
  const secret = crypto.randomBytes(32).toString('base64url');
  const block = 'ADMIN_PASSWORD_HASH=' + hash + '\n' + 'ADMIN_SESSION_SECRET=' + secret + '\n';
  const where = 'Vercel → teacher-care-admin → Settings → Environment Variables (Production·Preview 모두, Sensitive로)';
  if (!process.argv.includes('--print') && copyToClipboard(block)) {
    console.log('\n두 값을 클립보드에 복사했어요(화면에는 표시하지 않아요).');
    console.log(where + '의 Key 칸에 붙여 넣고 저장하세요.');
    console.log('저장한 뒤에는 다른 글자를 한 번 복사해 클립보드를 비워 주세요. 넣은 뒤 다시 배포해야 적용돼요.');
    return;
  }
  console.log('\n' + where + ':\n');
  console.log(block);
  console.log('넣은 뒤 다시 배포해야 적용돼요. 이 창의 내용은 복사한 뒤 지워 주세요.');
})().catch(e => { console.error(e.message || e); process.exit(1); });
