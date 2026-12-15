# 운영자 화면(대시보드·공지 관리) 안내

공개 사이트 ‘선생님 곁에’는 그대로 두고, 운영자만 쓰는 화면을 **별도 Vercel 프로젝트**로 더했어요.
공지는 운영자 화면에서 쓰고 게시하며, 코드 수정이나 재배포 없이 1분 안에 공개 사이트에 반영돼요.

- 기준 시각은 모두 **한국 시간(KST, UTC+9)** 이에요(운영자 컴퓨터의 시간대와 상관없어요).
- 운영 화면에는 서버가 실제로 집계한 값만 보여요. 수집 전 날짜는 0이 아니라 ‘데이터 없음’이에요.

## 1. 구조

```
저장소 하나 (sinjhon1245-cell/teacher-care)
├─ 공개 사이트 — Vercel 프로젝트 teacher-care (Root Directory: 저장소 루트)
│   index.html · app.js · style.css · data/…            기존 그대로
│   notice.js · notice.css                               공지 팝업·하단 ‘공지사항’ (새 파일)
│   stats.js                                             집계 통계 보내기 (새 파일)
│   api/notices.js   GET  지금 공개할 공지(공개용 칸만)    서버 함수
│   api/collect.js   POST 집계 건수 +1                    서버 함수
│   .vercelignore    /admin 은 공개 사이트에 올리지 않음
└─ 운영자 화면 — Vercel 프로젝트 teacher-care-admin (Root Directory: admin)
    admin/index.html · admin.js · admin.css               대시보드·이용 분석·공지 관리·설정
    admin/preview.html · preview.js · preview/notice.*    공지 미리보기(공개 사이트와 같은 파일의 복사본)
    admin/api/auth.js · notices.js · stats.js             접속 상태·공지 쓰기·통계 읽기(Vercel 로그인 + 보호 확인)
    admin/vercel.json                                      CSP·캐시 금지·검색 제외·액자 금지 머리글

저장소(데이터): Upstash Redis(Vercel Marketplace, 무료 플랜) — 두 프로젝트가 같은 DB를 써요
  tc:prod:…  Vercel Production 배포에서만      tc:dev:…  Preview 배포·로컬(검토용, 운영과 분리)
```

- 공용 서버 코드(`api/_lib/shared/`)와 미리보기 파일은 원본이 저장소 루트 쪽에 있고, `node tools/sync-admin-shared.js`가 `admin/`으로 복사해요. CI가 `--check`로 어긋남을 막아요.
- 함수 수: 공개 2개 + 운영자 3개(Hobby 한도 12개 안).

## 2. 운영자 화면 주소·접속

- 주소: `https://teacher-care-admin.vercel.app/` — 공개 사이트 어디에서도 연결하지 않고, `noindex`·`robots` 제외를 걸었어요. 숨은 주소는 보호 수단이 아니에요.
- **접속 방법(기본): Vercel 계정 인증만 — 별도 비밀번호 없음.** vercel.com에 로그인된 브라우저에서 주소를 열면 바로 들어와요. 로그인돼 있지 않으면 Vercel 로그인 화면으로 넘어가요.
- **보호 장치**
  - **Vercel 배포 보호(Vercel Authentication, 범위 ‘All Deployments’ `all`)**: Production 주소를 포함한 운영자 프로젝트의 모든 주소·API가, 요청이 함수에 닿기 전에 Vercel 로그인과 팀 구성원 여부를 확인받아요. 팀 JinJin의 구성원은 소유자 1명뿐이라 이 계정만 들어와요. Hobby(무료) 요금제에서 동작하는 것을 확인했어요(2026-12-15).
  - **서버의 보호 확인(잠금 장치)**: 운영자 API는 요청이 들어온 주소의 정적 파일을 로그인 정보 없이 직접 열어 봐서, Vercel 로그인으로 넘어가는지(401 또는 `vercel.com/sso-api`로 이동) 확인해요. 보호가 꺼졌거나 확인되지 않으면 모든 운영자 기능을 잠가요(503, 화면에는 잠금 안내). 결과는 함수 인스턴스마다 5분(실패는 15초) 기억해요.
  - **요청 위조 방어**: 바꾸는 요청은 같은 주소(Origin)·전용 머리글(`X-TC-Admin`)·`Sec-Fetch-Site`·JSON 형식까지 확인해요.
  - 응답은 `no-store`·`noindex`·`X-Frame-Options: DENY`, 화면은 CSP(`script-src 'self'`)로 외부 스크립트를 막아요.
