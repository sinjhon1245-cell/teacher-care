# 2026-11-28 주간 정기점검 및 2026-12-02 후속 확인

- 정기점검일: 2026-11-28. 후속 확인일: 2026-12-02 (KST).
- 범위: 기존 16개 지역 등록 데이터의 `validUntil`/`reviewBy` 훑기, 우선 검토 항목의 공식 검색/열람 시도, 출처 및 CI 오류 수정. 16개 지역 192개 카드의 모든 신청 조건을 원문과 다시 대조한 것은 아님.
- 판정: 초기 확인에서는 대규모 변경이 없었으나 추가 검색에서 인천 보호조치 대상 확대(11/26 공식 발표)와 경기 공제 개정(12/1 시행 보도)을 확인해 판단을 수정. 충남 기존 안내 보완과 전남권 출처 접근 문제에도 대응. 전체 검증일/사업 기한은 임의로 갱신하지 않음.
- 배포: 브랜치 변경은 운영 반영과 구별. 최종 배포 SHA 및 공개일은 실제 배포 후 확인.

## 공식 근거와 판단

| 대상 | 12/2 확인 내용 | 처리 |
|---|---|---|
| 충남 | 11/28 웹 안내 확인분(치유 대상·서류·중복 제한) 유지. 12/2 직접 열람 재시도 실패. 6개월/1년, 100만/200만 원 차이 미해소 | 확인일을 12/2로 갱신하지 않음. 신청 전 담당센터 확인 유지 |
| 경남 | [센터 공식 홈](https://www.gne.go.kr/forteacher/index.do) 및 [상담 안내](https://www.gne.go.kr/forteacher/counseling/use.jsp) 확인: 9/18 외부연계 및 기본계획 자료 게시, 비용 담당 센터 권역 구분 유지. 외부연계 세부 원문 직접 열람 실패. 10일 고시 효력 미확정 | 금액·기한·reviewBy 변경하지 않음. 12월 초 청구일 담당센터 문의 |
| 인천 | [현행 조례](https://www.law.go.kr/ordinInfoP.do?ordinSeq=2173227) 2026-10-06 시행본 및 [시의회 회의록](https://record.icouncil.go.kr/) 확인. 12/1 언론 보도도 교육위 가결 및 2027-03-01 신설 예정 상태. 본회의 최종 의결·공포 근거는 확인 못함 | 현행 관할 유지, 새 지원청 전화번호 미등록 |
| 전남·광주 | 11/28 CI에서 기존 전남권 도메인 5건 반복 DNS 실패. 12/2 검색 도구에서 jge.go.kr의 과거 페이지 스냅샷 일부 열람(아래). 새 접수 경로와 통합 후 적용 조건 미확정 | 끊긴 공개 링크 제거, 원문 열람 불가 상태 및 과거 확인일 유지. 기존 통합 교육청 교육지원청 목록으로 문의 안내. 광주권과 혼동하지 않음 |
| 강원 | 기존 치료비 청구 서류 11/30까지. [기존 공식 안내](https://www.gwe.go.kr/main/bbs/view.do?key=m2307211167413&bbsSn=50815) 12/2 열람 실패 | 기존 validUntil 유지. 화면의 날짜 기반 기간 확인 경고 적용. 연장·2027 사업 미확정 |
| 법령 | [법률 제21717호 개정문](https://www.law.go.kr/lsInfoP.do?lsiSeq=286357&viewCls=lsRvsDocInfoR): 2026-12-03 시행. 제19조 비대면 명시, 부당 민원 방식 범위 확대, 제29조 센터 설치·운영 및 재정지원 근거 변경 | 12/2 현재 시행 전이므로 현행 법률 제21655호 유지. 시행 후 별도 PR에서 제19조 관련 상황 카드·출처·관련 시행령/고시 재검토 |

## 전남권 과거 URL 보존 (공개 링크 아님)

11/28 CI DNS 실패한 5개 주소:
- https://www.jne.go.kr/thsupport/main.do
- https://www.jne.go.kr/thsupport/cm/cntnts/cntntsView.do?cntntsId=642&mi=1815
- https://www.jne.go.kr/thsupport/na/ntt/selectNttList.do?mi=667&bbsId=339
- https://www.jne.go.kr/thsupport/cm/cntnts/cntntsView.do?cntntsId=641&mi=1814
- https://www.jne.go.kr/thsupport/cm/cntnts/cntntsView.do?cntntsId=646&mi=1813

12/2 확인한 대체 주소 후보(검색 도구에 표시된 과거 스냅샷/메뉴 링크, 실시간 접수처로 확정하지 않음):
- https://www.jge.go.kr/thsupport/main.do — 과거 센터 홈페이지(전라남도교육청 표기, 최근 글 2026-06-26).
- https://www.jge.go.kr/thsupport/cm/cntnts/cntntsView.do?cntntsId=646&mi=1813 — 2026-04-03 갱신 과거 공제 안내.
- https://www.jge.go.kr/thsupport/na/ntt/selectNttList.do?bbsId=339&mi=667 — 과거 업무자료 목록.
- https://www.jge.go.kr/thsupport/cm/cntnts/cntntsView.do?cntntsId=642&mi=1815 — 열람 실패.
- https://www.jge.go.kr/thsupport/cm/cntnts/cntntsView.do?cntntsId=641&mi=1814 — 열람 실패.
- 기존 통합교육청 교육지원청 목록: https://gen.go.kr/sub/page.php?page_code=introduce_06_02 — 기존 데이터 연결 및 11/28 링크 점검 기록에 근거해 문의 경로 유지, 12/2 웹 도구 재열람 실패. 새로운 세부 지원 조건의 근거로 쓰지 않음.

## 날짜 점검 (저장소 데이터 기준; 신규 원문으로 재확정하지 않음)

- 기간 지남: 강원 마음 건강 치료비 11/30, 전북 교원치유중점학교 운영 11/30.
- 임박: 제주 정신건강의학과 진료비 집중 청구 12/1~7, 경남 교직원 마음건강 사업 12/10, 경남 외부연계 심리상담·치료비 12월 초 청구(정확일 추가 확인).
- 12/1 reviewBy 경과: 충남·전남광주 지역, 인천 치유회복, 울산 2개, 제주 6개, 대구 1개, 대전 공제 5개. 11/30 reviewBy 경과: 경남 2개, 제주 진료비. 강원·전북 일부 항목과 대전 민원팀의 기존 재검토일도 경과.
- 위 날짜는 확인 의무/기존 정책 기간이지 무조건 사업 종료를 의미하지 않음. 기간·확인일 갱신하지 않음.

## 회귀검사

- 11/28 1차: 데이터 PASS, UI PASS, 링크 517개 중 정상 387·이동 30·확인 필요 95·끊김 5. 최종 전체검사는 FAIL.
- 11/28 2차: 전남권 검증 상태 변경에 따라 이전 PR26 검사가 review-needed만 허용해 실패. 이번에 '미확정' 불변식(전남권 source-unavailable, 광주권 review-needed, 금액 미표시)을 엄격히 검사하도록 수정.
- 끊긴 링크는 테스트에서 제외하도록 예외처리하지 않고, 공개 카드/출처 목록에서 실제 클릭 가능한 구 주소를 제거. 과거 자료 제목/확인일/출처 번호는 유지하고 주소는 본 문서에 보존. 연결 경로 및 누락 방지 회귀검사 추가.
- 주간 점검 기록은 실제 점검일 11/28, 후속 확인 12/2로 구분. 미확인 사항을 포함하되 16개 전체 재검증으로 과장하지 않음. 정기점검으로 실제 공개 변경일을 앞당기지 않음.

## 12/2 추가 발견 — 현행 변경과 향후 계획 구분

- 인천: [11/26 교육청 공식 발표](https://www.ice.go.kr/ice/na/ntt/selectNttInfo.do?bbsAllView=Y&bbsId=1519&mi=&nttSn=3389667), [고시 제2026-477호 게시(11/27)](https://gotoschool.ice.go.kr/ice/na/ntt/selectNttInfo.do?bbsAllView=Y&bbsId=1772&mi=&nttSn=3389771), [11/13 행정예고](https://afterschool.ice.go.kr/ice/na/ntt/selectNttInfo.do?mi=10840&nttSn=3388819). 교육청 발표에 따르면 11/26부터 학교장 보호조치 필요 인정 교원까지 대상 확대 및 상해진단서·진단서·소견서 발급비 포함. 종전 300만 원 한도는 기존 고시 기준으로 구분. 11/27 게시 첨부 원문은 직접 열람하지 못해 신구조문, 시행 전 신청분 경과조치, 신청서식·세부 지급 제외 및 중복 조건은 재확인 필요. 발표 검색문과 게시 확인 범위만 12/2 출처 확인일 부여, 기존 카드 전체 검증일은 유지.
- 경기: [11/30 뉴시스 보도](https://mobile.newsis.com/view/NISX20261130_0003889403), [머니투데이 보도](https://www.mt.co.kr/index.php/policy/2026/11/30/2026113015394685212)에서 공제회 발표 인용. 12/1 시행 보도: 치료비 사고당 200→300만 원, 요양·심리상담 포함, 위로금 심의 미개최 시 학교장 의견서·확인서 대체, 피소 후 혐의 없음 교원 상담·조언 100만 원, 사고 후 휴·퇴직 보상 유지. 공식 [공제회 회복지원](https://www.gessia.or.kr/compe/recov.php) 검색 스냅샷은 과거 내용이며 [자료실](https://www.gessia.or.kr/compe/dataroom.php), [보도자료](https://www.gessia.or.kr/about/press.php) 직접 열람 실패. 12/1 약관 원문 미확보. 따라서 종전 금액을 현행 확정으로 표시하지 않고 개정 보도와 구분, review-needed 및 공제회 확인 안내. 위로금 서류 완화를 치료비 요건에도 자동 적용하지 않음. 새 금액을 1차 자료 검증 완료로 처리하지 않음.
- 전국: [11/26 관계부처 합동 발표](https://www.korea.kr/news/policyNewsView.do?newsId=148976597&pWise=main&pWiseMain=R2) 2027 표준약관 법률비용 수사 단계 330→최대 500만 원, 심급별 660→최대 1,000만 원 상향 추진. 아동복지법·초중등교육법 개정 및 무혐의 신속 종결 등도 추진 단계. 지역 약관·시행일 확정 전 현행 금액 일괄 변경 금지. 12/3 교원지위법 시행은 별도로 관리.
