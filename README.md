# 선생님 곁에 — 교육활동 보호·대응 가이드

교육활동 중 문제가 생긴 선생님이 **지금 무엇을 해야 하는지** 빠르게 판단하도록 돕는 정적 웹서비스예요.
대응 절차·상황별 도움은 전국 공통으로 두고, 대표번호·교육지원청·지원(제도와 기관 연락처)은
근무 지역(현재 서울·경기·인천·부산·충북·강원·울산·전북·경남·제주·대구·대전·경북·세종·충남·전남광주, 16개 시·도)의 공식 자료를 바탕으로 보여 줘요. 2026. 11. 3. 기준 지역 지원 안내는 192건이에요.

화면은 다섯 개이고, 각각 선생님의 질문 하나에 답해요.

| 화면 | 질문 | 주요 기능 |
| --- | --- | --- |
| 홈 | 어디부터 보면 될까요? | 지역 대표번호 패널, ‘지금 어떤 도움이 필요하신가요?’(대응 절차·상황별 도움·회복·보호·지원 찾기 입구 4개), 자주 겪는 상황, 놓치기 쉬운 제도 6개, 절차 요약, 내 교육지원청 찾기, FAQ |
| 대응 절차 | 지금 무엇을 해야 하나요? | 4단계 stepper, 단계별 진행 체크(이 기기에만 저장), 역할별 할 일·주의·다음 단계, 단계마다 ‘이 단계에서 함께 확인’(회복·보호 제도·지원 찾기 바로가기) |
| 상황별 도움 | 제가 겪는 상황은 어떤 경우인가요? | 검색 + 상세 조건 → 38개 상황. 상황마다 지금 먼저 할 일 / 학교에 알릴 내용 / 남겨 두면 좋은 기록 / 주의할 점 / 함께 확인할 회복·보호 제도 / 연결 가능한 지원 / 관련 대응 절차 |
| 회복·보호 | 제가 사용할 수 있는 휴가·병가·휴직·보호 제도는 무엇인가요? | ‘회복에 시간이 더 필요하다면’(특별휴가 → 병가 → 휴직 → 복귀) 흐름, 제도 검색, 상황별 묶음(잠시 쉬어야 할 때 · 더 긴 시간 · 치료 · 보호 · 근무 환경 · 복귀), 제도마다 공통 기준 + 지역 기준 + 공식 근거 + 지원 찾기 연결 |
| 지원 찾기 | 어디에서 어떤 도움을 받을 수 있나요? | 지역 지원 허브(768px 이하에서는 대표 연락처·전화 버튼 아래의 안내 문장과 ‘바로 이용하기’를 접기 줄로 두어 유형 선택이 첫 화면 가까이 와요), 9개 유형(상담·회복 / 치료·비용 / 법률 / 수사·소송 / 교원보호공제 / 안전·경호 / 민원 대응 / 갈등조정 / 지역 교육청), 유형별 공통 기준과 회복·보호 연결, 지역 사업 카드(지원 범위·어디에 신청·자세히·행동 버튼), 지원 검색(입력창은 다시 그리지 않아 한글 입력 안전) |

**회복·보호**는 선생님이 스스로 사용하는 제도(휴가·병가·휴직·공무상 요양·분리·보호조치 요청·전보·복직)이고,
**지원 찾기**는 기관·사업이 주는 지원(상담·치료비·법률·수사·공제·경호·민원·조정)이에요. 두 화면의 데이터와 검색을 섞지 않아요.

빌드 도구·프레임워크 없이 HTML·CSS·바닐라 JS로만 동작해요(빌드 단계 없이 저장소 파일을 그대로 배포).

- **대표 주소(공유용): https://teacher-care.vercel.app/**
- 운영 플랫폼은 **Vercel 하나**예요(2026-11-08부터). GitHub Pages·Netlify는 운영하지 않아요(아래 ‘배포’).

## 파일 구조

```
index.html              스크립트 로드 순서 정의(공통 → 지역 → 화면)
style.css               전체 스타일(모바일 반응형 포함). 글꼴·크기·부품 규칙은 docs/design-system.md
app.js                  화면 렌더링·상태 관리. 특정 지역 이름·번호를 두지 않아요
notice.js · notice.css  운영자 공지(첫 화면 팝업 1회·하단 ‘공지사항’). 공지 내용은 운영자 화면에서 관리(docs/admin-operations.md)
stats.js                집계 이용 통계(화면·항목 건수만, 개인 식별 없음)
api/                    공개 서버 함수: notices.js(공개 공지 읽기)·collect.js(통계 건수 +1)
admin/                  운영자 화면(별도 Vercel 프로젝트 teacher-care-admin, 공개 사이트에는 올리지 않아요)
data/
  common.js             전국 공통 데이터 + 지역 등록 도구(registerRegion)
  regions/
    seoul.js            서울특별시
    gyeonggi.js         경기도
    incheon.js          인천광역시
    busan.js            부산광역시
    chungbuk.js         충청북도
    gangwon.js          강원특별자치도
    ulsan.js            울산광역시
    jeonbuk.js          전북특별자치도
    gyeongnam.js        경상남도
    jeju.js             제주특별자치도
    daegu.js            대구광역시
    daejeon.js          대전광역시
    gyeongbuk.js        경상북도
    sejong.js           세종특별자치시(교육지원청 없음 — 담당 기관 agency)
    chungnam.js         충청남도(14개 교육지원청·15개 시·군, 2026 공식 확인분 4개 지원 경로)
    jeonnamgwangju.js   전남광주통합특별시(광주권·전남권 구분, 24개 교육지원청·27개 시·군·구)
tools/
  check-data.js         데이터 점검(배포 전 실행): 형식·출처·관할·번호·최신성·공유 주소
  check-links.js        공식 링크 접속 점검(배포 전·정기 점검): 200·이동·404·403·시간 초과
  generate-maintenance-report.js  운영 점검 리포트 만들기 → docs/maintenance-report.md
  check-all.js          위 세 가지를 한 번에(일상 점검)
  check-pr20-readability.js   지역 선택 4×4·전화번호 링크·공무상 병가 예외·공제 근거 회귀
  build-usability-kit.js  사용성 테스트 인쇄본 만들기: docs/usability-test-kit.html → usability-test-kit.pdf(크롬 필요)
  data/regional-gaps.js 전국 등록 16지역 정보 깊이(gap) 원본 데이터(사이트는 읽지 않아요)
  lib/                  점검 도구가 함께 쓰는 계산(최신성·gap·데이터 읽기)
docs/
  design-system.md             화면 디자인 시스템(글꼴·글자 크기·카드·배지·접이식·안내 상자 규칙)
  maintenance-report.md        운영 점검 리포트(자동 생성, 직접 고치지 않기)
  annual-maintenance-checklist.md  연례 갱신 체크리스트·업데이트 절차
  regional-gap-audit-2026.md  지역 gap 판정 기준과 기록(현재 표는 maintenance-report.md)
  ulsan-regional-accuracy-audit.md  울산 연락처·금액·관할 정확도 감사(2026-10-15)
  jeonbuk-regional-accuracy-audit.md  전북 연락처·금액·관할 정확도 감사(2026-10-16)
  gyeongnam-regional-accuracy-audit.md  경남 연락처·금액·관할 정확도 감사(2026-10-16)
  jeju-regional-accuracy-audit.md  제주 연락처·금액·관할 정확도 감사(2026-10-22)
  daegu-regional-accuracy-audit.md  대구 연락처·금액·관할 정확도 감사(2026-10-22)
  daejeon-regional-accuracy-audit.md  대전 연락처·금액·관할 정확도 감사(2026-10-22~23)
  gyeongbuk-regional-accuracy-audit.md  경북 연락처·금액·관할 정확도 감사(2026-11-03)
  sejong-regional-accuracy-audit.md  세종 연락처·지원조건·담당 기관 정확도 감사(2026-11-03)
  12-region-final-accuracy-audit-2026-10-26.md  12개 지역·공통 법령 최종 정확성 감사(2026-10-23~26)
  official-source-spotcheck-2026-10-23.md  12개 지역 선택 항목 독립 교차검증(2026-10-23, 최종 감사 전 기록)
  usability-test-teachers.md  교사 사용성 테스트 가이드(진행 방법·과제 카드 6개·성공 기준·분석 기준)
  usability-results-template.md  사용성 테스트 관찰 기록표·결과 집계·개선사항 보고 빈 양식
  usability-test-kit.pdf      사용성 테스트 인쇄본(과제 카드·진행자 안내·관찰 기록표, A4 11쪽, 12개 지역 기준)
  usability-test-kit.html     인쇄본 원본(고친 뒤 tools/build-usability-kit.js로 PDF를 다시 만들어요)
  usability-walkthrough-2026-10-26.md  교사 테스트 전 연구자 워크스루 기록(교사 참여 없음, 관찰 후보)
  accessibility-followups.md  후속 접근성 수정 목록(사용자 관찰과 별개로 확인된 결함)
  feedback-form-spec.md       의견 받기 양식 명세(현재 비활성)
```

