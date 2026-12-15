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
    admin/api/auth.js · notices.js · stats.js             로그인·공지 쓰기·통계 읽기(로그인 필요)
    admin/vercel.json                                      CSP·캐시 금지·검색 제외·액자 금지 머리글

저장소(데이터): Upstash Redis(Vercel Marketplace, 무료 플랜) — 두 프로젝트가 같은 DB를 써요
  tc:prod:…  Vercel Production 배포에서만      tc:dev:…  Preview 배포·로컬(검토용, 운영과 분리)
```

- 공용 서버 코드(`api/_lib/shared/`)와 미리보기 파일은 원본이 저장소 루트 쪽에 있고, `node tools/sync-admin-shared.js`가 `admin/`으로 복사해요. CI가 `--check`로 어긋남을 막아요.
- 함수 수: 공개 2개 + 운영자 3개(Hobby 한도 12개 안).

## 2. 운영자 화면 주소·인증

- 주소: `https://teacher-care-admin.vercel.app/` — 공개 사이트 어디에서도 연결하지 않고, `noindex`·`robots` 제외를 걸었어요. 숨은 주소는 보호 수단이 아니에요.
- 운영자 화면에 들어가려면 **두 겹**을 모두 통과해야 해요.
- **1겹(Vercel): 배포 보호(Vercel Authentication, 범위 ‘모든 배포’ `all`)**
  - 운영자 프로젝트는 Production 주소를 포함한 모든 주소가 Vercel 로그인을 요구해요. 팀 JinJin의 구성원은 소유자 1명뿐이라 이 계정만 통과해요.
  - 공개 프로젝트(`teacher-care`)는 그대로 `all_except_custom_domains`예요(대표 주소는 누구나, Preview는 Vercel 로그인).
  - 이 보호를 끄거나 범위를 줄이지 마세요(AGENTS.md 1절: 보안 수준 변경은 사전 확인).
- **2겹(서버): 운영자 비밀번호 로그인**
  - 비밀번호는 scrypt 해시(`ADMIN_PASSWORD_HASH`)로만 서버 환경 변수에 두고, 원문은 어디에도 저장하지 않아요.
  - 로그인하면 서명한 쿠키 `__Host-tc_admin`(HttpOnly·Secure·SameSite=Strict, 12시간)을 줘요. 서명 키는 `ADMIN_SESSION_SECRET`.
  - 모든 운영자 API가 서버에서 쿠키를 확인해요(화면 숨기기·클라이언트 비교가 아니에요). 바꾸는 요청은 같은 주소(Origin)·전용 머리글(`X-TC-Admin`)·`Sec-Fetch-Site`·JSON 형식까지 확인해요.
  - 같은 접속 출처에서 15분에 5번 틀리면 잠시 막고, 전체 실패가 한 시간 50번을 넘어도 막아요.
  - ‘모든 기기에서 로그아웃’은 세션 버전을 올려 이전 쿠키를 모두 무효로 만들어요.
  - 응답은 `no-store`·`noindex`·`X-Frame-Options: DENY`, 화면은 CSP(`script-src 'self'`)로 외부 스크립트를 막아요.

### 비밀번호 바꾸기

1. 내 컴퓨터 저장소 폴더에서 `node tools/admin-password-hash.js` → 새 비밀번호를 두 번 입력(화면에 안 보여요).
2. 두 값이 **클립보드에만** 복사돼요(화면·파일·로그에 남지 않아요).
3. Vercel → `teacher-care-admin` → Settings → Environment Variables에서 기존 `ADMIN_PASSWORD_HASH`·`ADMIN_SESSION_SECRET`을 지우고, Key 칸에 붙여 넣어 두 변수를 다시 만들어요(Production·Preview, Sensitive).
4. Deployments → 최신 Production 배포 → Redeploy. 기존 로그인은 모두 끝나요.

## 3. 설정 상태와 처음 설정 순서

| 항목 | 값 |
| --- | --- |
| 공개 프로젝트 | `teacher-care` (Root Directory: 저장소 루트, 저장소 루트 `.vercelignore`가 `/admin`을 뺌) |
| 운영자 프로젝트 | `teacher-care-admin` (Root Directory: `admin`, `admin/.vercelignore` 사용, Production 브랜치 `main`) |
| 저장소 | Upstash Redis(Vercel Marketplace, Free 플랜) — 두 프로젝트에 같은 DB 연결(Production·Preview) |
| 운영자 환경 변수 | `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`(Sensitive), 저장소 연결이 넣는 `KV_REST_API_URL`·`KV_REST_API_TOKEN` 등 |