- **지킬 것**
  - Deployment Protection을 끄거나 범위를 줄이지 마세요(줄이면 운영자 기능이 잠겨요). 공개 프로젝트(`teacher-care`)는 그대로 `all_except_custom_domains`예요(대표 주소는 누구나, Preview는 Vercel 로그인).
  - Vercel 팀에 사람을 추가하면 그 사람도 운영자 화면에 들어와요.
  - 운영자 배포의 공유 링크(Share)·자동화 우회 비밀값(Protection Bypass for Automation)을 만들지 마세요. 그 링크·값을 가진 사람은 Vercel 로그인 없이 들어올 수 있어요.

### (선택) 비밀번호를 한 겹 더 두기

기본은 비밀번호가 없어요. Vercel 로그인 위에 비밀번호를 더 두고 싶을 때만:

1. 내 컴퓨터 저장소 폴더에서 `node tools/admin-password-hash.js` → 비밀번호를 두 번 입력(길이 제한 없음, 화면에 안 보여요). 두 값이 **클립보드에만** 복사돼요.
2. Vercel → `teacher-care-admin` → Settings → Environment Variables의 Key 칸에 붙여 넣어 `ADMIN_PASSWORD_HASH`·`ADMIN_SESSION_SECRET`을 만들어요(Production·Preview, Sensitive).
3. Deployments → 최신 Production 배포 → Redeploy. 이때부터는 비밀번호 로그인만 받아요(로그인 90일 유지, 같은 접속 출처 15분 5회·전체 1시간 50회 실패 시 잠시 막음, ‘모든 기기에서 로그아웃’ 가능).
4. 다시 비밀번호 없이 쓰려면 두 변수를 지우고 Redeploy해요. `ADMIN_PASSWORD_HASH`가 있는데 값이 잘못되면 Vercel 방식으로 넘어가지 않고 막아요.

## 3. 설정 상태와 처음 설정 순서

| 항목 | 값 |
| --- | --- |
| 공개 프로젝트 | `teacher-care` (Root Directory: 저장소 루트, 저장소 루트 `.vercelignore`가 `/admin`을 뺌) |
| 운영자 프로젝트 | `teacher-care-admin` (Root Directory: `admin`, `admin/.vercelignore` 사용, Production 브랜치 `main`) |
| 저장소 | Upstash Redis `teacher-care-redis`(Vercel Marketplace, Free 플랜, 지역 iad1, 자동 업그레이드·Prod Pack 꺼짐) — 두 프로젝트에 같은 DB 연결(Production·Preview) |
| 운영자 접속 | Vercel Authentication ‘All Deployments’(비밀번호 없음, 2절) |
| 운영자 환경 변수 | 저장소 연결이 넣는 `KV_REST_API_URL`·`KV_REST_API_TOKEN`·`KV_REST_API_READ_ONLY_TOKEN` 등만. 선택한 경우에만 `ADMIN_PASSWORD_HASH`·`ADMIN_SESSION_SECRET` |

- **`.vercelignore` 주의:** Vercel은 Root Directory 안에 `.vercelignore`가 없으면 **저장소 루트의 파일을 써요.** 그래서 `admin/.vercelignore`를 지우면 운영자 배포에서 `admin/`이 통째로 빠져 모든 주소가 404가 돼요(2026-12-15 첫 배포에서 확인). 두 파일 모두 지우지 마세요.
- 예전 Upstash DB `upstash-kv-crimson-pocket`은 쓰이지 않은 채 보관(archived)됐어요(사이트 코드가 이 DB를 쓴 적이 없어 옮길 데이터가 없어요). DB는 지우지 않고 그대로 두고, `teacher-care` 프로젝트와의 연결만 풀어(같은 이름의 환경 변수가 겹치지 않게) 새 무료 DB `teacher-care-redis`를 연결했어요(2026-12-15).
- **Upstash 무료 DB는 요청이 약 30일 없으면 보관·삭제돼요**(15일째 경고 메일). 공개 사이트가 매일 통계·공지를 읽고 쓰므로 운영 중에는 해당하지 않지만, 사이트를 오래 멈추면 다시 생길 수 있어요.