### 공통 데이터(`data/common.js`)

절차(`STEPS`, `STEP_DETAIL`), 빠른 안내(`QUICK`), 상황별 도움(`SITU_GROUPS` 큰 상황 + `SITUS` 세부 상황, `g`로 연결, 상세 조건 `FILTER_DEFS`), 단계별 진행 체크(`STEP_DETAIL[].checks`), 회복·보호 제도(`BENEFITS` — 묶음 `BENEFIT_CATEGORIES`, 펼친 항목 이름 `BENEFIT_FIELDS`, 신분 배지 `EMPLOYMENT_SCOPES`), 회복 흐름(`RECOVERY_PATH`·`RECOVERY_NOTE`), 상황 ↔ 제도 연결(`SITU_BENEFITS`), 단계별 바로가기(`STEP_LINKS`), 홈 입구(`HOME_ENTRIES`)·놓치기 쉬운 제도(`HOME_HIGHLIGHTS`), FAQ,
지원 유형(`SUPPORT_TYPES` — 유형별 공통 기준 `guide`, 회복·보호 연결 `care`)처럼 **어느 지역에서나 같은 내용**만 둬요.

공통 데이터에 넣을 수 있는 것은 다음 둘 중 하나에 근거한 내용뿐이에요.

- 법령: 「교원의 지위 향상 및 교육활동 보호를 위한 특별법」과 시행령(분리 조치, 지역교권보호위원회, 교원보호공제, 교육활동보호센터 등)
- 교육부 「교육활동 보호 매뉴얼」 등 전국 공통 지침(특별휴가 기준, 사안 처리 절차·기한 등)
- 전국 공통 복무 법령: 「교원휴가에 관한 예규」(특별휴가), 「국가공무원 복무규정」·인사혁신처 복무 예규·「공무원 재해보상법」(공무상 병가·요양, **국·공립 교원 기준**)

회복·보호 제도(`BENEFITS`)·회복 흐름·홈 카드·지원 유형의 공통 기준에는 **제도 자체와 법령상 기본 권리**만 적어요.
금액·횟수·프로그램명·기관·신청처·구비서류는 지역 데이터의 `benefits`·`highlights`·`programs`에 적어요.

- `BENEFITS`에는 선생님이 **스스로 사용하는 제도**만 둬요. 상담·치료비·법률·공제·경호·조정 같은 외부 지원은 `SUPPORT_TYPES` + 지역 `programs`에 둬요(점검 도구가 검사).
- `category`는 `BENEFIT_CATEGORIES` id, `employment`는 `all` · `public`(국·공립 교원 기준) · `check`(신분별 적용 기준 확인) 중 하나예요. 사용자의 신분은 추정하지 않아요.
- `refs`는 `COMMON_PUBLIC_SOURCES`의 `id`(공식 근거 링크), `supportLinks`는 지원 찾기로 이어지는 질문과 유형이에요.
- `notice`는 상세 맨 위 ‘꼭 확인하세요’, `missed`(‘놓치기 쉬워요’)는 2개까지예요.
- 상황마다 관련성이 분명한 제도만 `SITU_BENEFITS`에 연결하고, 민원·부당 요구·수사·소송 상황에는 휴가·병가·휴직을 붙이지 않아요(빈 배열 허용).
- ‘자동 승인·지급·부여’, ‘휴직 인정’, ‘특별휴가 10일’처럼 쓰지 말고 ‘~범위에서 ~할 수 있어요’, ‘검토할 수 있어요’로 써요.

시·도가 따로 운영하는 사업 이름, 전화번호, 신청 방법, 지원 금액은 공통 데이터에 적지 말고 지역 데이터나 토큰으로 처리해요.
화면에 보이는 공통 근거는 `COMMON_PUBLIC_SOURCES`(교육부 매뉴얼·법령 등 전국 공통 공식 자료)에만 적어요. 특정 시·도 자료는 넣지 않아요.
공통 기준을 여러 시·도 자료로 교차 확인한 기록은 `VALIDATION_SOURCES`에 적고, 화면에는 출력하지 않아요.

**보고 기한(사안 접수 후 24시간 이내 교육지원청 보고, 사안 보고 후 5일 이내 발생보고서·주말·공휴일 제외)**은
법률이 아니라 매뉴얼 기준이에요(법률은 ‘지체 없이’). 교육부 매뉴얼(2026)과 서울·인천 2026 매뉴얼에서 같은 기준을 확인했어요.
경기 2026 종합대책에는 기한이 따로 적혀 있지 않고 교육부 매뉴얼을 따라요.
새 지역을 추가할 때 그 지역 매뉴얼 기한이 다르면 공통에서 빼 지역 데이터로 옮기세요.

지역마다 달라지는 값은 문장 안에 토큰으로 적어요. 화면에 그릴 때 선택한 지역 값으로 바뀌어요.

| 토큰 | 뜻 | 예(인천) |
| --- | --- | --- |
| `{HOT}` | 대표번호 | 032-1395 |
| `{HOT1}` | 법률·심리·치료 문의 번호 | 032-1395(1번) |
| `{HOT2}` | 신고·심의 문의 번호 | 032-1395(2번) |
| `{CARE}` | 심리상담·치료 신청 창구(심리상담 문장 전용, 16개 지역 모두 직접 지정) | 032-1395(1번) |
| `{OFFICER}` | 학교 내 교육활동 보호 담당자 | 교권보호책임관(교감) |
| `{LEGAL}` | 법률 지원 조직 이름 | 법률지원단·교권전담변호사 |
| `{MUTUAL}` | 학교안전공제회 | 인천학교안전공제회 |
| `{SOS}` | 학교민원 지원 조직 | 학교민원 SOS 지원단 |
| `{MEDIATE}` | 갈등 조정 사업 | 교육활동 갈등중재 지원 |

- 지역을 아직 고르지 않았거나, 지역 데이터에 해당 값이 없으면 `NEUTRAL_TERMS`의 중립 문구가 들어가요.
  **다른 지역의 값으로 대신 채우지 않아요.**
- 토큰 바로 뒤에 조사(이/가, 은/는, 와/과)를 붙이지 마세요. 지역마다 받침이 달라 문장이 어색해져요(‘에게’, ‘에서’, ‘의’는 괜찮아요).
- 전국 공통 긴급번호(112)만 공통 데이터에 직접 적어요.

### 지역 데이터(`data/regions/*.js`)

각 파일은 `registerRegion({...})`으로 자신을 등록해요. 필수 항목이 빠지면 콘솔에 오류를 남기고 등록하지 않아요.

