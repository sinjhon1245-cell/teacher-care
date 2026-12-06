# 교육활동 보호 정보 후속 검토 — 2026-12-06

## 검토 범위
- 기준: 2026-12-06 (Asia/Seoul)
- 저장소: `sinjhon1245-cell/teacher-care`
- 기준 main: `0a6b1bcc5ed6bac7792b9fbeeaec1d009cd31dbf`
- 검토 브랜치: `maintenance/weekly-20261205`
- 운영 공개 이력(`UPDATES`)은 수정하지 않음. 이번 문서는 내부 감사 기록이며 실제 운영 공개일을 만들지 않음.

## 이번 실행에서 확인한 GitHub 상태
- 기존 Draft PR #49가 `maintenance/weekly-20261205`를 main 대상으로 열어 둔 상태임.
- PR #49 head 당시 `460909e6e7f60f22c776866c8b016f8384a4dcf6`, base main `0a6b1bcc5ed6bac7792b9fbeeaec1d009cd31dbf`.
- 기존 PR #49의 Vercel Preview 검사는 READY.
- PR #49의 GitHub Actions:
  - Public updates and data regression: 성공.
  - Full legal and release regression의 content-and-links: 성공.
  - responsive-browser: 실패. 360px, 100%에서 업데이트 내역 대화상자 안의 긴 상세 항목 9개가 오른쪽 화면 밖으로 넘침. 나머지 13개 너비의 UI 조합은 오류 0으로 로그에 기록됨. 200% 텍스트 확대 11개 너비도 오류 0.
- 실패 원인 로그: 상세 목록 항목이 x=54~460px로 렌더링되며 360px 화면 밖으로 넘침. 원인 후보는 긴 URL·문장 및 grid/list item의 최소 너비 처리. CSS 수정 후 재실행 필요.

## 이번 브랜치의 변경 사항
- `data/common.js`: 2026-11-26 정부 정책 발표를 2027년 예정·미시행 정책으로 분리해 공통 법률비용 안내에 연결하는 제안.
- `data/regions/incheon.js`: 2026-11-26 인천교육청 보도자료에서 확인된 보호조치 비용 지원 대상 확대 및 진단서·소견서 발급비 포함 내용을 개정 안내에 반영하는 제안. 보도자료에서 안내한 경과조치와 첨부 고시 원문 미대조 범위를 구분해야 함.
- 주의: 인천 지역 전체 `verifiedAt`, `areasVerifiedAt`, 연락처 확인일은 이번 일부 검토만으로 갱신하지 않음. 고시 첨부 원문을 직접 대조하기 전 지원 한도·중복지원·신청기한을 확정하지 않음.

## 공식 1차 근거 및 확인 범위
1. 국가법령정보센터, 교원지위법 법률 제21717호(2026-12-03 시행)
   - URL: https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=286357&efYd=20261203
   - 확인 범위: 법령 식별정보·시행일과 2026-12-03 시행 기록.
2. 인천광역시교육청, 2026-11-26 피해 교원 보호 확대 보도자료
   - URL: https://www.ice.go.kr/ice/na/ntt/selectNttInfo.do?bbsAllView=Y&bbsId=1519&mi=&nttSn=3389667
   - 확인 범위: 게시물과 안내된 주요 변경사항. 본문상 학교장 인정 교원 대상 확대, 진단서·소견서 발급비 포함, 학교장 의견서 및 개정 전 접수·이미 지급·구상권 관련 경과 안내.
3. 인천광역시교육청 고시 제2026-477호 게시물
   - URL: https://gotoschool.ice.go.kr/ice/na/ntt/selectNttInfo.do?bbsAllView=Y&bbsId=1772&mi=&nttSn=3389771
   - 확인 범위: 2026-11-27 게시 및 첨부 존재. 첨부 HWP 전문의 세부 금액·중복 제한·신청기한·접수 절차를 이번 실행에서 독립적으로 대조하지 못함.
4. 인천광역시의회 교육위원회, 영종·검단교육지원청 신설 조례안 원안 가결 보도(2026-11-18)
   - URL: https://www.icouncil.go.kr/committee/bbs/bbsMsgDetail.do?bcd=report&cmcode=C601&msg_seq=4413&pgdiv=site2
   - 확인 범위: 교육위원회 원안 가결. 본회의 의결·공포 여부는 확인하지 못했으므로 기존 교육지원청 관할을 유지.
5. 관계부처 합동, 교원 대상 무고성 아동학대 신고 제도개선 방안(2026-11-26)
   - URL: https://www.korea.kr/briefing/pressReleaseView.do?newsId=156791236
   - 확인 범위: 정부 정책 발표. 2027년 변호사비 지원 한도 상향은 예정 정책이며 현행 지역 약관의 확정 보장한도로 취급하지 않음.

## 미해결 고위험 항목 — 기존 상태 유지
- 경기: 2026-12-01 개정 교원보호공제 약관의 공식 원문을 확보·대조하지 못함. 보도된 300만 원 한도 등을 확정값으로 승격하지 않음.
- 충남: 신청기한 6개월/1년, 지원액 기본 100만 원/총 200만 원의 공식 자료 충돌 미해결. 기존 review-needed 유지.
- 경남: 보호조치 비용 10일 신청기한의 현행 고시 효력 미확정. 기존 review-needed 유지.
- 전남광주: 통합 이후 기존 광주권·전남권 공제 약관의 승계·적용 범위, 신청 대상·금액·접수처 미확정.
- 강원: 삼척·평창·양구 교육지원청의 담당 직통번호를 공식 최신 업무분장에서 확인하지 못함. 도교육청 교육활동보호팀 문의 경로 유지.
- 제주: 2026년 정신건강의학과 진료비 집중 청구 12월 1~7일, 연 최대 50만 원으로 저장된 안내가 있으나 이번 실행에서 잔여 예산·연장 공지는 재확인하지 못함. 마감일 임박 안내 유지.
- 경남: 2026년 교직원 마음건강 사업 저장 종료일 12월 10일. 연장·잔여 예산은 미확인.

## 데이터 최신성 원칙
- 전체 사업·연락처·관할을 재검증하지 않은 지역의 `verifiedAt`, `contactsVerifiedAt`, `areasVerifiedAt`는 갱신하지 않음.
- 개별 출처의 `verifiedAt`도 해당 URL 원문을 실제 재확인한 경우에만 갱신.
- `reviewBy` 경과는 사업 종료와 동일하지 않음.
- 실제 공개된 정보 변경만 `UPDATES`에 기록. 사전 검토·미배포 수정은 공개 변경 이력에 추가하지 않음.

## 다음 검증 게이트
1. 인천 고시 제2026-477호 첨부 HWP 전문과 종전 고시 신구대비표 직접 대조.
2. 경기 학교안전공제회 2026-12-01 시행 약관 원문 확보.
3. 수정 브랜치에서 `node tools/check-data.js`, `node tools/check-support-structure.js`, `node tools/check-public-updates.js`, `node tools/check-links.js` 실행.
4. 360px 업데이트 대화상자 overflow 수정 후 `node tools/release-browser-qa.js` 재실행.
5. 모든 검사 통과 및 공식 근거 대조 완료 전에는 main 병합·Production 배포·정책 확정 금지.
