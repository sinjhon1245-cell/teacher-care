# 선생님 곁에 — 개발·운영 원칙 (AI 개발 도구 공통)

이 파일은 이 저장소에서 일하는 모든 AI 개발 도구(Claude Code, Codex 등)와 사람이 따르는 원칙이에요.
`CLAUDE.md`는 이 파일을 그대로 불러와요. 원칙을 바꿀 때는 이 파일 하나만 고쳐요.

- 공개 사이트(Production): https://teacher-care.vercel.app/ — Vercel 프로젝트 `teacher-care`(저장소 루트)
- 운영자 화면: https://teacher-care-admin.vercel.app/ — Vercel 프로젝트 `teacher-care-admin`(Root Directory `admin`)
- 저장소: `sinjhon1245-cell/teacher-care`(공개 저장소), Production 브랜치 `main`
- 운영자 화면·공지·통계 안내: `docs/admin-operations.md`. 데이터·출처 규칙: `README.md`

## 1. 개발 흐름 (2026-12-15부터)

```
Explore → Plan → Implement → Test → PR → Merge → Production → Verify
```

- 단계마다 승인을 받거나 Preview에서 멈추지 않아요. Preview는 검증 도구로만 써요(사용자 승인 절차가 아니에요).
- 아래 일은 **기존 서비스 보호·테스트·보안 점검·복구 가능성**을 갖춘 상태에서 스스로 끝까지 진행해요.
  - 일반 기능 추가·개선, UI·UX 수정, 오류 수정, 접근성 개선, 성능 최적화
  - 콘텐츠·공식 자료 업데이트(아래 3절 기준을 지킨 경우)
  - 무료 인프라 설정
  - 커밋·push, PR 생성·병합, Vercel Production 배포, 배포 뒤 실제 서비스 검증
- 일반적인 문제가 생기면 원인을 찾아 고치고 다시 검증해요. **해결되지 않은 중대한 문제가 있으면 Production 배포를 멈추고 보고해요.**

### 반드시 먼저 확인받는 일

- 추가 비용 발생, 유료 요금제 변경(자동 과금·자동 업그레이드가 켜지는 설정 포함)
- 기존 운영 데이터의 삭제 또는 되돌릴 수 없는 변경
- 인증·보안 수준에 중대한 영향을 주는 변경
- 개인정보 수집 범위 확대(새 통계 항목·새 저장 값 포함)
- 기존 서비스의 전면적인 디자인 개편
- 핵심 기능 삭제, 서비스 방향 변경
- 사용자 계정의 민감한 권한 변경
- 테스트 실패나 중대한 문제가 해결되지 않은 상태에서의 배포
- 운영자 공지의 실제 게시(공지 내용은 운영자가 운영자 화면에서 직접 확인·게시해요)

## 2. 기존 공개 서비스 보호