| 항목 | 설명 |
| --- | --- |
| `id` | 내부 id(영문, 바꾸지 않기). 저장·주소(`?region=`)에 쓰여요 |
| `short`, `name`, `office`, `officeUrl` | 표시 이름, 정식 이름, 시·도교육청, 홈페이지 |
| `basis` | 기준 자료 이름(예: 「2026 … 시행계획」) |
| `verifiedAt`, `reviewStatus` | 지역 안내 전체의 최종 확인일과 상태(아래 ‘최신성’) |
| `contactsVerifiedAt`, `areasVerifiedAt` | 대표번호·교육지원청·기관 연락처를 / 교육지원청 관할을 마지막으로 확인한 날(따로 관리해요) |
| `reviewBy`, `areasReviewBy` | 바뀌는 날이 예고된 경우 다시 확인할 날(새 학년도 자료, 관할 개편 시행일) |
| `sources` | 공식 출처 목록 `{ title, url, verifiedAt, sourceUpdatedAt?, uses }`. `uses`는 이 자료를 근거로 보여 줄 화면이에요: `guide`(상황별 도움), `procedure`(대응 절차), `care`(회복·보호), `support`(지원 찾기), `finder`(교육지원청 찾기) |
| `hot`, `hotName`, `hotSummary` | 대표번호와 이름·한 줄 설명 |
| `menu` 또는 `menuNote` | 확인된 ARS 메뉴 목록. 모르면 `menuNote` 한 줄만 |
| `hotContacts`(선택) | 대표번호 하나로 모든 교원을 연결할 수 없을 때(예: 강원 학교급별 사안 담당) `[{ label, value, role? }]` 2개 이상. `hot`은 그중 하나여야 해요. 학교급과 관계없는 대표번호가 따로 있으면 그 항목에 `role: 'main'`(하나만, 값은 `hot`과 같게)을 붙여요(예: 울산 052-1395). 화면은 CSS 수정 없이 데이터만으로 정해져요: 대표가 있으면 연락처 카드 첫 줄(큰 번호 + 전화하기)과 헤더 ☎·빠른 대응이 대표를 쓰고 나머지는 아래 ‘학교급별 직통’ 줄로(묶음 제목은 `hotGroupTitle`로 바꿀 수 있어요. 예: 경남 ‘침해 신고’ 055-1395), 대표가 없으면 모든 번호를 같은 무게의 줄로 보여 주고 헤더 ☎은 홈 연락처 카드로 옮겨요(한 담당 번호로 걸지 않아요) |
| `links` | 지원 찾기 상단 ‘지역 지원 허브’의 바로 이용하기 `{ type: 'apply' | 'kakao' | 'guide', label, url }`. 시·도교육청 홈페이지(`officeUrl`)는 자동으로 붙어요 |
| `terms` | 위 토큰 값. 확인 못 한 항목은 **빼 두기**(중립 문구로 표시돼요) |
| `offices` | 교육지원청 `{ name, dept?, areas: [시·군·구], contact?, hours?, url?(홈페이지), guideUrl?(교육활동보호 안내 페이지) }` |
| `expectedAreas` | 공식 행정구역 수(점검 도구가 `areas` 합계와 비교해 누락을 찾아요) |
| `areaNote` | 관할 변경 예고 등 ‘내 교육지원청 찾기’에 보여 줄 안내(선택) |
| `highlights` | 홈 ‘놓치기 쉬운 제도’ 카드에 붙는 지역 한 줄 `{ [BENEFITS id]: 문장 }`(60자 이하, 숫자는 대상·조건과 함께) |
| `benefits` | 회복·보호 제도의 지역 기준 `{ [BENEFITS id]: { program?, what?, who?, limit?, when?, apply?, prepare?, caution?, missed?(2개까지), source, verifiedAt } }`. 공통 문장과 섞지 않고 ‘○○ 기준’ 상자로 따로 보여요. `source`의 출처는 `uses`에 `care`가 있어야 해요 |
| `sources[].region` | 자료가 속한 지역 id(공통 근거는 `'common'`). 점검 도구가 파일의 지역과 같은지 확인해요 |
| `programs` | 지원 찾기의 지원 항목. `area`(문자열 또는 배열)는 `SUPPORT_TYPES`의 `areas`에 연결돼야 하고, `source`에 `sources` 배열 번호(여럿이면 배열)를 적으면 ‘근거 자료’ 링크가 붙어요 |
| `programs[]` 상세 | `amount`(지원 한도, 카드에 강조) · `eligibility`(지원 조건) · `timing`(신청 시기·기한) · `documents`(준비 서류) · `caution`(주의할 점)은 카드의 ‘자세히’(누가·언제·준비물·주의·담당)에 보여요. 예전 이름 `docs`·`deadline`은 쓰지 않아요 |
| `programs[]` 변경 안내(선택) | `change` · `criteria` · `contactStatus` — 기존 기준과 개정 발표가 섞이거나, 원문·연락처를 지금 확인할 수 없는 카드에만 써요. 아래 ‘지원 카드의 변경 안내·확인 수준별 기준’ |
| `programs[]` 최신성 | `verifiedAt`(이 항목을 공식 자료와 대조한 날) · `reviewStatus` · `sourceUpdatedAt`(근거 자료의 게시·시행일, 알 때만). 화면 ‘최종 확인’ 날짜가 `verifiedAt`으로 보여요 |
| `programs[].channels` | 실제 행동 경로 `{ type: 'apply' | 'kakao' | 'guide', label?, url }`. 전화 버튼은 `contact`의 첫 번호로 자동으로 만들어져요 |
| `orgs` | 지원 찾기 하단 ‘기관 연락처’ 목록 |

값을 모르는 필드(`contact`, `apply` 등)는 비워 두세요. 화면에서 **그 칸을 숨겨요**(‘확인 필요’ 같은 대체 문구를 넣지 않아요). 한 지역에 자료가 없다고 다른 지역 값을 옮겨 적지 않아요.

### 근거 자료(source)와 행동 경로(channels)를 구분해요

- `source`/`sources`: 정책이 맞다는 **근거**(시행계획·매뉴얼·보도자료). 카드 아래 ‘근거 자료’로 보여요.
- `channels`: 교사가 실제로 **신청·상담·안내**받는 곳. 버튼으로 보이고 우선순위는 온라인 신청 → 전화 → 카카오톡 → 공식 안내예요(카드당 최대 3개).
- `apply`는 공식 사이트에서 **실제 신청이 이뤄지는 페이지**일 때만 넣어요. 로그인이 필요하면 label에 적어요(예: ‘온라인 신청(로그인)’).
  확인할 수 없으면 만들지 말고 전화·공식 안내만 두세요. 추측한 URL은 넣지 않아요.
- 링크는 https + 공식 기관 도메인(`*.go.kr`, 시·도 학교안전공제회, 경기 교육지원청 도메인, KEDI, 공식 자료가 안내한 카카오톡 채널)만 허용되고,
  `tools/check-data.js`가 검사해요. 새 기관 도메인은 공식 출처를 확인한 뒤 `OFFICIAL_HOSTS`에 추가하세요.

## 새 시·도 추가하기(예: 충남)

1. `data/regions/gangwon.js`(또는 `chungbuk.js`·`busan.js`)를 복사해 `data/regions/chungnam.js`를 만들고 `id: 'chungnam'`, 이름·교육청을 바꿔요.
2. 시·도교육청 공식 자료로 확인한 내용만 채워요. `sources`에 출처를, `verifiedAt`에 확인한 날짜를 적어요.
   확인하지 못한 번호·사업·기한은 비워 둬요(추측해서 채우지 않기).
3. `offices`에 교육지원청과 관할 시·군·구(`areas`)를 적고 `expectedAreas`에 공식 행정구역 수를 적어요.
   관할 근거는 아래 ‘교육지원청 관할 근거’를 보세요.
4. `index.html`의 지역 스크립트 목록에 `<script src="data/regions/chungnam.js?v=…"></script>` 한 줄을 추가해요(적은 순서 = 선택 목록 순서, `?v=`는 asset-version과 같게).
5. `tools/check-data.js`의 `REGION_BRANDS`에 그 지역 사업명을, `tools/data/regional-gaps.js`에 10개 영역 gap을 추가해요.
   새 공제회 등 `.go.kr`이 아닌 공식 도메인을 쓰면 `OFFICIAL_HOSTS`에도 추가해요.
   공통 근거(`COMMON_PUBLIC_SOURCES`)가 새 지역 교육청 도메인에 있으면 검사가 막아요. 같은 자료의 교육부 등 원게시처 주소로 바꿔요.
6. `node tools/check-all.js`로 점검하고, 로컬에서 새 지역을 선택해 대표번호·교육지원청 찾기·지원 찾기 화면을 확인해요. `tools/ui-check.js`를 9개 너비에서 실행해요(지역 수 × 5메뉴).
   지역 선택 화면(첫 방문·‘지역 다시 선택’)의 카드가 줄마다 고르게(차이 1개 이내) 나눠지는지도 봐요(‘지역 선택 줄 균형’). 안 맞으면 `style.css`의 `.region-cards` 칸 수를 고쳐요.
7. 운영 문서: `docs/annual-maintenance-checklist.md`의 지역 표(시행계획·공제기간·연락처·관할)에 한 줄씩 추가하고, 정확도 감사 문서(`docs/<지역>-regional-accuracy-audit.md`)를 남겨요.
   `data/updates.js`에 ‘지역 확대’ 항목을 맨 위에 추가해요(상단 안내바는 여러 지역을 함께 추가할 때만. 예전 ‘지역 확대’ 안내바는 더 새 지역 확대 항목이 생기면 자동으로 숨겨져요).

`app.js`와 `data/common.js`는 고칠 필요가 없어요.

## 교육지원청 관할 근거

「지방교육자치에 관한 법률」 개정으로 2026. 5. 12.부터 교육지원청 관할구역은 **시·도 조례**로 정해요.
시행령 [별표 2]는 삭제됐고, 부칙(대통령령 제36292호) 제2조에 따라 조례를 만들기 전까지는 종전 [별표 2]가 적용돼요.