처음부터 다시 만들 때의 순서
1. Vercel → Storage → Create Database → Upstash for Redis → **Free** 플랜(자동 업그레이드·Prod Pack 끄기) → `teacher-care`·`teacher-care-admin`에 연결(Production·Preview).
2. 운영자 프로젝트: 같은 GitHub 저장소 → 이름 `teacher-care-admin`, Root Directory `admin`, Framework `Other`, 빌드 명령 없음 → Deployment Protection의 Vercel Authentication을 ‘All Deployments’로.
3. 다시 배포 → 운영자 주소를 Vercel에 로그인된 브라우저로 열기 → 설정 화면에서 ‘보호 확인: 켜져 있음’·‘저장소 연결됨’·‘공개 공지 API 응답함’ 확인.
4. 로그인하지 않은 상태(시크릿 창)로 운영자 주소와 `/api/notices`를 열어 Vercel 로그인 화면으로 넘어가는지 확인.
5. 공개 사이트에서 `/admin/index.html`·`/api/auth`가 404인지 확인.

## 4. 공지 쓰기·수정·예약·게시·종료

운영자 화면 → **공지 관리**.

| 하고 싶은 일 | 방법 |
| --- | --- |
| 새 공지 쓰기 | ‘새 공지 쓰기’ → 제목·본문 → ‘임시 저장’(공개 안 됨) |
| 바로 게시 | 게시 시작을 비우고 ‘게시하기’ → 확인 창 → 1분 안에 공개 |
| 예약 게시 | 게시 시작에 미래 시각(KST) → ‘예약 게시’. 그 시각부터(최대 1분 늦게) 공개. 예약용 스케줄러 없이 요청 시각으로 판정해요 |
| 기간 정하기 | 게시 종료(KST). 비우면 직접 종료할 때까지. ‘목록에 남겨 두기’를 켜면 기간이 끝나도 하단 ‘공지사항’에서 계속 읽을 수 있어요(자동 팝업은 멈춤) |
| 게시 중 고치기 | 고친 뒤 ‘저장’ → 1분 안에 반영. 같은 공지(id)라서 이미 닫은 분께 다시 뜨지 않아요 |
| 다시 보여 주기 | ‘복제’로 새 공지를 만들어 게시(새 id라 다시 떠요) |
| 잠시 내리기 | ‘게시 중지’ → 나중에 ‘다시 게시’ |
| 끝내기 | ‘종료’ → 공개 사이트와 하단 목록에서 빠져요(다시 게시 가능) |
| 지우기 | ‘보관’(기본 삭제, 보관함에서 되돌리기 가능) → 보관함에서 ‘영구 삭제’(되돌릴 수 없음) |

- 본문 서식: 빈 줄 = 문단, `**굵게**`, 문단 앞 `> ` = 옅은 청록 강조 상자. 그 밖의 HTML·스크립트는 글자 그대로 보여요.
- 링크 버튼: 사이트 안 공유 주소(`?page=care` 등) 또는 허용한 https 주소(go.kr·or.kr·re.kr·ac.kr·학교 주소·blog.naver.com·forms.gle·docs.google.com)만.
- 삽화: 사이트에 들어 있는 파일만 골라요(지금은 ‘찻잔과 새싹’). 임의 주소의 그림은 넣을 수 없어요.
- 미리보기: 오른쪽(좁은 화면은 아래)에서 PC·모바일, ‘첫 화면 팝업’·‘공지사항에서 열기’를 바꿔 볼 수 있어요. 공개 사이트와 같은 `notice.js`·`notice.css`로 그려요.
- 공지마다 ‘변경 이력’(작성·수정·게시·중지·종료·보관, 최근 100건)이 남아요.
- 두 창에서 같은 공지를 고치면 나중 저장은 막고 ‘새로 불러오기’를 안내해요.

### 첫 공지: 제작자의 편지

