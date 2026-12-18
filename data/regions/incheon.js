// 인천광역시 — 지역 데이터
// 공식 자료로 확인한 내용만 적어요. 확인하지 못한 값은 비워 두면 화면에서 그 칸을 숨겨요(다른 지역 값으로 채우지 않아요).
// 내용을 고치면 그 항목의 verifiedAt(및 해당 sources 항목)을 함께 갱신하세요. 최신성 필드 설명은 data/common.js ‘최신성 관리’에 있어요.

registerRegion({
  id: 'incheon',
  short: '인천',
  name: '인천광역시',
  office: '인천광역시교육청',
  officeUrl: 'https://www.ice.go.kr',
  basis: '「2026 교육활동보호 매뉴얼」·「2026년 인천 교육활동 보호 시행계획」·고시 제2026-477호(2026. 11. 26.)',
  verifiedAt: '2026-10-03',
  reviewStatus: 'verified',
  // 대표번호·교육지원청 연락처·기관 연락처(orgs)를 마지막으로 확인한 날 / 교육지원청 관할(areas)을 마지막으로 확인한 날
  contactsVerifiedAt: '2026-10-07',
  areasVerifiedAt: '2026-10-07',
  areasReviewBy: '2027-03-01', // 2027. 3. 1. 영종·검단교육지원청 신설 예고 → 시행되면 offices를 고치세요
  // 2026학년도 매뉴얼·시행계획·공제 약관은 2027. 2.까지예요. 새 학년도 자료가 나오면 전체를 다시 확인해요
  reviewBy: '2027-03-01',
  // 2026. 7. 1. 행정체제 개편 후 2군 9구(인천광역시 행정구역 안내)
  expectedAreas: 11,
  sources: [
    { title: '인천광역시교육청 「2026 교육활동보호 매뉴얼」', url: 'https://www.ice.go.kr/upload/ice/na/bbs_1711/2026/04/0ecf770cd5d1443260ec865a554c116b.pdf', verifiedAt: '2026-10-07', region: 'incheon', uses: ['guide', 'procedure', 'care', 'support'] },
    { title: '「2026년 인천 교육활동 보호 시행계획」(2026. 2. 13. 게시)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttInfo.do?mi=11822&bbsId=1711&nttSn=3360999', verifiedAt: '2026-10-03', sourceUpdatedAt: '2026-02-13', region: 'incheon', uses: ['guide', 'procedure', 'care', 'support'] },
    { title: '인천광역시교육청 부서안내 — 교육활동보호담당관', url: 'https://www.ice.go.kr/ice/ad/ofcrk/ofcrkDeptInfo.do?mi=12097&deptSn=1120', verifiedAt: '2026-11-07', region: 'incheon', uses: ['support'] },
    { title: '인천광역시 행정구역(2026. 7. 1. 2군 9구)', url: 'https://www.incheon.go.kr/IC040102', verifiedAt: '2026-09-24', sourceUpdatedAt: '2026-07-01', region: 'incheon', uses: ['finder'] },
    { title: '지방교육자치에 관한 법률 시행령 부칙(대통령령 제36292호) 제2조 — 조례 제정 전까지 종전 [별표 2] 관할 적용', url: 'https://www.law.go.kr/법령/지방교육자치에관한법률시행령', verifiedAt: '2026-09-24', region: 'incheon', uses: ['finder'] },
    { title: '「인천광역시교육청 행정기구 설치 조례」 일부개정조례안 입법예고(인천광역시교육청공고 제2026-385호, 2026. 9. 21.~10. 12. — 교육지원청 명칭·위치·관할 신설, 2027. 3. 1. 시행 예정)', url: 'https://www.ice.go.kr/law/na/ntt/selectNttInfo.do?nttSn=3385048&mi=12782', verifiedAt: '2026-09-24', sourceUpdatedAt: '2026-09-21', region: 'incheon', uses: ['finder'] },
    { title: '인천광역시교육청 교육활동보호담당관 안내', url: 'https://www.ice.go.kr/ice/cm/cntnts/cntntsView.do?mi=11819&cntntsId=855', verifiedAt: '2026-09-24', region: 'incheon', uses: ['support'] },
    { title: '인천광역시교육청 기관별 조직도 — 교육지원청 대표전화', url: 'https://www.ice.go.kr/ice/cm/cntnts/cntntsView.do?mi=12059&cntntsId=1034', verifiedAt: '2026-09-25', region: 'incheon', uses: ['finder'] },
    { title: '인천광역시학교안전공제회 — 교원 위협대처 경호서비스', url: 'https://incheon.ssif.or.kr/sub/sub03_05_02.php', verifiedAt: '2026-10-03', region: 'incheon', uses: ['procedure', 'support'] },
    { title: '인천광역시교육청 「2026학년도 학교민원 처리 매뉴얼」(붙임1 학교민원 처리 매뉴얼(인천), 2026. 3. 16. 게시)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttInfo.do?mi=11822&bbsId=1711&nttSn=3364320', verifiedAt: '2026-09-26', sourceUpdatedAt: '2026-03-16', region: 'incheon', uses: ['guide', 'support'] },
    // 2026-10-03 추가: 보호조치 비용 한도 200만 원 → 300만 원(2026. 4. 30. 시행). 매뉴얼(4월)·시행계획(2월)의 200만 원보다 우선해요
    { title: '인천광역시교육청 고시 제2026-200호 「교육활동 침해행위 보호조치 비용부담 및 구상권 행사에 관한 고시」 일부개정(2026. 4. 30. 시행, 2026. 5. 6. 게시)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttInfo.do?nttSn=3370378&mi=11822', verifiedAt: '2026-10-03', sourceUpdatedAt: '2026-04-30', region: 'incheon', uses: ['guide', 'procedure', 'support'] },
    { title: '인천광역시교육청 교육활동보호담당관 자료실 — 2026년 보호조치 비용 신청 방법(기관 이메일 제출, 「2026학년도 교육활동 보호조치 비용 지원 수정 계획」(2026. 5.)·별지 서식 첨부)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttInfo.do?nttSn=3369621&mi=11822', verifiedAt: '2026-12-18', region: 'incheon', uses: ['procedure', 'support'] },
    { title: '인천광역시학교안전공제회 「2026년 교원보호공제 약관」(2026. 3.~2027. 2.)', url: 'https://incheon.ssif.or.kr/sub/pop_print_insurance.php', verifiedAt: '2026-10-07', region: 'incheon', uses: ['procedure', 'support'] },
    // 2026-10-07 추가: 교육지원청 교육활동 보호 담당 직통번호(각 교육지원청 조직도 업무분장과도 일치). 종전 offices 번호는 교육지원청 대표전화였어요
    { title: '인천광역시교육청 교육활동보호담당관 구성현황 — 교육지원청 교육활동 보호 담당자 연락처(2026. 6. 30. 갱신)', url: 'https://www.ice.go.kr/ice/cm/cntnts/cntntsView.do?mi=11821&cntntsId=857', verifiedAt: '2026-10-07', sourceUpdatedAt: '2026-06-30', region: 'incheon', uses: ['support', 'finder'] },
    // 2026-10-23 추가: 아동학대 피신고·소진 교원 상담·치료비 200만 원(2026. 9. 1. 이후 적용), 치유·회복 프로그램 운영 방식
    { title: '인천광역시교육청 「2026년 하반기 교육활동 보호 학교관리자 역량강화 연수 원고」(1차시 주요 정책 — 상담·치유 지원 한도 변경, 2026. 8. 27. 게시)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttInfo.do?mi=11822&bbsId=1711&nttSn=3382835', verifiedAt: '2026-10-23', sourceUpdatedAt: '2026-08-27', region: 'incheon', uses: ['care', 'support'] },
    { title: '인천광역시교육청 교육활동보호담당관 자료실 — 교육활동 보호 법률 지원 안내(신청 대상·신청 방법, 법률 지원 의뢰서 첨부 필수, 2026년 서식, 2026. 4. 24. 게시)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttInfo.do?nttSn=3369364&mi=11822', verifiedAt: '2026-11-07', sourceUpdatedAt: '2026-04-24', region: 'incheon', uses: ['support'] },
    { title: '인천광역시의회 교육위원회 — 영종·검단교육지원청 신설 조례안 원안 가결(2026. 11. 18. 발표, 본회의 의결·공포 전)', url: 'https://www.icouncil.go.kr/committee/bbs/bbsMsgDetail.do?bcd=report&cmcode=C601&msg_seq=4413&pgdiv=site2', verifiedAt: '2026-11-21', sourceUpdatedAt: '2026-11-18', region: 'incheon', uses: ['finder'] },
    { title: '인천광역시교육청 2026. 11. 26. 보도자료 — 피해 교원 보호 확대(학교장 인정·진단서 발급비)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttInfo.do?bbsAllView=Y&bbsId=1519&mi=&nttSn=3389667', verifiedAt: '2026-12-06', sourceUpdatedAt: '2026-11-26', region: 'incheon', uses: ['support'] },
    { title: '인천광역시교육청 고시 제2026-477호 「교육활동 침해행위 보호조치 비용부담 및 구상권 행사에 관한 고시」 일부개정고시(2026. 11. 26. 고시, 11. 27. 게시 — 첨부 원문·신구조문 대비표)', url: 'https://gotoschool.ice.go.kr/ice/na/ntt/selectNttInfo.do?bbsAllView=Y&bbsId=1772&mi=&nttSn=3389771', verifiedAt: '2026-12-13', sourceUpdatedAt: '2026-11-26', region: 'incheon', uses: ['support'] },
    { title: '인천광역시교육청 교육활동보호담당관 자료실 — 2026학년도 교원 치유 지원 협약기관 안내(심리치료 22곳·심리상담 30곳, 2026. 11. 13. 기준)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttInfo.do?mi=11822&bbsId=1711&nttSn=3387881', verifiedAt: '2026-12-13', sourceUpdatedAt: '2026-11-02', region: 'incheon', uses: ['care', 'support'] },
    { title: '제314회 인천광역시의회(제2차 정례회) 제5차 본회의 회의록 — 「인천광역시교육청 행정기구 설치 조례 일부개정조례안」(교육감 제출) 가결(2026. 12. 15., 2027. 3. 1. 영종·검단교육지원청 신설·서부 → 서해 개칭)', url: 'https://record.icouncil.go.kr/assem/viewer.do?cdCode=B001H03142H00005', verifiedAt: '2026-12-18', sourceUpdatedAt: '2026-12-15', region: 'incheon', uses: ['finder'] }
  ],

  // 대표번호와 ARS 안내(2026 교육활동보호 매뉴얼)
  hot: '032-1395',
  hotName: '인천 교육활동보호 직통 번호',
  hotSummary: '월·화·목 09:00~18:00, 수·금 08:30~17:30. 원스톱 지원(법률·상담·치료)과 소속 교육지원청 신고·심의 문의를 한 번호로 연결해요.',
  // 지원 찾기 '지역 지원 허브'의 바로 이용하기(시·도교육청 홈페이지는 officeUrl로 자동 추가)
  links: [
    { type: 'apply', label: '원스톱 지원 온라인 신청(로그인)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttList.do?mi=11825&bbsId=1712' },
    { type: 'guide', label: '교육활동보호 원스톱 지원 이용 방법', url: 'https://www.ice.go.kr/ice/cm/cntnts/cntntsView.do?mi=11820&cntntsId=856' }
  ],
  menu: [
    '<strong>교육활동보호담당관 원스톱 지원</strong> — 컨설팅·심리상담·법률자문·의료지원',
    '<strong>소속 교육지원청</strong>(2-1 남부, 2-2 북부, 2-3 동부, 2-4 서부, 2-5 강화) — 침해 신고·지역교권보호위원회 문의'
  ],

  // 공통 데이터의 토큰 값
  terms: {
    HOT: '032-1395', HOT1: '032-1395(1번)', CARE: '032-1395(1번)', HOT2: '032-1395(2번)',
    OFFICER: '교권보호책임관(교감)',
    LEGAL: '법률지원단·교권전담변호사', MUTUAL: '인천학교안전공제회',
    SOS: '학교민원 SOS 지원단', MEDIATE: '교육활동 갈등중재 지원'
  },

  // 교육지원청(신고·사안 조사·지역교권보호위원회). areas는 '내 교육지원청 찾기' 선택지가 돼요.
  // 연락처: 교육지원청 교육활동 보호 담당 직통번호(구성현황 2026. 6. 30.·각 교육지원청 업무분장, 2026. 10. 7. 확인) + 032-1395 ARS(매뉴얼 53쪽).
  // 교육지원청 대표전화(762-7361 등)를 담당 번호처럼 쓰지 마세요.
  // 관할: 「인천광역시교육청 행정기구 설치 조례」 현행본(2026. 10. 6. 시행, 기관 주소 변경)에도 관할 조항이 없어 종전 시행령 [별표 2]를 2026. 7. 1. 개편 구역(중구·동구 → 제물포구·영종구, 서구 → 서해구·검단구)에 맞춰 적용.
  // 2027. 3. 1. 영종·검단교육지원청 신설, 서부 → 서해교육지원청 개칭이 입법예고 중이에요. 시행되면 이 목록을 고치세요.
  offices: [
    { name: '남부교육지원청', dept: '초등교육과', areas: ['미추홀구', '제물포구', '영종구', '옹진군'], contact: '교육활동 보호 담당 032-627-1261 · 032-1395(2-1번)', hours: '평일 근무 시간', url: 'https://nambu.ice.go.kr' },
    { name: '북부교육지원청', dept: '초등교육과', areas: ['부평구', '계양구'], contact: '교육활동 보호 담당 032-510-6104 · 032-1395(2-2번)', hours: '평일 근무 시간', url: 'https://bukbu.ice.go.kr' },
    { name: '동부교육지원청', dept: '초등교육과', areas: ['남동구', '연수구'], contact: '교육활동 보호 담당 032-455-4650 · 032-1395(2-3번)', hours: '평일 근무 시간', url: 'https://dongbu.ice.go.kr' },
    { name: '서부교육지원청', dept: '초등교육과', areas: ['서해구', '검단구'], contact: '교육활동 보호 담당 032-560-6618 · 032-1395(2-4번)', hours: '평일 근무 시간', url: 'https://seobu.ice.go.kr' },
    { name: '강화교육지원청', dept: '교육지원과', areas: ['강화군'], contact: '교육활동 보호 담당 032-930-7773 · 032-1395(2-5번)', hours: '평일 근무 시간', url: 'https://ganghwa.ice.go.kr' }
  ],
  areaNote: '2026. 7. 1. 행정체제 개편 후 구역 기준이에요. 2027. 3. 1. 영종·검단교육지원청 신설과 서부 → 서해교육지원청 개칭을 담은 조례안은 2026. 11. 17. 시의회 교육위원회에서 원안 가결됐고, 2026. 12. 15. 시의회 본회의에서 가결됐어요(2026. 12. 18. 현재 공포 전). 시행 전에는 현재 관할과 담당 번호를 계속 안내해요.',

  // 홈 ‘놓치기 쉬운 권리·지원’ 카드에 붙는 인천 한 줄(HOME_HIGHLIGHTS id). 숫자는 대상·조건과 함께 써요
  highlights: {
    'special-leave': '이미 쓴 병가는 침해 인정 뒤에도 특별휴가로 바꿀 수 없어요',
    'official-sick-leave': '연 6일 이내 공무상 병가는 진단서 없이 학교장 승인 가능 안내',
    transfer: '교육활동 침해가 인정되면 비정기 전보를 요청할 수 있어요'
  },

  // 회복·보호 제도(BENEFITS id)의 인천 기준. 공통 문장에 섞지 않고 ‘인천 기준’ 상자로 따로 보여 줘요(문서 쪽수는 인쇄 쪽 기준)
  // 상담·치료·법률·공제·경호 같은 지원의 지역 세부는 programs(지원 찾기)에만 둬요
  benefits: {
    'official-sick-leave': {
      limit: '연 6일 이내 공무상 병가는 진단서 제출 없이 학교장이 승인할 수 있다고 안내돼요.',
      verifiedAt: '2026-10-03',
      source: 1
    },
    'transfer': {
      program: '피해교원 비정기 전보',
      who: '교육활동 침해가 인정된 피해 교원 중 희망자',
      apply: '학교장이 인천광역시교육청 전보 절차·요건에 따라 요청',
      verifiedAt: '2026-10-03',
      source: [1, 0]
    },
    'special-leave': {
      apply: '학교장 승인. 신고·심의 문의는 소속 교육지원청 초등교육과(강화는 교육지원과) 032-1395(2번)',
      missed: ['특별휴가를 쓰지 못하고 병가를 썼다면, 나중에 침해로 인정돼도 그 병가는 특별휴가로 바꿀 수 없어요. 처음부터 특별휴가로 요청하세요.'],
      verifiedAt: '2026-10-03',
      source: 0
    }
  },

  // source: sources 배열의 번호(둘 이상이면 배열). amount·eligibility·timing·documents·caution은 지원 찾기 ‘신청 전 확인할 것’에 보여요
  programs: [
    { area: '신고·심의', status: '현재 시행 중', t: '교육활동 침해 신고·지역교권보호위원회 심의', verifiedAt: '2026-10-03', reviewStatus: 'verified', sum: '학교 보고를 거쳐 교육지원청이 신고를 접수하고, 위원회가 침해 여부와 조치를 심의해요.', target: '교육활동 침해 피해 교원', org: '소속 교육지원청', apply: '학교 보고 → 교육지원청 보고', documents: '침해 신고서, 사안 발생보고서, 증거', timing: '사안 접수 후 24시간 이내 보고, 사안 보고 후 5일 이내 발생보고서(주말·공휴일 제외)', contact: '032-1395(2번)', source: 0 },
    { area: '행정 지원', status: '현재 시행 중', t: '교육활동 침해 원스톱 지원(032-1395)', verifiedAt: '2026-10-23', sourceUpdatedAt: '2026-04-02', reviewStatus: 'verified', sum: '교육활동보호담당관이 초기 상담 후 지원 계획을 세우고 행정·법률·상담(치료)·중재를 맞춤 지원해요.', target: '인천 교원', org: '교육활동보호담당관', apply: '전화 032-1395(1번) 또는 교육청 홈페이지 원스톱 지원 신청', timing: '월·화·목 09~18시, 수·금 08:30~17:30 접수', documents: '원스톱 지원 신청서·동의서(홈페이지에 올린 뒤 접수 상담 예약)', contact: '032-1395(1번)', source: [0, 1], channels: [{ type: 'apply', label: '온라인 신청(로그인)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttList.do?mi=11825&bbsId=1712' }, { type: 'guide', label: '이용 방법', url: 'https://www.ice.go.kr/ice/cm/cntnts/cntntsView.do?mi=11820&cntntsId=856' }] },
    { area: '법률 상담·자문', status: '현재 시행 중', t: '법률지원단·교권전담변호사', verifiedAt: '2026-11-07', reviewStatus: 'verified', checks: { exists: '2026-11-07', terms: '2026-11-07', route: '2026-11-07' }, sum: '교권전담변호사가 즉시 자문하고, 위촉변호사가 비밀보장 법률 자문을 해요. 교권보호책임관이 요청하면 위촉변호사·공제회 직원이 학교를 방문해요. 희망한 학교에는 학교 전담 변호사를 1교에 1명 매칭하는 ‘학교 변호사 ON’(2026. 3.~2027. 2.)도 운영해요(학교가 1월에 공문으로 신청해 계약).', target: '교육활동 침해를 당한 교원, 아동학대 피신고 교원, 교육활동 침해 관련 특이(악성) 민원 대상 교원', org: '교육활동보호담당관', apply: '법률지원팀 상임변호사에게 전화(032-550-1785·1786) 또는 아이스톡으로 문의 → 교육활동 보호 법률 지원 의뢰서 작성 → 공문 또는 원스톱지원신청(법률자문)으로 신청. 원스톱 지원 032-1395(1번)로도 안내받을 수 있어요', documents: '교육활동 보호 법률 지원 의뢰서(필수, 연락처 포함 — 2026년 서식)', caution: '중대 사안은 교육청 형사고발을 요청할 수 있어요(매뉴얼 서식 14 형사고발 요청서). 소송과 관련된 사안은 시교육청 법률자문단에 먼저 문의하고, 소송비용은 교원보호공제로 청구해요. 교원지위법상 교육활동 침해와 관련 없는 사안은 자문하지 않아요.', contact: '032-550-1785', contacts: [{ label: '법률지원팀 상임변호사', value: '032-550-1785' }, { label: '법률지원팀 상임변호사', value: '032-550-1786' }, { label: '원스톱 지원(1번)', value: '032-1395(1번)' }], source: [0, 15, 2], channels: [{ type: 'apply', label: '법률자문 신청(로그인)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttList.do?mi=11826&bbsId=1713' }, { type: 'guide', label: '이용 방법', url: 'https://www.ice.go.kr/ice/cm/cntnts/cntntsView.do?mi=11820&cntntsId=856' }, { type: 'guide', label: '법률 지원 안내·의뢰서 서식', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttInfo.do?nttSn=3369364&mi=11822' }] },
    { area: '아동학대 피신고 교원 지원', status: '현재 시행 중', t: '아동학대 피신고 교원 지원', verifiedAt: '2026-10-23', sourceUpdatedAt: '2026-08-27', reviewStatus: 'verified', sum: '정당한 교육활동 중 아동학대 신고를 받은 교원에게 첫 경찰 조사 변호사 동행과 법률·심리 지원을 연계해요.', amount: '상담·치료비 200만 원 이내(2026. 9. 1. 이후 적용, 1년 이내 사용 · 종전 100만 원)', target: '아동학대 신고를 받은 교원', org: '교육활동보호담당관', apply: '032-1395(1번)', documents: '신고 통지 자료, 지도 경위', timing: '인지 즉시 권장', contact: '032-1395(1번)', source: [0, 1, 14], channels: [{ type: 'apply', label: '온라인 신청(로그인)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttList.do?mi=11825&bbsId=1712' }, { type: 'guide', label: '이용 방법', url: 'https://www.ice.go.kr/ice/cm/cntnts/cntntsView.do?mi=11820&cntntsId=856' }] },
    { area: '심리상담', status: '현재 시행 중', t: '심리 상담 지원', verifiedAt: '2026-10-23', sourceUpdatedAt: '2026-08-27', reviewStatus: 'review-needed', sum: '개인·집단 상담(마음봄 2026. 5.~2027. 2.)과 온라인 심리 검사를 지원하고, 협약 상담·치료기관으로 연계해요.', change: { label: '보호조치 비용 개정 고시', effectiveAt: '2026-11-26', checkedAt: '2026-12-13', text: '11. 26. 개정 고시 원문에서 학교장이 보호조치가 필요하다고 인정한 교원까지 대상 확대, 진단서·소견서 발급비 지급을 확인했어요. 침해 피해 교원의 300만 원 한도는 그대로예요. 신청 서류와 경과조치는 ‘보호조치 비용’ 카드에서 확인하세요.' }, criteria: [{ basis: 'current', label: '아동학대 피신고·소진 교원', value: '200만 원 이내(2026. 9. 1. 이후 적용, 1년 이내 사용)' }, { basis: 'current', label: '침해 피해 교원', value: '보호조치 비용 300만 원 안에서 상담·치료 함께 사용', ref: '2026. 11. 26. 개정 고시 제5조' }, { basis: 'current', label: '대상 확대', value: '학교장이 보호조치 필요성을 인정한 교원도 보호조치 비용 지원 대상에 포함', ref: '2026. 11. 26. 개정 고시 제2조' }], eligibility: '교육활동 침해 피해 교원, 아동학대 피신고 교원, 학교(특이)민원·교육활동 중 소진 교원', timing: '침해 피해 교원은 침해 인지일부터 상담·치료 최종 종료 때까지(사용 기간 제한 없음) · 아동학대 피신고·소진 교원은 1년 이내 사용', documents: '원스톱 지원 신청서·동의서', caution: '교육감이 정한 협약기관이 아닌 곳은 지원되지 않아요. 같은 기간 중복 지원은 안 돼요. 협약기관은 심리치료 22곳·심리상담 30곳(2026. 11. 13. 기준)이고, 전문상담사 상담 뒤 희망 기관으로 연계해요.', target: '교육활동 침해 피해 교원 등', org: '교육활동보호담당관·교육활동보호센터', apply: '032-1395(1번), 홈페이지 원스톱 지원 신청, 아이스톡 쪽지', contact: '032-1395(1번)', source: [11, 1, 14, 17, 18, 19], channels: [{ type: 'apply', label: '온라인 신청(로그인)', url: 'https://www.ice.go.kr/ice/na/ntt/selectNttList.do?mi=11825&bbsId=1712' }, { type: 'guide', label: '이용 방법', url: 'https://www.ice.go.kr/ice/cm/cntnts/cntntsView.do?mi=11820&cntntsId=856' }] },
    { area: '치료·비용', status: '현재 시행 중', t: '보호조치 비용(치료비·약제비·상담비)', verifiedAt: '2026-10-03', sourceUpdatedAt: '2026-11-26', reviewStatus: 'review-needed', sum: '교육활동 침해로 생긴 치료·요양·의약품 비용과 협약기관 심리상담비를 교육청이 지급해요.', change: { label: '개정 고시 원문 확인', effectiveAt: '2026-11-26', checkedAt: '2026-12-18', text: '11. 26. 개정 고시 원문에서 지원 대상 확대(학교장이 보호조치가 필요하다고 인정한 교원 포함), 진단서·소견서 발급비 지급, 학교장 의견서 서식 신설, 4. 30. 고시의 300만 원 한도 유지를 확인했어요. 시행일은 보도자료 기준이에요. 시행 전에 낸 신청서와 이미 지급된 비용·구상권은 종전 고시를 따라요.' }, criteria: [{ basis: 'current', label: '지원 대상', value: '지역교권보호위원회에서 침해로 인정받은 교원(분쟁조정 합의 교원 포함)과 학교장이 침해로 보호조치가 필요하다고 인정한 교원', ref: '2026. 11. 26. 개정 고시 제2조' }, { basis: 'current', label: '지원 한도', value: '1인당 300만 원 한도 · 300만 원 이하는 위원회 절차 없이 지급할 수 있고, 넘거나 필요하면 비용심사위원회가 결정해요', ref: '2026. 11. 26. 개정 고시 제5조' }, { basis: 'current', label: '지원 범위', value: '치료·요양 등 비용과 교육감이 정한 전문심리상담기관의 상담·조언 비용, 상해진단서·진단서·소견서 발급비 포함 · 한방병원·한의원에서 조제한 한약재·첩약은 제외(건강보험 본인부담분은 지급)', ref: '2026. 11. 26. 개정 고시 제4조·제6조' }, { basis: 'current', label: '경과조치', value: '시행 전에 낸 신청서와 이미 지급된 비용·구상권 행사는 종전 고시를 따라요', ref: '2026. 11. 26. 개정 고시 부칙 제2조' }, { basis: 'prior', label: '청구 방식', value: '1회 청구', ref: '2026. 5. 수정 계획 기준' }], timing: '신청 후 30일 이내 결정(정당한 사유가 있으면 15일 연장)이에요. 고시에는 신청 기한이 따로 없고, 기존 안내는 상담·치료 최종 종료 후 신청(사용 기간 제한 없음)이에요.', documents: '보호조치 비용 신청서(별지 제1호)와 해당하면 학교장 의견서(별지 제4호) · 공통: 신분증·통장 사본, 지역교권보호위원회 조치결정통지서 전문(별지 포함)·분쟁조정 합의서·학교장 의견서 중 해당 서류, 경력증명서 · 치료: 진단서 또는 질병코드가 적힌 의사소견서, 병원 치료 영수증, 진료비 세부산정내역 · 상담: 상담 확인서(별지 제2호), 상담비 결제 영수증(카드 영수증 또는 계좌이체 내역)', caution: '같은 사유로 공무원 재해보상·사학연금·산재보험·건강보험 등에서 보상을 받았거나 신청했을 때, 보호자 등이 비용을 냈을 때, 침해와 인과관계가 불분명하거나 지병·기왕증 치료일 때, 요양기관 지시를 따르지 않아 악화됐을 때는 위원회 심의로 전부 또는 일부를 지원하지 않을 수 있어요.', target: '침해 인정·분쟁조정 합의·학교장 보호조치 필요 인정 교원', org: '교육활동보호담당관', apply: '피해 교원 또는 학교장이 교육감에게 신청서를 내요(고시 제4조). 교육활동보호담당관 안내에 따라 신청 전 032-1395로 먼저 연락하고, 신청서와 구비서류를 기관 이메일(ice1395@ice.go.kr)로 보내요.', contact: '032-1395(1번)', source: [10, 11, 17, 18], channels: [{ type: 'guide', label: '개정 고시 제2026-477호 원문(첨부)', url: 'https://gotoschool.ice.go.kr/ice/na/ntt/selectNttInfo.do?bbsAllView=Y&bbsId=1772&mi=&nttSn=3389771' }] },
    { area: '갈등 중재', status: '현재 시행 중', t: '교육활동 관련 갈등중재 지원', verifiedAt: '2026-10-03', sourceUpdatedAt: '2026-02-13', reviewStatus: 'verified', sum: '교원과 학생·보호자 간 갈등이 있을 때 중재지원단을 매칭해 학교를 방문해 중재해요.', eligibility: '고등학교 이하 학교, 교육활동 침해 신고 전 갈등 단계에서 양쪽이 동의한 경우', caution: '이 중재와 별도로 교원보호공제 분쟁조정 서비스(초기 법률 자문·조정·손해액 검토)는 070-7848-0794로 신청해요. 공제 분쟁조정은 교원의 고의·중과실 분쟁에는 제공되지 않아요.', target: '갈등 중재가 필요한 학교·교원', org: '교육활동보호담당관', apply: '032-1395 또는 아이스톡 → 동의 여부 확인 → 중재지원단 매칭 → 학교 방문 중재', documents: '갈등 경위 요약', contact: '032-1395', source: [0, 1] },
    { area: '교원보호공제', status: '현재 시행 중', t: '교원보호공제(인천학교안전공제회)', verifiedAt: '2026-10-03', reviewStatus: 'verified', sum: '교육활동 관련 배상책임, 민·형사 소송비용, 물적 피해, 경호, 분쟁조정을 보장해요(2026. 3.~2027. 2.).', amount: '배상: 1사고당 2.5억 원(중대 3억 원), 소 제기 전 합의 1.5억 원(중대 2억 원) · 소송비용: 민사 심급별 330만~660만 원(소송가액별), 형사 피소 심급별 660만 원(수사 종결 330만 원), 중대사고 990만 원 · 물적 피해: 물품당 200만 원', eligibility: '인천 교원. 교원의 고의·중과실이나 유죄 확정 사안은 보장하지 않아요', timing: '청구권은 3년간 행사하지 않으면 소멸. 공제회는 청구 후 14일 이내 결정', documents: '공통: 공제금 청구서, 개인정보 동의서 / 소송비용: 교권보호위원회 결과통보서(해당 시), 변호사 선임계약서, 지출증빙, 소장 / 물적 피해: 피해 입증자료, 학교장 보호조치통보서 또는 의견서', caution: '심리치료·요양 비용은 교육청 보호조치 비용으로 지원돼 공제 보장에서 빠져요. 형사 유죄가 확정되면 받은 지원금을 돌려줘야 해요(과실 제외). 교원 간 소송은 제외돼요.', target: '인천 교원', org: '교육활동보호담당관 · 인천학교안전공제회', apply: '070-7848-0794 전화 상담 후 이메일(ssia01@ssif.or.kr) 또는 팩스(032-431-3808)로 청구', contact: '070-7848-0794', source: [12, 0], channels: [{ type: 'guide', label: '교원보호공제 안내', url: 'https://incheon.ssif.or.kr/sub/sub03_05.php' }, { type: 'guide', label: '2026 약관', url: 'https://incheon.ssif.or.kr/sub/pop_print_insurance.php' }] },
    { area: '학교민원·특이민원 지원', status: '현재 시행 중', t: '학교민원대응팀·학교민원 SOS 지원단', verifiedAt: '2026-10-23', sourceUpdatedAt: '2026-08-18', reviewStatus: 'verified', sum: '개인이 감당하기 어려운 민원과 특이민원에 공동 대응해요.', target: '반복·특이민원을 겪는 교원', org: '학교민원대응팀·교육활동보호담당관', apply: '학교 민원대응팀이 먼저 대응 → 해결이 어려우면 학교장이 교육청(총무과 민원기동대 1533-3232)에 지원 요청·이첩 · 학교민원 SOS 지원단은 032-1395·홈페이지·아이스톡으로 신청', documents: '민원 대응 기록(특이민원은 민원기동대와 먼저 협의한 뒤 특이민원 발생 보고서를 공문으로 제출)', contact: '032-1395', source: [1, 9, 0] },
    { area: '경호·신변 보호', status: '현재 시행 중', t: '교원 위협대처 경호서비스', verifiedAt: '2026-10-03', reviewStatus: 'verified', sum: '교원보호공제의 하나로, 신변 위협을 받는 교원에게 출·퇴근 때를 포함해 경호를 지원해요.', amount: '1사고당 최대 20일(1인×20회) · 2인 경호 시 10일(2인×10회) · 위협이 계속되거나 재발 위험이 있으면 1인 40일, 2인 20일까지 연장할 수 있어요', eligibility: '교육활동과 관련해 폭행·상해·성폭력·난입·난동·협박·부당한 보상 강요 등으로 신체적 위협을 받는 중대 사안이 생긴 교원(교육활동과 관련 없는 위협이라도 교육활동 중 학교 안에서 생긴 경우 포함)', documents: '경호 신청서, 학교장 의견서, 중대사안 증빙', caution: '지금 위험하면 112 신고가 먼저예요.', target: '신변 위협을 받는 교원', org: '교육활동보호담당관 · 인천학교안전공제회', apply: '032-1395 또는 공제회 070-7848-0794', contact: '032-1395', source: [12, 8], channels: [{ type: 'guide', label: '경호서비스 안내', url: 'https://incheon.ssif.or.kr/sub/sub03_05_02.php' }] },
    { area: '치유·회복 프로그램', status: '현재 시행 중', t: '치유·회복 프로그램', verifiedAt: '2026-10-23', sourceUpdatedAt: '2026-08-27', reviewStatus: 'review-needed', reviewBy: '2027-03-01', sum: '기존 안내에는 다채움, 마음봄 집단상담, 아이-플라토, 마음챙김 프로그램이 있어요.', change: { label: '다채움·아이-플라토 운영 기간 경과', checkedAt: '2026-12-13', text: '기존 계획상 2026년 11월까지였던 다채움·아이-플라토는 2026. 12. 13. 확인 때까지 교육청 자료실·보도자료에서 연장이나 추가 모집 안내를 찾지 못했어요.' }, target: '침해 피해 교원, 아동학대 피신고 교원, 소진 교원', org: '교육활동보호담당관·교육활동보호센터', timing: '마음봄 집단상담은 사안이 생기면 학교 요청으로 운영(2026. 5.~2027. 2.) · 아이-플라토(1박 2일)는 2026. 4.~11.(선재전당 4~6월 1회, 난정평화교육원 9~11월 3회) · 다채움(당일형·숙박형)은 2026. 11.까지 · 명상앱 마음챙김은 2026. 5.부터 예산 소진 시까지', apply: '032-1395(1번). 아이-플라토·다채움은 추가 운영 여부를 먼저 문의하고 새 공문이 있으면 그 안내에 따라 신청해요. 마음봄은 학교가 요청해요', caution: '마음봄과 마음챙김은 운영 기간과 예산이 서로 다르므로 현재 이용 가능 여부를 센터에 확인하세요.', contact: '032-1395(1번)', source: [0, 1, 14] }
  ],

  // 교육지원청 카드는 offices에서 자동으로 만들어져요. 학교 내 기관·112는 공통 데이터에 있어요.
  orgs: [
    { cat: '교육청', name: '교육활동보호담당관', region: '인천 전역', role: '원스톱 지원 운영(컨설팅·심리상담·법률자문·의료지원)', contact: '032-1395(1번)', hours: '월·화·목 09~18시, 수·금 08:30~17:30' },
    { cat: '교육청', name: '교육활동보호센터', region: '본청과 5개 교육지원청(6곳)', role: '심리상담·치료 연계, 치유·회복 프로그램', contact: '032-1395(1번)', hours: '월·화·목 09~18시, 수·금 08:30~17:30' },
    { cat: '법률', name: '법률지원단·교권전담변호사', region: '인천 전역', role: '법률 상담·자문, 소송·수사 대응 지원', contact: '032-1395(1번)' },
    { cat: '공제·민원', name: '인천학교안전공제회(교원보호공제)', region: '인천 전역', role: '교원보호공제, 분쟁조정 서비스', contact: '070-7848-0794' },
    { cat: '공제·민원', name: '학교민원 SOS 지원단', region: '인천 전역', role: '특이민원 공동 대응', contact: '032-1395' }
  ]
});