| 지역 | 현재 근거 | 메모 |
| --- | --- | --- |
| 서울 | 종전 시행령 [별표 2] | 11개 교육지원청 · 25개 자치구 |
| 경기 | 「경기도교육청 행정기구 설치 조례」 [별표 9] | 25개 교육지원청 · 31개 시·군. 통합 교육지원청 분리 추진 중 |
| 인천 | 종전 시행령 [별표 2]를 2026. 7. 1. 개편 구역에 적용 | 5개 교육지원청 · 2군 9구(아래) |
| 부산 | 종전 시행령 [별표 2](「부산광역시교육청 행정기구 설치 조례」 현행본은 2023. 3. 1. 시행으로 관할 조항 없음) | 5개 교육지원청 · 15구 1군 |
| 충북 | 종전 시행령 [별표 2](「충청북도교육청 행정기구 설치 조례」 현행본은 2024. 5. 17. 시행으로 관할 조항 없음) | 10개 교육지원청 · 3시 8군(괴산증평 = 괴산군·증평군) |
| 강원 | 「강원특별자치도교육청 행정기구 설치조례」 제2조의2·[별표 2](2026. 10. 2. 신설·시행, 종전 [별표 2]와 같음) | 17개 교육지원청 · 7시 11군(속초양양 = 속초시·양양군) |
| 울산 | 종전 시행령 [별표 2](「울산광역시교육청 행정기구 설치 조례」 현행본은 2026. 7. 1. 시행으로 관할 조항 없음) | 2개 교육지원청 · 4구 1군(강북 = 중구·동구·북구, 강남 = 남구·울주군) |
| 전북 | 종전 시행령 [별표 2] · 「전북특별자치도교육청 및 교육지원청의 위치에 관한 조례」 [별표](2024. 1. 18. 시행, 관할구역 같음). 「전북특별자치도교육청 행정기구 설치 조례」(2026. 3. 1. 시행)에는 관할 조항 없음 | 14개 교육지원청 · 6시 8군(시·군마다 1곳) |
| 경남 | 종전 시행령 [별표 2](「경상남도교육청 행정기구 설치 조례」 현행본은 2026. 7. 1. 시행으로 관할 조항 없음, 교육지원청 위치·관할 조례 없음) | 18개 교육지원청 · 8시 10군(시·군마다 1곳, 창원 = 창원시 전체·옛 마산·진해 포함) |
| 제주 | 「제주특별자치도 설치 및 국제자유도시 조성을 위한 특별법」 제80조(각 행정시를 관할구역으로 하는 교육지원청, 관할·명칭은 도 조례로) · 「제주특별자치도교육청 행정기구 설치 조례」 제34조·[별표](2024. 9. 1. 시행). 종전 시행령 [별표 2]에는 제주가 없었어요 | 2개 교육지원청 · 2개 행정시(제주시·서귀포시, 지방자치단체가 아닌 시) |
| 대구 | 종전 시행령 [별표 2](2023. 6. 27. 개정, 2023. 7. 1. 군위군 편입 반영). 「대구광역시교육청 행정기구 설치 조례」 현행본(2026. 7. 1. 시행)에는 관할 조항이 없고, 같은 내용의 [별표 2]를 넣는 개정안이 2027. 1. 1. 시행 예정으로 입법예고됨(공고 제2026-331호) | 5개 교육지원청 · 7구 2군(동부 = 중구·동구·수성구, 서부 = 서구·북구, 남부 = 남구·달서구, 달성 = 달성군, 군위 = 군위군 — 군위 번호는 지역번호 054) |
| 대전 | 종전 시행령 [별표 2](「대전광역시교육청 행정기구설치조례」 현행본은 2025. 9. 1. 시행으로 관할 조항 없음) | 2개 교육지원청 · 5구(동부 = 중구·동구·대덕구, 서부 = 서구·유성구) |
| 경북 | 종전 시행령 [별표 2](2023. 7. 1. 시행 경상북도란, 군위군 대구 편입 뒤). 「경상북도교육청 행정기구 설치 조례」 현행본(2026. 1. 1. 시행)에는 관할 조항이 없어요 | 22개 교육지원청 · 10시 12군(시·군마다 하나) |
| 세종 | 교육지원청 없음. 「세종특별자치시교육청 행정기구 설치 조례」(2026. 1. 1. 시행) 제26조①(교원지위법 제18조에 따라 학교지원본부를 둠)·제28조 제2호(지역교권보호) | 교육지원청 0곳 · `offices: []` + 담당 기관 `agency` 하나(학교지원본부). ‘내 교육지원청 찾기’ 대신 ‘담당 기관 안내’로 보여요 |

인천은 2026. 7. 1. 행정체제 개편으로 중구·동구·서구가 없어지고 제물포구·영종구·서해구·검단구가 생겼어요.

- 남부: 미추홀구·제물포구·영종구·옹진군 / 북부: 부평구·계양구 / 동부: 남동구·연수구 / 서부: 서해구·검단구 / 강화: 강화군
- 2027. 3. 1. 영종·검단교육지원청 신설과 서부 → 서해교육지원청 개칭이 입법예고 중이에요(교육청공고 제2026-385호). 시행되면 `incheon.js`의 `offices`와 `areaNote`를 고치세요.

## 데이터 출처·확인일 규칙

- 근거는 시·도교육청·교육지원청 공식 홈페이지, 공식 시행계획·매뉴얼, 교육청 보도자료 순으로 써요.
  개인 블로그·카페 글은 근거로 쓰지 않아요.
- 정보를 새로 확인하거나 고치면 해당 `sources[].verifiedAt`과 지역 `verifiedAt`을 그날 날짜(`YYYY-MM-DD`)로 바꿔요.
  화면의 ‘최종 확인’ 날짜가 이 값으로 표시돼요.
- 새 출처는 `sources` 배열 **끝에만** 추가해요. 중간에 넣으면 `programs[].source` 번호가 어긋나요.
- 화면마다 ‘안내 근거 · 지역’에는 선택한 지역 자료 중 `uses`가 맞는 것만 보이고, 전국 공통 근거는 그 아래 ‘공통 법적·정책 근거’로 작게 붙어요.
  지역을 고르지 않으면 ‘공통 안내 근거’만 보여요. 다른 시·도 자료는 어느 지역 화면에도 섞이지 않아요.
- 출처 URL은 교육청 메인 홈페이지보다 실제 근거 문서(매뉴얼 PDF, 사업 안내 페이지, 보도자료)를 우선해요.
  메인 홈페이지만 적으면 점검 도구가 주의를 표시해요.
- 오래된 정보는 `node tools/check-data.js`가 ‘[최신성]’ 주의로 알려 줘요(아래).
- ARS 메뉴 번호는 해당 연도 공식 자료에 적혀 있을 때만 `menu`에 넣어요. 없으면 `menuNote`만 써요.
- 전화번호는 위기 상황에서 쓰여요. 번호를 바꿨다면 실제로 걸어 보거나 공식 자료와 다시 대조해 주세요.

### 최신성(verifiedAt·sourceUpdatedAt·reviewStatus)

중요한 데이터에는 언제 확인했는지를 함께 적어요. 문장마다 붙이지 않고 아래 단위로만 관리해요.

| 단위 | 필드 | 경고 기준 |
| --- | --- | --- |
| 회복·보호 제도(`BENEFITS`), 공통 근거(`COMMON_PUBLIC_SOURCES`) | `verifiedAt`, `reviewStatus`, `sourceUpdatedAt`(근거 중 가장 최근 시행·개정일) | stable 365일 |
| 지역 지원 항목(`programs`)·지역 회복·보호 기준(`benefits`)·지역 출처(`sources`) | `verifiedAt`, `reviewStatus`(지원 항목), `sourceUpdatedAt`(알 때만) | volatile 180일 |
| 지역 연락처·관할 | `contactsVerifiedAt`, `areasVerifiedAt`, `reviewBy`, `areasReviewBy` | volatile 180일, 재확인일 |