운영자 화면을 처음 열면 「선생님도 힘들 수 있습니다.」가 **임시 저장** 상태로 한 번 준비돼요(편지형·찻잔 삽화·두 줄 서명 ‘선생님의 곁에. / 진진쌤 드림.’, 우선순위 9, 기간 끝난 뒤 목록에 남김).
게시 기간을 정하고 ‘게시하기’를 누르기 전에는 공개되지 않아요. 공개 후에는 하단 ‘공지사항’에서 ‘제작자의 편지’ 표시와 함께 언제든 다시 읽을 수 있어요.

## 5. 공개 사이트에서 공지가 뜨는 규칙

- 지역 선택 첫 화면에서는 띄우지 않아요. 지역을 고른 뒤(또는 저장된 지역·공통 화면으로) **이번 접속에서 처음 본 화면이 홈일 때 한 번**, 공지 **하나만** 띄워요.
- 세부 화면 공유 주소(`?page=…`)로 들어온 접속, 메뉴 이동·다시 그리기·뒤로가기·지역 변경·같은 탭 새로고침에서는 다시 띄우지 않아요.
- 여러 팝업 공지가 게시 중이면 우선순위가 높은 것, 같으면 최근에 게시를 시작한 것. 나머지는 하단 ‘공지사항’(최대 6개)에서 읽어요.
- ×·Esc·‘7일간 보지 않기’ = 이 기기에서 7일 숨김. ‘이 공지 다시 보지 않기’를 고르고 닫으면 계속 숨김. 공지 id별로 이 기기(localStorage `teacher-care-notice-hidden-v1`)에만 저장해요.
- 하단 ‘공지사항’에서 읽는 것은 숨김 설정을 바꾸지 않아요.
- 공지 API가 느리거나 실패해도 홈·긴급 연락처·다른 화면은 그대로예요(공지만 안 보여요). 홈에 들어온 뒤 12초 안에 공지를 받았을 때만 자동으로 띄워요.

## 6. 이용 통계

### 수집 방식(개인정보 최소화)

Vercel Web Analytics는 이 프로젝트에서 꺼져 있었고(과거 기록 없음), 주소의 `?page=…·?benefit=…` 같은 세부 화면을 나누려면 별도 처리가 필요하며, 조회 API는 높은 권한의 Vercel 토큰이 필요해요(사용자 정의 이벤트는 Pro 요금제). 그래서 **사이트가 직접 건수만 세는 방식(1st-party 집계)** 으로 만들었어요.

| 보내는 값 | 예 | 저장 형태 |
| --- | --- | --- |
| 본 화면 + 고른 지역 | `care`, `seoul` | 날짜별 `pv\|care\|seoul` +1 |
| 펼친 항목(제도·비교표·상황·지원 유형·대응 단계) | `benefit`, `special-leave` | 날짜별 `it\|benefit\|special-leave` +1 |
| 방문(탭 세션 시작) + 기기 종류 + 유입 경로 범주 | `mobile`, `kakao` | 날짜별 `ss\|mobile\|kakao` +1 |
| 오늘 첫 방문 여부(기기에 날짜만 남김) | — | 날짜별 `uv\|mobile` +1 |

- 서버는 미리 정한 목록(화면 6·지역 17·항목 63, `api/_lib/shared/catalog.json`)에 있는 값만 받아요. 그 밖의 값·긴 요청·다른 사이트·로봇은 세지 않아요.
- **모으지 않아요:** IP·쿠키·기기 식별값·이름·학교·연락처·검색어·체크 내용·입력 내용·전체 주소·이전 페이지 주소·접속 위치.
- 브라우저의 추적 거부(GPC·DNT)를 켜면 보내지 않아요. 날짜별 기록은 400일 뒤 자동 삭제.
- 공개 사이트 하단 ‘이용 통계 안내’에 같은 내용을 적어 두었어요.
- 운영자 화면에서 항목·지역별 순위는 **5회 미만이면 이름을 숨기고** ‘5회 미만 n개’로 묶어요.

### 지표 기준