- 디자인(로고·색 #FAF7F1·#1D5C57·Pretendard·카드·버튼 체계), 콘텐츠, 지역별 정보, 대응 절차, 지원 제도, 공유 링크, 업데이트 기능을 유지해요. 요청 없는 화면 변경은 하지 않아요.
- 공유 주소(`region`·`page`·`benefit`·`compare`·`situ`·`type`·`step`)의 형식과 의미를 바꾸지 않아요. 이미 퍼진 링크가 계속 같은 화면을 열어야 해요.
- `data/updates.js`의 공개 기록 id는 지우거나 바꾸지 않아요. 운영자 공지 기능으로 대체하지 않아요.
- 공개 사이트 전체에 접근 제한을 걸지 않아요. 운영자 화면·운영자 API는 공개 사이트와 배포·권한을 분리해요.
- 저장소(Redis)·통계·공지 API가 실패해도 홈·긴급 연락처·모든 화면이 그대로 동작해야 해요(공지·통계만 조용히 빠져요).
- 긴급 연락처·전화번호는 위기 상황에서 쓰여요. 번호를 바꾸면 공식 자료와 다시 대조해요.

## 3. 데이터 정확성·공식 자료 검증 기준 (완화 금지)

자세한 규칙은 `README.md`의 ‘데이터 출처·확인일 규칙’, ‘최신성’, ‘지원 카드의 변경 안내’, `docs/maintenance/information-review-guide.md`를 따라요.

- 근거는 시·도교육청·교육지원청 공식 홈페이지, 공식 시행계획·매뉴얼, 교육청 보도자료, 법령 원문 순. 개인 블로그·카페 글은 근거로 쓰지 않아요.
- 확인하지 못한 값은 만들지 않아요(추측한 URL·번호·금액 금지). 값을 모르면 비워 두고 화면에서 숨겨요. 다른 지역 값을 옮겨 적지 않아요.
- 정보를 새로 확인하거나 고치면 `verifiedAt`을 실제 확인한 날로 바꿔요. 바뀐 내용만 확인했으면 전체 확인일을 올리지 않아요.
- 새 출처는 `sources` 배열 끝에만 추가해요. 링크는 https + 공식 기관 도메인만.
- 감사 문서(`docs/*audit*`)는 그 시점의 기록이라 고쳐 쓰지 않아요.
- 실제 지원 정보가 바뀌지 않은 구조·디자인 정리는 공개 업데이트로 알리지 않아요(`visibility: 'internal'`).

## 4. 개인정보 보호 (완화 금지)

- 검색어 원문, 체크리스트 선택값, 사용자 입력, 학교명, 이름, 이메일, 정확한 위치, IP 원문, 쿠키·기기 식별값을 수집·저장하지 않아요.
- 이용 통계는 날짜별 건수 집계만(`stats.js` → `api/collect.js`). 서버는 정해 둔 목록(`api/_lib/shared/catalog.json`)의 값만 받아요. 전체 URL·쿼리·외부 링크를 분석 도구로 보내지 않아요.
- 5회 미만 항목은 이름을 숨기고 묶어요(운영자 화면·CSV 모두, 비교 기간 값 포함). 조건을 겹친 표(지역 × 항목 등)는 만들지 않아요. 브라우저의 추적 거부(GPC·DNT)를 존중해요.
- 날짜별 집계는 영구 보존해요(2026-12-16 운영자 결정). 지우거나 줄이지 않고, 저장 방식을 바꿀 때는 옮겨 담아요. 월·연 합계는 날짜별 집계에서 계산하고, 여러 날의 방문자를 ‘순 방문자’로 보여 주지 않아요. 없는 과거 값을 만들지 않아요. 만료는 기술용 값(세션·로그인 실패 횟수)에만 둬요.
- 백업 파일(운영 데이터 전체)은 공개 저장소·공개 주소에 올리지 않아요.
- 사용자 기기에 저장하는 값은 `README.md` ‘저장하는 정보’에 적힌 것뿐이에요. 새 값을 저장하거나 서버로 보내려면 먼저 확인받아요(1절).
- 하단 ‘이용 통계 안내’ 문구는 실제로 보내는 값과 같아야 해요.

## 5. 보안

- 비밀값(관리자 비밀번호·해시·세션 서명 키·Redis 토큰·API 토큰)은 Vercel 환경 변수에만 둬요. 저장소(공개)·브라우저 코드·채팅·로그·PR·이슈에 쓰지 않아요.
- 비밀번호처럼 사람이 정하는 값은 운영자가 직접 입력해요(`node tools/admin-password-hash.js`는 값을 화면에 띄우지 않고 클립보드에만 복사해요). AI 도구가 대신 입력하지 않아요.
- 운영자 화면·운영자 API는 서버에서 인증해요(숨은 주소·robots·클라이언트 비교로 보호하지 않아요). 쓰기 요청은 인증·입력 검증·요청 위조 방어를 거치고 응답은 `no-store`예요.
- 운영자 접속은 Vercel 계정 인증이에요(운영자 프로젝트 Deployment Protection ‘All Deployments’, 2026-12-15부터 비밀번호 없음). 서버가 그 보호가 켜져 있는지 직접 확인하고, 확인되지 않으면 운영자 기능을 잠가요. 이 보호를 끄거나 범위를 줄이지 않고, 운영자 배포의 공유 링크·자동화 우회 비밀값(Protection Bypass)을 만들지 않아요. Vercel 팀 구성원 추가는 운영자 권한 추가와 같아요(1절 ‘민감한 권한 변경’).
- 운영자 공지 본문은 제한된 서식만 허용하고 HTML은 글자로 보여요. 링크·삽화는 허용 목록만.
- Redis 키 공간은 Production `tc:prod:`, Preview·로컬 `tc:dev:`로 나눠요. Preview·시험에서 운영 키를 건드리지 않아요.

## 6. 테스트 (병합·배포 전 모두 통과)

```bash
node tools/check-data.js
node tools/check-admin.js
node tools/sync-admin-shared.js --check
node tools/build-catalog.js --check
node tools/build-ops-info.js --check
git diff --check
```

- 화면·스크립트를 바꾸면 브라우저 점검도: `node tools/release-browser-qa.js`, `node tools/notice-browser-qa.js`, 운영센터(대시보드·분석·리포트·정보 관리·데이터 관리·설정)는 `node tools/stats-browser-qa.js`(Playwright).
- 데이터·법령·지역을 바꾸면 해당 `tools/check-*.js`와 `node tools/check-all.js`(공식 링크 포함).
- GitHub CI(`.github/workflows/*.yml`)가 모두 통과해야 병합해요.
- 공용 서버 코드(`api/_lib/shared/`)·`notice.js`·`notice.css`를 고치면 `node tools/sync-admin-shared.js`로 운영자 화면 사본을 맞춰요. 데이터의 화면·항목 id를 바꾸면 `node tools/build-catalog.js`도 실행해요. `data/*.js`·`data/updates.js`·`docs/audit/national-review-status.json`을 바꾸면 `node tools/build-ops-info.js`로 운영센터 ‘정보 관리’ 자료(`admin/ops-info.json`)를 다시 만들어요.

## 7. 릴리스 절차

1. 작업 브랜치에서 커밋 → push → PR(필요하면 Draft로 시작해 검증 후 Ready).
2. 한 번의 배포 = squash 병합 PR 하나 = asset version 한 번(`index.html`의 `asset-version`과 모든 `?v=`를 그날 값 `YYYYMMDD-n`으로).
3. 공개할 지원 정보 변경이 있으면 실제 배포일 날짜로 `data/updates.js`에 공개 기록 한 건만 추가하고, `tools/release-browser-qa.js`가 고정한 최신 id를 함께 바꿔요. 기능·디자인 변경만 있으면 공개 기록을 추가하지 않아요.
4. 병합 전 PR HEAD와 `main` SHA를 확인하고 `gh pr merge --squash --match-head-commit <sha>`로 병합해요.
5. 병합 뒤 Vercel Production 배포의 커밋과 실제 사이트의 `asset-version`을 확인하고, 실제 서비스에서 바뀐 기능을 검증해요(운영자 화면을 바꿨으면 운영자 사이트도).
6. 되돌리기: Vercel Instant Rollback(Hobby는 직전 배포로만) + `git revert` PR(새 asset version).

## 8. Git·배포 규칙

- 커밋 작성자: `sinjhon1245-cell <233394593+sinjhon1245-cell@users.noreply.github.com>`(저장소 로컬 설정, `--global`은 건드리지 않아요).
- force push·`reset --hard`·rebase 금지. 여러 작업 공간이 stash를 함께 쓰므로 이름 없는 `git stash`/`stash pop` 금지.
- Production은 Vercel뿐이에요. Netlify(`icnteachercare`)와 GitHub Pages는 운영하지 않아요(다시 켜지 않아요).
- 커밋 메시지 형식: `type: 요약`(feat·fix·data·copy·build·docs 등).