- `reviewStatus`: `verified`(확인됨) · `review-needed`(바뀐 것으로 보여 다시 확인) · `source-unavailable`(원문이 사라짐 → 화면 ‘최종 확인’ 옆에 짧게 표시).
- 기준 일수는 `data/common.js`의 `FRESHNESS_DAYS = { stable: 365, volatile: 180 }`에서 바꿔요. 법령처럼 잘 바뀌지 않는 자료와 지역 사업·금액·상담 횟수·경호 기간·전화번호·신청 링크처럼 자주 바뀌는 자료를 같은 기준으로 보지 않아요.
- 기준을 넘긴 항목, 지난 재확인일, 확인 뒤에 근거 자료가 개정된 항목, `review-needed` 항목은 **오류가 아니라 ‘주의’**로 보여요. 확인일이 미래이거나 없는 날짜(예: 2026-02-30)면 오류예요.
- 앞으로 뜰 주의를 미리 보려면: `CHECK_TODAY=2027-04-01 node tools/check-data.js`
- 화면에는 새 날짜 표시를 늘리지 않았어요. 이미 있던 ‘공식 근거 ○건 · 날짜 확인’(회복·보호)과 ‘날짜 최종 확인’(지원 찾기·지역 기준 상자)이 항목의 `verifiedAt`을 보여 줘요.

### 지원 카드의 변경 안내·확인 수준별 기준(선택 필드)

개정 발표·보도는 확인했지만 세부 조건(원문·약관)은 아직 확인하지 못했을 때, 또는 공식 안내 페이지·연락처를 지금 확인할 수 없을 때 쓰는 선택 필드예요.
필드가 없는 카드는 지금 모양 그대로예요. 화면 규칙은 `docs/design-system.md` ‘지원 카드 변경 안내·지원 기준’, 주간 정기점검에서 쓰는 순서는 `docs/annual-maintenance-checklist.md` 업데이트 절차 6번 ‘개정 발표·원문 접속 불가’이에요.

| 필드 | 뜻 | 화면 |
| --- | --- | --- |
| `change: { label, effectiveAt?, checkedAt, text }` | 무엇이 바뀌었거나 열리지 않는지와, 무엇을 어디에 확인할지(카드에서 **한 번만**) | 제목·배지 바로 아래 ‘주의’ 안내 상자. 제목 = `label` + (`effectiveAt`이 있으면) ‘· YYYY. M. D. 시행’ |
| `change.effectiveAt` | 정책 시행일(공식 발표·고시·보도에 적힌 날). 모르면 빼요. 출처의 게시일(`sourceUpdatedAt`)에서 자동으로 만들지 않아요 | 변경 안내 제목 |
| `change.checkedAt` | 바뀐 내용만 확인한 날(변경 확인일). 공개 업데이트(`UPDATES.date`)·정기점검(`WEEKLY_REVIEWS.checkedAt`·`followUpAt`) 날짜이거나 연결된 출처의 `verifiedAt`이어야 해요 | 카드 아래 날짜 줄 ‘YYYY. M. D. 변경 확인 · YYYY. M. D. 전체 자료 확인’ |
| `verifiedAt`(그대로) | 카드 전체를 공식 자료와 대조한 날(전체 자료 확인일). 바뀐 내용만 확인했으면 **올리지 않아요** | `change`가 있으면 ‘전체 자료 확인’, 없으면 지금처럼 ‘자료 확인’ |
| `criteria: [{ basis, label, value, ref? }]` | 금액·대상·기한 같은 조건을 확인 수준별 행으로. `basis`: `current` 현재 지원 기준(현행 공식 자료로 확인) · `prior` 기존 지원 기준(과거 공식 약관·자료에서 확인) · `revision` 개정 안내(세부 조건 확인 필요: 발표·보도는 확인, 세부 적용 조건은 미확인). 이 순서로 적어요 | 지원 범위(`amount`) 자리의 청록 상자. 같은 기준끼리 묶고 기준 이름을 그대로 보여요. **현재 지원 기준 값만 굵게** |
| `criteria[].label` | 항목 이름(2~16자). `지원 대상`은 `eligibility`를, `신청 기한`·`지원 기간`은 `timing`을 대신해요(같은 내용을 두 곳에 두지 않게 그 필드는 지워요) | 행 앞 굵은 이름 |
| `criteria[].ref` | 그 행의 근거·기준일(예: ‘2026. 4. 30. 고시·수정계획 기준’, ‘11. 30. 보도’). 실제로 확인한 날짜만 | 값 아래 작은 글씨 |
| `contactStatus: 'unverified'` | `contact`의 번호가 지금도 운영되는지 확인하지 못했을 때(예: 원문 접속 불가로 기존 번호만 남음). 번호를 지우거나 새 번호를 만들지 않아요. 권하는 경로(`channels` 1~2개)가 있어야 해요 | 권하는 경로가 주 버튼, 번호는 맨 뒤 점선 보조 버튼 ‘☎ 기존 번호(확인 필요)’, 연락처 칸에 ‘현재 운영 여부 확인 전’ |

작성 원칙

- `criteria`가 있으면 `amount`를 두지 않아요(지원 범위는 한 곳에만). 숫자·날짜·연락처는 원래 문장의 것을 그대로 옮겨요.
- 확인 요청 문구(‘○○에 확인하세요’)는 `change.text` 한 곳에 모아요. `criteria` 값에는 넣지 않아요(확인 수준은 기준 이름이 알려요). 신청 방법(`apply`)의 ‘문의하세요’는 경로 안내라 따로예요.
- 같은 문장을 `sum`·`change.text`·`eligibility`·`timing`·`documents`·`caution`에 되풀이하지 않아요.
- 실제 지원 정보가 바뀌지 않은 구조 정리라면 공개 업데이트(`UPDATES`)를 추가하지 않아요.
- `tools/check-data.js`가 형식·날짜·순서·중복을, `tools/check-support-structure.js`가 화면 규칙과 바꾼 카드의 숫자 보존을, `tools/release-browser-qa.js`가 16개 지역 실제 화면을 확인해요.
- 전국 16개 지역 정보 점검(주간 전국 탐색·4주 순환 상세 점검)은 [docs/maintenance/information-review-guide.md](docs/maintenance/information-review-guide.md)를 따르고, 지역별 현황은 `docs/audit/national-review-status.json`에 적어 `node tools/check-national-review.js`로 확인해요.

## 운영자용: 일상 점검

```bash
node tools/check-all.js
```

데이터 검사 → 공식 링크 검사 → 운영 리포트 생성을 차례로 하고 마지막에 이렇게 보여 줘요.

```
DATA       PASS (오류 0 · 주의 1)
LINKS      PASS (112개)
REPORT     GENERATED (docs/maintenance-report.md)
WARNINGS   1
STATUS     PASS
```

- `STATUS PASS`: 데이터 오류 없음 · 끊긴 링크 없음 · 리포트 생성. 이때만 종료 코드 0이에요.
- `STATUS FAIL`: 데이터 오류, 끊긴 링크, 도구 실행 오류, 리포트 생성 실패 중 하나라도 있으면(실패한 도구의 출력을 아래에 보여 줘요).
- `STATUS INCOMPLETE`: `--skip-links`로 링크 점검을 건너뛰었거나 네트워크 문제로 접속 확인을 못 했을 때. 다시 실행하세요.
- 다음에 할 일은 `docs/maintenance-report.md`의 **다음 점검 항목**을 보면 돼요(재확인일 지남 → 재검토 필요 → 오래된 정보 → 30·90일 내 예정 → 지역 gap 순).

개별 명령

| 명령 | 하는 일 |
| --- | --- |
| `node tools/check-data.js` | 데이터 형식·출처·관할·번호·최신성·공유 주소·지역 gap 데이터 검사. 오류가 있으면 종료 코드 1 |
| `node tools/check-links.js` | 데이터의 모든 https 주소에 접속해 정상·이동·확인 필요·끊김으로 나눠요. 끊김이 있으면 종료 코드 1 |
| `node tools/generate-maintenance-report.js` | 위 두 검사를 실행하고(또는 `--data`·`--links` 결과를 받아) `docs/maintenance-report.md`를 다시 만들어요. `--skip-links`로 링크 점검 생략 |
| `CHECK_TODAY=2027-02-10 node tools/generate-maintenance-report.js --skip-links --out=미리보기.md` | 앞으로의 날짜 기준으로 뜰 점검 항목 미리 보기 |

- 지역 gap(정보 깊이)은 `tools/data/regional-gaps.js` 한곳에서만 고쳐요. 리포트의 표와 다음 점검 항목이 여기서 만들어지고, `check-data.js`가 근거(evidence)가 실제 지원 항목을 가리키는지 확인해요.
- 매년 새 학년도 전후에는 `docs/annual-maintenance-checklist.md`를 따라 갱신해요.
- 리포트는 공개 화면에 연결하지 않아요(저장소 문서로만 봐요).

### 배포 전 점검

실제로 쓰는 명령이에요(외부 패키지 설치 없이 Node 18 이상).

```bash
node tools/check-data.js
```

```bash
node tools/check-links.js
```

```bash
git diff --check
```