| 지표 | 뜻 |
| --- | --- |
| 방문자 | 그날(KST) 처음 사이트를 연 기기 수 |
| 7일·30일 방문자 | **일별 방문자 합계**(같은 기기가 이틀 오면 2). 기간 전체의 중복 없는 방문자 수가 아니에요 |
| 방문 | 탭에서 사이트를 연 횟수(같은 탭 새로고침은 다시 안 셈) |
| 화면 조회 | 6개 화면(지역 선택 첫 화면 포함)을 본 횟수 |
| 항목 조회 | 제도·비교표·상황·지원 유형·대응 단계를 펼친 횟수 |
| 선택한 지역 | 사이트에서 고른 교육청(접속 위치 아님) |

- **수집 시작일:** 이 기능이 공개 사이트에 배포된 뒤 첫 방문 날짜(설정·대시보드에 표시). 그 전은 ‘데이터 없음’.
- **지원하지 않음(미지원):** 기간 전체의 순 방문자, 수집 시작 전 기간, 체류 시간·이탈률·이용 경로, 실제 접속 위치, 검색어·체크·입력 내용, 외부 링크·전화 버튼 클릭(필요하면 같은 방식으로 건수만 추가 가능), 5회 미만 항목 이름.
- CSV: 이용 분석 → ‘일별 CSV’·‘항목별 CSV’(엑셀용 BOM 포함).

## 7. 비용·무료 한도

새 유료 서비스·요금제 변경은 없어요. 모두 기존 무료 범위를 써요.

| 항목 | 쓰는 양(추정) | 무료 한도 |
| --- | --- | --- |
| Upstash Redis 명령 | 방문 1회 ≈ 7~10개(세션 3~4 + 화면·항목 조회마다 1). 공지 읽기는 CDN이 30초 보관해 지역 CDN마다 30초에 최대 1개 | 월 50만 개(무료 플랜) |
| Vercel 함수 호출 | 방문 1회 ≈ 5~8회(통계) + 공지 읽기(CDN 보관 덕분에 적음) | Hobby 포함량 안(정확한 수치는 Vercel 요금 페이지에서 확인) |
| 저장 용량 | 하루 해시 1개(수백 필드) × 400일 + 공지 | 250MB |
| 운영자 보호 확인 | 운영자 API를 쓸 때 함수 인스턴스마다 5분에 1번 정적 파일 요청(함수 호출 아님) | 영향 거의 없음 |

- 하루 방문 300회 ≈ 월 10~17만 명령, 1,000회 ≈ 월 30~36만 명령으로 무료 한도 안이에요. 하루 1,300회를 넘게 꾸준히 오면 한도에 가까워져요.
- **한도를 넘으면**: Upstash 무료 플랜은 넘는 명령을 오류(`ERR max requests limit exceeded`)로 거절하고, 초당 한도(1만)는 잠시 늦춰 처리해요. 결제 수단을 넣고 직접 업그레이드하기 전에는 요금이 생기지 않아요(이 DB는 결제 수단 없음·자동 업그레이드 꺼짐). 이때 공개 사이트는 공지만 조용히 빠지고 통계가 덜 쌓일 뿐, 안내·연락처·모든 화면은 그대로예요(저장소 장애 시험으로 확인: `check-admin.js`, `notice-browser-qa.js`). 한도에 가까워지면 통계 표본 수집이나 유료 전환 중 하나를 골라 승인받아 진행해요.
- 근거: Upstash 문서(요금·FAQ·max requests limit), Vercel Storage의 플랜 표시(Free: 월 50만 명령·초당 1만·250MB, 결제 수단 불필요). 2026-12-15 확인.

## 8. 로컬 확인·점검

```bash
node tools/dev-server.js          # 공개 http://localhost:4300 · 운영자 http://localhost:4310 (메모리 저장소)
                                  # 로컬은 Vercel 보호가 없어 비밀번호 방식: local-dev-only (TC_DEV_ADMIN_PASSWORD로 바꿀 수 있어요)
                                  # 장애 시험: http://localhost:4300/__dev/store?mode=down → ?mode=memory
node tools/check-admin.js         # 공지·인증(Vercel 방식·비밀번호 방식)·통계 API 점검 25개(메모리 저장소)
node tools/notice-browser-qa.js   # 팝업 규칙·운영자 화면 브라우저 점검 21개(Playwright 필요, QA_SCREEN_DIR로 캡처)
node tools/sync-admin-shared.js   # 공용 파일을 admin/으로 복사(--check: 어긋나면 실패)
node tools/build-catalog.js       # 데이터의 화면·항목 목록으로 catalog.json 갱신(--check)
```