- **`.vercelignore` 주의:** Vercel은 Root Directory 안에 `.vercelignore`가 없으면 **저장소 루트의 파일을 써요.** 그래서 `admin/.vercelignore`를 지우면 운영자 배포에서 `admin/`이 통째로 빠져 모든 주소가 404가 돼요(2026-12-15 첫 배포에서 확인). 두 파일 모두 지우지 마세요.
- 예전 Upstash DB `upstash-kv-crimson-pocket`은 쓰이지 않은 채 보관(archived)됐어요(사이트 코드가 이 DB를 쓴 적이 없어 옮길 데이터가 없어요). 지우지 않고 그대로 두고, 새 무료 DB를 연결했어요.

처음부터 다시 만들 때의 순서
1. Vercel → Storage → Create Database → Upstash for Redis → **Free** 플랜(자동 업그레이드·Prod Pack 끄기) → `teacher-care`·`teacher-care-admin`에 연결(Production·Preview).
2. 운영자 프로젝트: 같은 GitHub 저장소 → 이름 `teacher-care-admin`, Root Directory `admin`, Framework `Other`, 빌드 명령 없음 → Deployment Protection의 Vercel Authentication을 ‘All Deployments’로.
3. 위 ‘비밀번호 바꾸기’ 1~3으로 환경 변수를 넣고 다시 배포.
4. 운영자 주소 → Vercel 로그인 → 운영자 비밀번호 로그인 → 설정 화면에서 ‘저장소 연결됨’·‘공개 공지 API 응답함’ 확인.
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

운영자 화면을 처음 열면 「선생님도 힘들 수 있습니다.」가 **임시 저장** 상태로 한 번 준비돼요(편지형·찻잔 삽화·서명 ‘선생님 곁에, 진진쌤 드림.’, 우선순위 9, 기간 끝난 뒤 목록에 남김).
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
| 저장 용량 | 하루 해시 1개(수백 필드) × 400일 + 공지 | 256MB |

- 하루 방문 300회 ≈ 월 10~17만 명령, 1,000회 ≈ 월 30~36만 명령으로 무료 한도 안이에요. 하루 1,300회를 넘게 꾸준히 오면 한도에 가까워져요.
- 한도를 넘으면(무료 플랜은 과금 없이 제한될 수 있음 — Upstash 정책 확인 필요) 통계가 덜 쌓이고 공지가 잠시 안 보일 수 있지만, 공개 사이트의 안내·연락처는 그대로예요. 그때는 통계 표본 수집이나 유료 전환 중 하나를 골라 승인받아 진행해요.

## 8. 로컬 확인·점검

```bash
node tools/dev-server.js          # 공개 http://localhost:4300 · 운영자 http://localhost:4310 (메모리 저장소)
                                  # 로컬 비밀번호: local-dev-only (TC_DEV_ADMIN_PASSWORD로 바꿀 수 있어요)
                                  # 장애 시험: http://localhost:4300/__dev/store?mode=down → ?mode=memory
node tools/check-admin.js         # 공지·인증·통계 API 점검 20개(메모리 저장소)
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

## 10. 배포·승인 체크리스트

운영자 승인이 필요한 일: Upstash DB 되살리기·연결, `teacher-care-admin` 프로젝트 만들기·환경 변수, 배포 보호 범위, `main` 병합(Production 배포), 첫 공지 실제 게시.

1. Draft PR의 Preview에서 공개 사이트 회귀 확인(지역 선택·홈·메뉴·공유 주소·모바일), `/admin/index.html` 404 확인.
2. 저장소·운영자 프로젝트 준비(3절) → 운영자 Preview에서 로그인·공지 저장·미리보기 확인(`tc:dev` 공간이라 운영 데이터와 섞이지 않아요).
3. 배포일에 asset version(`index.html`)을 그날 값으로, 공개 `data/updates.js` 항목과 `tools/release-browser-qa.js`의 최신 id를 함께 맞춰요(공개 내역에 넣을지는 운영자가 정해요).
4. 승인 후 squash 병합 → Vercel Production 배포·커밋·asset version 확인 → 운영자 화면 설정에서 ‘공개 공지 API 응답함’ 확인.
5. 첫 공지 게시 기간을 정해 게시(승인 후) → 공개 사이트에서 홈 진입 시 한 번 뜨는지 확인.