- `check-data.js`: 아래 항목 + 최신성(날짜 형식·미래 날짜·오래된 확인·재확인일·`reviewStatus`) + 공유 주소(지역 id, 주소에 쓰는 id 형식, 모든 지역 × 화면 × 항목의 ‘주소 만들기 → 읽기’ 왕복, 받는 사람의 저장 지역 유지, 잘못된 값 무시) + asset version 일치. 마지막 ‘요약’ 줄에서 상황 38·그룹 11·오류·주의 수를 한 번에 봐요.
- `check-links.js`: 데이터에 적힌 모든 https 주소에 접속해요. 정상·이동(redirect)·확인 필요(401·403·5xx·시간 초과 — 공공기관 서버가 자동 접속을 막는 경우가 많아 브라우저로 확인)·끊김(404·410·없는 도메인·‘존재하지 않는 게시물’ 안내 페이지)으로 나눠요. 끊김이 있으면 종료 코드 1. `--only=incheon`, `--timeout=20000`, `--json=결과.json` 옵션이 있어요.
  - 일부 기관 서버(울산 `use.go.kr`, 인천 `seobu.ice.go.kr` 등)는 중간 인증서를 보내지 않아 Node가 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`로 ‘확인 필요’를 표시해요(브라우저·curl은 정상).
    그 서버 인증서의 ‘CA Issuers’ 주소에서 받은 Sectigo 중간 인증서(PEM)를 `NODE_EXTRA_CA_CERTS=파일 node tools/check-all.js`로 넘기면 실제 상태를 확인할 수 있어요. 검사 규칙은 바꾸지 않아요.
  - 경남 교육지원청 누리집처럼 처음 접속하면 SSO 확인 주소로 보냈다가 쿠키를 받은 뒤 돌려보내는 곳이 있어요. 그래서 이동(redirect)은 최대 10번까지 직접 따라가며 **그 한 번의 확인 안에서 받은 쿠키만** 다시 보내요(인증서 검증은 그대로).
- `git diff --check`: 공백 오류 확인.
- 세 가지를 한 번에: `node tools/check-all.js`(위 ‘운영자용: 일상 점검’).

필수 항목·출처 번호·확인일 형식, 교육지원청 관할 중복·누락(`expectedAreas`와 비교), 전화번호 형식, 지역 간 전화번호 혼입,
지원 항목의 유형 연결, 세부 상황의 큰 상황 연결, 신청·안내 링크의 https·공식 도메인, 출처의 `uses`와 공통 근거의 지역 자료 혼입,
공통 데이터의 지역 번호, 권리·지원 id 중복·신분 범위 값·‘놓치기 쉬워요’ 개수, 공통 문장의 금액·지역 이름·지역 사업명,
‘자동 승인·지급’ 같은 오해 표현, 특별휴가 ‘범위에서 부여’·휴직 ‘검토’ 표현, 상황 → 권리 연결·회복 경로·홈 카드 id,
지역 `benefits`·`highlights`의 id·출처, 숫자 정보의 출처, 다른 지역 사업명 혼입, 출처의 `region`,
5메뉴 순서, 회복·보호에 외부 지원이 섞였는지, 제도 묶음·공식 근거 id, 단계별 바로가기·홈 입구 id, 지원 유형의 공통 기준·회복·보호 연결, 지원 항목 area(배열 포함)를 검사해요.
문제가 있으면 종료 코드 1로 끝나요. 보호·지원 상세화 근거와 최신화 기록은 `docs/protection-support-audit-2026.md`(1차)와 `docs/rights-benefits-audit-2026.md`(2차: 병가·휴직·공무상 요양·전보·신분별 차이)에, 5메뉴 정보구조는 `docs/ia-5-menu-2026.md`에, 지역별 정보 깊이 비교는 `docs/regional-gap-audit-2026.md`에, 6개 지역(서울~강원) 연락처·금액·관할 정확도 감사는 `docs/regional-accuracy-audit-2026-10-07.md`에, 그 뒤 추가한 지역의 검증은 `docs/ulsan-regional-accuracy-audit.md`·`docs/jeonbuk-regional-accuracy-audit.md`·`docs/gyeongnam-regional-accuracy-audit.md`·`docs/jeju-regional-accuracy-audit.md`·`docs/daegu-regional-accuracy-audit.md`·`docs/daejeon-regional-accuracy-audit.md`에 있어요(감사 문서는 그 시점의 기록이라 고쳐 쓰지 않아요). 12개 지역·공통 법령 최종 정확성 감사(2026-10-23~26)는 `docs/12-region-final-accuracy-audit-2026-10-26.md`에, 그 전 선택 항목 독립 교차검증은 `docs/official-source-spotcheck-2026-10-23.md`에 있어요. 12개 지역 연례 갱신 절차와 경남·제주·대구·대전 미확인·충돌 항목 추적은 `docs/annual-maintenance-checklist.md`에 있어요.

## 로컬에서 확인하기

`index.html`을 파일로 바로 열어도 대부분 동작하지만, 실제 배포와 같게 보려면 간단한 정적 서버를 쓰세요.

```bash
npx serve .
```

주소 뒤에 `?region=seoul`처럼 붙이면 그 지역으로 바로 열려요.

## 뒤로가기·앞으로가기

상단 5개 메뉴 이동은 History API(`pushState`·`popstate`)로 브라우저 뒤로가기·앞으로가기와 이어져요. 라우터나 경로(path) 주소는 쓰지 않아요.

- 주소는 쿼리(`?region=…&page=…`)만 바꿔요(경로 주소 없음). 그래서 정적 호스팅에서 새로고침해도 404가 나지 않고, 새로고침하면 보던 화면이 다시 열려요.
- 다른 메뉴로 가면 기록을 하나 쌓고(`push`), 같은 메뉴 안 이동은 현재 기록만 바꿔요(`replace`). 처음 들어올 때는 `replaceState`로 현재 화면만 등록해요.
- 기록에는 메뉴와 그 메뉴에서 펼친 것(대응 절차 단계·회복·보호 제도·지원 유형)과 스크롤 위치만 담아요. 지역은 localStorage, 체크는 체크 저장소가 그대로 맡아요.
- 뒤로가기로 복원하는 중에는 기록을 쌓지 않아 기록이 꼬이지 않아요. 검색어 입력은 기록을 만들지 않아요(한글 입력 영향 없음).

### 지역 다시 선택(지역 선택 화면 다시 열기)

홈 연락처 카드의 ‘현재 지역 ○○ · 지역 다시 선택 ›’과 헤더 지역 목록 맨 아래 ‘지역 선택 화면 열기’(모든 메뉴)는 처음 방문 때의 지역 선택 화면(`renderLanding`)을 그대로 다시 열어요(`App.openRegionChooser(초점 돌려줄 버튼 id)`). 따로 만든 화면은 없어요.

- 여는 것만으로는 저장된 지역·체크·교육지원청 선택을 바꾸지 않아요. 기록을 하나 쌓아(`history.state.chooser`) 브라우저 뒤로가기·‘○○ 안내로 돌아가기’·Esc로 연 화면(홈 또는 다른 메뉴)에 돌아와요(돌아온 뒤 연 버튼 — ‘지역 다시 선택’ 또는 헤더 지역 버튼 — 에 초점).
- 다른 지역을 고르면 그 선택 화면 기록을 새 지역 홈으로 바꾸고(`setRegion(id, true)`) 저장해요. 뒤로가기는 이전 지역 홈이에요(저장된 지역도 함께 돌아가요, 헤더 지역 변경과 같아요). 교육지원청 선택(`area`)·관련 지원 묶음은 지역이 바뀔 때만 초기화해요.
- 지금 지역을 다시 고르면 저장값은 그대로 두고 원래 홈으로 돌아가요(같은 홈이 기록에 두 번 쌓이지 않아요).
- 선택 화면의 ‘공통 대응 먼저 보기’는 그 탭만 공통 화면(`region=common`)으로 보여 주고 저장된 지역은 지우지 않아요. 공통 화면 기록으로 뒤로·앞으로 돌아가도 저장된 지역은 지우지 않아요(‘미선택’은 저장하지 않는 규칙).
- 처음 방문(저장된 지역도 주소의 `region`도 없음)은 예전과 같아요. 현재 지역 표시와 돌아가기는 지역이 있을 때만 보여요.
- 카드 칸 수는 화면 너비로만 정해요: 1024px 이상 5칸, 769~1023px 4칸, 481~768px 3칸, 301~480px 2칸, 300px 이하 한 열(15곳이면 5·5·5 / 4·4·4·3 / 3·3·3·3·3 / 2·2·2·2·2·2·2·1). 마지막 줄은 덜 차도 되고, 앞 줄은 모두 꽉 차야 해요. `tools/ui-check.js`가 줄 채움·지역명 줄바꿈·누르는 영역(44px)·넘침을, `tools/release-browser-qa.js`가 375·480·768·769·1024·1280·1440px × 글자 100·200%에서 같은 항목을 확인해요.
- 화면에 보이는 지역 순서는 가나다순(`REGION_LIST`)이에요. 지역 선택 카드·헤더 지역 목록·공통 화면의 지역 버튼이 같은 순서를 쓰고, 데이터 등록 순서(`REGION_ORDER`)·지역 id·공유 주소는 그대로예요. 줄마다 카드 수 차이는 1개 이내여야 해요. 지역 수가 바뀌면 `tools/ui-check.js`의 ‘지역 선택 줄 균형’이 한 장만 남는 줄을 알려 줘요.

## 공유 링크·인쇄·비교·행동 체크

- **공유 링크**: 주소에는 공유할 수 있는 핵심 상태만 넣어요(경로 라우팅 없음 → 새로고침해도 404 없음).
  - `?region=incheon&page=care&benefit=special-leave` (회복·보호 제도) · `?region=common&page=care&compare=leave` (비교표)
  - `?region=seoul&page=guide&situ=physical-assault` (상황) · `?region=gyeonggi&page=support&type=legal` (지원 유형) · `?region=common&page=proc&step=2` (대응 절차 단계)
  - **링크 복사·인쇄·주소창의 주소에는 지역을 늘 적어요.** 시·도는 그 id, 공통(지역 미선택)은 `region=common`(내부에서는 지역 없음 `null`). 그래서 받는 사람이 다른 지역을 저장해 두었어도 보낸 사람이 보던 지역 그대로 열려요.
  - 공유 받은 주소의 지역은 그 탭 화면에만 적용하고, 받는 사람이 저장해 둔 지역은 덮어쓰지 않아요(저장된 지역이 없을 때만 그 시·도를 저장). 주소 없이 들어오는 일반 진입은 지금처럼 저장된 지역으로 열려요.
  - `region`이 없는 예전 주소는 보는 사람이 저장해 둔 지역(없으면 공통)으로 보여요. 알 수 없는 값(`region=mars` 등)은 무시하고 기본 화면으로 가요. `common`은 지역 id로 쓸 수 없어요(점검 도구가 확인).
  - 검색어·체크·스크롤·사소한 펼침 상태는 주소에 넣지 않아요(탐색 중 세부 상태는 `history.state`).
  - 다른 메뉴로 가거나 지역을 바꾸면 기록을 쌓고(`pushState`), 같은 메뉴 안에서 제도를 펼치거나 유형을 바꾸면 주소만 바꿔요(`replaceState`). 뒤로가기 복원 중에는 기록을 쌓지 않아요.
- **링크 복사·인쇄하기**: 제도·상황·지원 유형·대응 단계 상세 아래의 작은 도구 묶음. 인쇄하기는 그 상세만 A4로 인쇄해요(`@media print`, 상단에 서비스 이름·항목·지역 기준·날짜·공유 주소).
- **비교표**: `COMPARISONS`(휴가·병가, 질병휴직). 칸 내용은 모두 `BENEFITS`에서 가져와요(숫자를 두 군데 적지 않기). 넓은 화면은 표, 좁은 화면은 항목별 카드.
- **행동 체크**: 제도의 ‘지금 확인해 볼 일’(`BENEFITS[].actions`)과 핵심 상황의 ‘지금 해볼 일’(`SITU_ACTIONS`). 제출 서류 목록이 아니라 스스로 확인할 항목이에요.

## Branding

브랜드 이미지는 `assets/brand/` 한 곳에서만 관리해요. 로고 디자인(심볼 형태·글자·색)은 확정본이에요.

| 파일 | 쓰는 곳 | 크기 |
| --- | --- | --- |
| `assets/brand/logo-horizontal.png` | PC 헤더(1024px 이상), 높이 40px로 표시 | 636×160, 투명 배경 |
| `assets/brand/logo-symbol.png` | 모바일·좁은 화면 헤더(1023px 이하)와 지역 선택 첫 화면, 높이 30px + 글자 ‘선생님 곁에’ | 138×128, 투명 배경 |
| `assets/brand/favicon-32.png` | 브라우저 탭 아이콘(`index.html`의 `<link rel="icon">`) | 32×32, 투명 배경 |
| `assets/brand/og-share.png` | 카카오톡·SNS 링크 미리보기(Open Graph·Twitter Card, 모든 공유 주소에 같은 카드) | 1200×630 |
| `assets/brand/source/*.png` | 위 세 파일을 만든 고해상도 원본(사이트는 읽지 않아요) | 2172×724, 1254×1254 |

- 웹용 파일은 원본에서 투명 여백만 잘라 내고(눈에 보이지 않는 알파 5% 미만 잡티 포함) 비율 그대로 줄인 거예요. 로고를 바꾸면 `source/`의 원본을 바꾼 뒤 같은 방법으로 다시 만들어요.
- 헤더 로고 버튼의 이름은 `aria-label="선생님 곁에 홈"` 하나로만 읽혀요(이미지는 `alt=""`). 누르면 `App.nav('home')`으로 홈에 가요(새로고침 없음).
- 규칙: 비율 변경 금지 · 임의 색상 변경 금지 · 그림자·테두리·배경 상자 추가 금지 · 브랜드 이미지는 `assets/brand/`에서만 관리(루트에 두지 않기). 서비스 안내·홈 히어로·인쇄에는 로고를 반복하지 않아요(헤더가 대표 브랜딩).
- `node tools/check-data.js`가 `index.html`·`app.js`가 가리키는 `assets/` 파일이 실제로 있는지 확인해요.

## 의견 받기

서비스 안내 오른쪽의 ‘의견을 들려주세요’ 카드([도움이 되었어요] [보완이 필요해요] · 의견 보내기 · 개인정보 안내)와, 상황·제도·지원 유형 상세 아래의 한 줄 ‘의견 보내기’ 링크를 만들어 두었어요. 관리하는 공식 양식(Google 설문) 주소가 아직 없어 **지금은 둘 다 보이지 않아요**(빈 버튼·‘준비 중’ 표시 없음).

- 연결: `data/common.js`의 `FEEDBACK_URL`(양식 주소)과 `FEEDBACK_FIELDS`(미리 채우기 entry 번호) 두 곳만 고쳐요. 자세한 순서는 `docs/feedback-form-spec.md` 5절.
- 미리 채우는 값: 의견 종류(`helpful`·`needs-improvement`·`general`), 지역(공통은 `common`), 화면, 항목 id, 공유 주소. 공유 주소 함수(`shareParamsOf`)에서 그대로 가져와요. 검색어·체크·입력 내용은 보내지 않아요.
- 점검 도구가 주소 도메인(`docs.google.com/forms`·`forms.gle`)과 entry 형식을 확인해요. 분석·추적 코드는 넣지 않아요. 별도 서버도 만들지 않아요.

## 저장하는 정보

아래는 사용자 기기의 localStorage에만 저장돼요(서버 전송 없음).

- `teacher-care-region`: 선택한 지역 id(알 수 없는 값이면 무시하고 지워요). 공유 받은 주소의 지역으로 덮어쓰지 않아요
- `teacher-care-action-checks-v1`: 행동 체크 `{ 'benefit:제도id.항목id': true, 'situ:상황id.항목id': true }`(체크 여부만, 사건 내용은 저장하지 않아요)
- `teacher-care-procedure-checks-v1`: 대응 절차 진행 체크 `{ '단계번호.항목id': true }`. 항목 id(`STEP_DETAIL[].checks[].id`)는 문구를 고쳐도 바꾸지 마세요.
- 예전 체크리스트 키(`teacher-care-checks`, `icn-gyeote-checks`)는 삭제된 목록의 순번으로 저장돼 새 항목과 맞지 않아 옮기지 않고 지워요.
- `teacher-care-notice-hidden-v1`: 공지 id별 숨김(7일·계속). `teacher-care-stat-day-v1`: 오늘 첫 방문 여부를 가리는 날짜 하나(탭 세션에는 `teacher-care-stat-session-v1`·`teacher-care-notice-session-v1` 표시만).

서버로 보내는 것은 집계 이용 통계뿐이에요(`stats.js` → `api/collect.js`): 본 화면·펼친 항목의 id, 고른 지역 id, 기기 종류, 유입 경로 범주. 서버는 날짜별 건수만 더하고 IP·쿠키·주소 전체·입력 내용은 저장하지 않아요. 브라우저의 추적 거부(GPC·DNT)를 켜면 보내지 않아요. 날짜별 건수(개인 식별 정보 없음)는 서비스 운영 기록으로 영구 보존해요(2026-12-16부터, 자동 삭제 없음). 자세한 기준은 `docs/admin-operations.md` 6절.

## 업데이트 알림·내역

선생님에게 알릴 **지원 정보 변경**(지역 추가, 법령·대응 절차·지원 대상·신청 기한·금액·연락처 변경)은 `data/updates.js`의 `UPDATES` 맨 위에 추가해요. UI/UX·디자인·접근성·버튼 변경은 `visibility: 'internal'`로 원본 기술 이력에 남기고 공개 목록·알림에서는 제외해요. 날짜·제목을 다른 파일에 다시 적지 않아요.

이 목록 하나로 아래 네 곳이 함께 바뀌어요.
- **PC 헤더(921px 이상):** 지역 선택 옆 작은 ‘업데이트 MM.DD’ 버튼. 새 업데이트를 아직 열어 보지 않았으면 점과 ‘새’ 글자가 붙어요.
- **헤더 아래 한 줄:** `showBanner: true`인 큰 업데이트는 PC·모바일 모두 얇은 안내바(닫기 가능)로 보여요. 그 밖에는 헤더 버튼이 숨는 좁은 화면(920px 이하: 휴대폰·태블릿 세로)에서만, 새 업데이트가 있을 때 ‘새 업데이트’ 한 줄을 보여 줘요.
- **지원 정보 변경 내역 창:** 누를 때만 열려요(자동으로 뜨지 않아요). 주소·뒤로가기 기록은 바꾸지 않아요.
- **공통 하단(서비스 안내):** 최근 공개 지원 정보 변경 한 건, 기준일·지원 시·도 수, ‘지원 정보 변경 내역 보기’.

규칙
- `type`은 `첫 공개`·`지역 확대`·`정보 수정`·`기능 개선`·`중요 안내` 중 하나예요. `기능 개선`은 내부 기술 기록으로만 둬요(`visibility: 'internal'`). 기존 공개 기록의 id는 삭제하거나 바꾸지 않아요.
- `showBanner`는 여러 지역의 추가, 중요한 법령·지원 조건 변경처럼 확인할 필요가 큰 **내용 변경**에만 써요.
  - 연락처·신청 경로·법령 등의 실제 변경은 공개 내역에, CSS·아이콘·레이아웃·버튼·내부 정리는 비공개 기술 이력에만 기록해요.
  - `bannerUntil`로 안내바 기간을 정할 수 있어요.
- 실제로 반영한 날짜만 적고, 끝나지 않은 작업을 미리 적지 않아요. 전화번호는 내역 문장에 적지 않아요.
- 한 번 공개한 `id`는 바꾸지 않아요. 읽음·닫음 상태가 `id`로 저장돼요. 나중에 `date`나 문구를 고쳐도 `id`는 그대로 둬요(그래야 이미 읽은 사람에게 ‘새 업데이트’가 다시 뜨지 않아요).
  - 이 기기의 localStorage `teacher-care-update-seen`: 마지막으로 연 최신 id
  - 이 기기의 localStorage `teacher-care-update-banner-closed`: 닫은 안내바 id
- `node tools/check-data.js`가 id·날짜(최신순, 미래 날짜 금지)·type·visibility·안내바 필드·전화번호 및 공개 내역 존재 여부를 확인해요.

## 운영자 공지·대시보드

공지는 코드를 고치거나 다시 배포하지 않고 운영자 화면에서 쓰고 게시해요(1분 안에 반영). `data/updates.js`의 지원 정보 변경 내역과는 별개예요(그대로 유지).
설정·사용법·통계 기준·비용은 [`docs/admin-operations.md`](docs/admin-operations.md).

- 운영자 화면: https://teacher-care-admin.vercel.app/ — Vercel에 로그인된 브라우저로 열면 바로 들어와요(별도 비밀번호 없음, Vercel 팀 구성원만).
- 로컬: `node tools/dev-server.js`(공개 4300·운영자 4310, 메모리 저장소, 로컬만 비밀번호 방식)
- 점검: `node tools/check-admin.js`, `node tools/notice-browser-qa.js`, `node tools/sync-admin-shared.js --check`, `node tools/build-catalog.js --check`

## 만든 사람 표시

공통 하단 서비스 안내의 맨 끝과 업데이트 내역 창 맨 아래에만 ‘만든 사람 · 진진쌤 ↗’ 한 줄을 작은 글자로 보여 줘요. 누르면 블로그가 새 창으로 열려요.

- 별칭·주소는 `data/common.js`의 `SITE_AUTHOR` 한 곳에서만 고쳐요(두 위치가 함께 바뀌어요).
- 헤더·첫 화면·하단 메뉴에는 넣지 않아요. 프로필·소개·홍보 문구도 두지 않아요.
- 공개 별칭과 공개 블로그 주소만 적어요. 실명·학교·연락처·계정 정보는 넣지 않아요.
- 이 표시를 바꾸는 것만으로는 업데이트 내역에 항목을 추가하지 않아요.
- `node tools/check-data.js`가 `SITE_AUTHOR`에 `name`·`blogUrl`(https)만 있는지 확인해요.

## 배포

**배포할 때마다 asset version을 올려요.** `index.html`의 `<meta name="asset-version" content="YYYYMMDD-n">`과 로컬 CSS·JS 태그의 `?v=` 값을 모두 같은 새 값으로 바꿔요(예: `20261003-2` → `20261004-1`). 브라우저가 예전 `app.js`와 새 데이터를 섞어 쓰지 않게 하려는 거예요. `node tools/check-data.js`가 값이 모두 같은지 확인해요.

배포 순서: `node tools/check-all.js`(데이터·링크·리포트) → `git diff --check` → asset version 올리기 → 커밋 → 검토된 PR을 `main`에 병합(운영자 승인, squash 1회) → Vercel Production 배포 확인 → https://teacher-care.vercel.app/ 에서 확인.

| 구분 | 주소 | 배포 방식 |
| --- | --- | --- |
| Production(대표, 교사에게 공유) | https://teacher-care.vercel.app/ | Vercel 프로젝트 `teacher-care`가 GitHub `main`에 연결돼 있어 push하면 자동 배포 |
| Preview(검토용) | PR마다 Vercel이 만드는 배포별 주소 | PR push 시 자동. 교사에게 공유하지 않아요 |

**Vercel 단일 운영 정책(2026-11-08)**
- 교사에게 공유하고 운영 검증·롤백하는 곳은 **Vercel Production `https://teacher-care.vercel.app/` 하나**예요.
- GitHub Pages: 2026-11-08 비활성화(저장소 Settings → Pages). `https://sinjhon1245-cell.github.io/teacher-care/`는 404이고, 지난 배포 기록(Environments → github-pages)은 보존해요. `.nojekyll`은 기록을 위해 남겨 둬요. 다시 켜지 않아요.
- Netlify `icnteachercare`: 2026-11-08 프로젝트 비활성화(Disable project). `icnteachercare.netlify.app`은 404이고, 프로젝트·배포 기록은 보존해요. 다시 켜지 않아요. PR에 붙는 Netlify 검사는 참고용이에요.
- 롤백: Vercel Deployments에서 직전 정상 Production을 **Instant Rollback** + `main`에 `git revert`(asset version 새로 발급). force push·reset은 쓰지 않아요.

- Vercel 설정: Framework Preset **Other**, Root Directory 저장소 루트, Build Command·Output Directory 없음. `vercel.json`은 두지 않아요(경로 라우팅 없이 `?page=…&region=…` 쿼리만 써서 rewrite가 필요 없어요).
- 공유 링크·인쇄 머리글·의견 양식의 주소는 지금 열린 주소(`location.origin + location.pathname`)로 만들어요. 운영 주소에서 복사하면 `https://teacher-care.vercel.app/?region=…`가 돼요(특정 주소를 코드에 적지 않아요).
- 지역·체크 저장(localStorage)은 주소(origin)마다 따로예요. 예전 GitHub Pages·Netlify 주소에서 저장한 값은 Vercel로 옮겨지지 않아요(옮기지 않아요).
- Vercel의 배포별 주소(`teacher-care-<해시>-….vercel.app`)는 Vercel 기본 보호로 로그인이 필요해요. 공유는 대표 주소만 써요.
- 작업은 기능 브랜치에서 하고 검토 후 `main`에 합쳐요. force push는 하지 않아요.