데이터(제도·상황 등)를 더하거나 id를 바꾸면 `node tools/build-catalog.js` → `node tools/sync-admin-shared.js`를 함께 실행해요(통계가 새 항목을 받도록).

## 9. 삽화 규격·제작 프롬프트

지금 들어 있는 삽화는 직접 그린 SVG 하나예요(외부 생성 이미지 없음).

| 파일 | 용도 | 규격 |
| --- | --- | --- |
| `assets/notice/tea.svg` | 제작자의 편지·따뜻한 안내 공지의 머리 삽화 | 96×72(4:3) SVG, 투명 바탕, 사이트 색(#1D5C57 선, #F3EDE3·#F7E8D8 면) |

새 삽화를 더할 때
- 비율 4:3, 화면 표시 96×72px. SVG를 우선하고, 래스터라면 384×288px(4배) 투명 PNG 또는 WebP, 30KB 이하.
- 글자·로고·사람 얼굴을 넣지 않아요. 선 두께는 표시 크기 기준 2px 안팎, 색은 아래 팔레트 안에서만.
- `assets/notice/`에 넣고 `notice.js`의 `NOTICE_IMAGES`와 `api/_lib/shared/notice-shared.js`의 `IMAGES`, 운영자 화면 선택지(`admin/admin.js`)에 함께 등록 → `node tools/sync-admin-shared.js` → 배포.

이미지 생성 프롬프트(필요할 때만; 생성 결과는 색·선 두께를 위 규격에 맞춰 손봐요)

- 찻잔(지금 SVG를 래스터로 바꿀 때): *Minimal flat line illustration of a warm cup of tea on a saucer with gentle steam and a tiny sprout in a small pot beside it, sitting on a soft beige circle. Deep teal (#1D5C57) 2px outlines, warm beige (#F3EDE3) and soft peach (#F7E8D8) fills only. Calm, friendly, quiet mood for a Korean public-service website for teachers. No text, no people, no logo, transparent background, 4:3, centered, generous padding.*
- 책과 새싹: *Minimal flat line illustration of an open book with a small green sprout growing from its pages, deep teal (#1D5C57) 2px outlines, beige (#F3EDE3) and soft mint (#E6F0EC) fills, transparent background, 4:3, no text, no people, calm and hopeful.*
- 햇살 드는 책상: *Minimal flat line illustration of a tidy teacher's desk by a window with soft morning light, a mug and a notebook, deep teal (#1D5C57) 2px outlines, warm beige (#F3EDE3) and pale peach (#F7E8D8) fills, transparent background, 4:3, no text, no people, gentle and restful.*

## 10. 배포 체크리스트

개발 흐름과 먼저 확인받는 일은 `AGENTS.md` 1절을 따라요. 운영자 공지의 실제 게시는 운영자가 직접 해요.

1. PR의 Preview에서 공개 사이트 회귀 확인(지역 선택·홈·메뉴·공유 주소·모바일), `/admin/index.html`·`/api/auth` 404 확인.
2. 운영자 Preview(`tc:dev` 공간이라 운영 데이터와 섞이지 않아요)에서 공지 저장·미리보기·예약·게시·수정·종료와 공개 Preview의 팝업·통계를 확인하고, 시험 공지는 보관 → 영구 삭제로 정리해요.
3. 배포일에 asset version(`index.html`)을 그날 값으로. 공개 지원 정보가 바뀌었을 때만 `data/updates.js` 항목과 `tools/release-browser-qa.js`의 최신 id를 함께 맞춰요.
4. CI 통과 → squash 병합 → 두 프로젝트의 Production 배포 커밋·asset version 확인 → 운영자 화면 설정에서 ‘보호 확인: 켜져 있음’·‘저장소 연결됨’·‘공개 공지 API 응답함’·저장 공간 ‘운영’ 확인. 운영(`tc:prod`)에서는 시험 공지·시험 방문을 만들지 않아요.
5. 첫 공지(제작자의 편지)는 운영자가 직접 내용을 고친 뒤 게시해요 → 공개 사이트에서 지역을 고른 뒤 홈에 들어갈 때 한 번 뜨는지 확인.
