# 프로젝트 현황(인수인계용)

새 작업을 시작하기 전에 먼저 읽는 한 장짜리 현황이에요. 개발·운영 원칙은 `AGENTS.md`, 운영자 화면 사용법·저장 구조·비용은 `docs/admin-operations.md`에 있어요(여기서는 반복하지 않아요). 값이 바뀌면 이 문서의 해당 줄을 고치고 날짜를 적어요.

마지막 확인: 2026-12-16(KST)

## 지금 실제로 운영 중인 것

| 항목 | 값 | 확인 방법 |
| --- | --- | --- |
| 공개 홈페이지 | https://teacher-care.vercel.app/ | 페이지의 `asset-version` |
| 운영자 화면 | https://teacher-care-admin.vercel.app/ (Vercel 계정 인증 ‘All Deployments’) | 로그인 없이 열면 Vercel 로그인으로 넘어가요 |
| Production 코드 | `main` `1cbcd3f`(PR #58 squash 병합: #57 영구 보존·백업/복원 + 운영센터 v2.0, 2026-12-16) — 두 Vercel 프로젝트 모두. 그 전 배포는 `d205253`(#56) | Vercel → Deployments |
| asset version | `20261216-2` | 공개 홈페이지 `<meta name="asset-version">` |
| 저장소 | Upstash Redis `teacher-care-redis`(무료), 키 공간 `tc:prod:`/`tc:dev:` | 운영자 화면 → 운영 설정 |
| 게시 중인 공지 | 제작자의 편지(`n-20261215-56710d`, rev 5) | 운영자 화면 → 공지 관리 |

## 배포 뒤 남은 운영 작업

- **운영 저장소 만료 풀기: 완료(2026-12-16 17:48 KST, 운영자 승인).** 1차 백업(17:46) → ‘만료 시간 풀기’(살펴본 키 9개 · 푼 것 2개: `st:20261215`·`st:20261216`) → 만료가 남은 기록 ‘없음’, 누적 기록 그대로(일별 방문자 합계 10 · 방문 12 · 화면 조회 40 · 항목 조회 14) → 2차 백업. 백업 파일은 운영자 기기에만 있어요.
- 옛 배포로 되돌리면(Instant Rollback) 그날 해시에 만료가 다시 걸려요. 새 배포로 돌아온 뒤 보존 점검으로 다시 확인해요.

## 운영자 승인이 필요한 남은 일

운영자 대시보드 v1.1(상세 이용 분석 형식 2 + 자동 백업)은 개발 브랜치 `claude/auto-backup-events`에 구현·검증돼 있고, 운영에서는 꺼져 있어요. 아래는 최종 검증 보고 뒤 운영자 승인으로 진행해요.

1. 비공개 Vercel Blob 저장소 만들기·운영자 프로젝트에 연결(새 외부 저장소, Hobby 무료) — `docs/admin-operations.md` 11절 ‘켜는 순서’. **2026-12-17: Preview 시험용 `teacher-care-backup`(Private·icn1, Preview에만 연결)으로 실제 저장소 시험 완료. 운영용 `teacher-care-backup-prod`(Private·icn1, Production에만 연결) 만듦.**
2. 환경 변수 `CRON_SECRET`·`AUTO_BACKUP=on`(운영자 프로젝트), `HEALTH_TOKEN`(공개 프로젝트), GitHub Secret `TC_HEALTH_TOKEN`. **2026-12-17 등록 완료(모두 Production만, 비밀값은 Sensitive). 새 Production 배포부터 적용돼요 — 지금 운영(main `e872145`)에는 영향 없음.**
3. main 병합·Production 배포(Cron 등록이 함께 켜져요. `AUTO_BACKUP`이 없으면 아무것도 하지 않아요).
4. 상세 이용 분석 켜기: 공개 프로젝트 `STATS_EVENTS_V2=on` → 새 배포 — 6절 ‘상세 이용 분석’.
5. 켠 뒤 첫날: 자동 백업 성공 기록 · Cron이 운영자 접근 보호에 막히지 않는지 확인(막히면 11절 대안).

## 지원 정보 점검(코드와 별개)

- 재확인 기한 지남 3건(대전 1: programs[14] 2026-11-02, 전북 2: programs[10]·[11] 2026-12-15), 다시 확인 필요 15건, 공식 기간 지남 4건(2026-11-30·11-30·12-07·12-10). 운영자 화면 → 정보 관리에서 오늘 기준으로 볼 수 있어요.
- 확인은 `docs/maintenance/information-review-guide.md` 절차대로 공식 자료로만 하고, 확인 전에는 지원 정보를 고치지 않아요.

## 통계 해석 주의

- 2026-12-15 운영 통계에는 검증 방문 1회(방문자 1·방문 1·화면 조회 2·인천 1)가 들어 있어요. 값에서 지우지 않고 화면의 ‘이 기간의 기록 참고’로 알려요.
- 7일·30일·전체 기간 방문자는 일별 방문자 합계예요(순 방문자 아님). 수집 시작(2026-12-15) 전은 ‘데이터 없음’이에요.
