/* 규모 검증용 합성 엑셀 생성기 (체크리스트 D절).

   요구서는 **500명+ / 회, 면접 조 수십 개** 를 말하는데 우리가 검증한 것은 60명이다.
   그 간극을 재려면 진짜 엑셀이 필요하다 — 편성 엔진만 돌려서는 파싱 시간도, 화면이
   버티는지도 알 수 없기 때문이다.

   실 데이터(data/)의 **모양을 그대로 흉내낸다**:
     · 취합파일.xlsx  — 4행 헤더 · 52컬럼 · 지원자 전원
     · 희망지원자_{팀}.xlsx — 3행 헤더 · 마스터 컬럼 + 마지막 열이 면접관
     · 팀마다 헤더명을 달리 준다 (면접관 · 팀 면접관 · 인원 · 면접관 성명)
     · 일부 요청은 면접관을 비운다 → '면접관 미매칭' 제외가 실제로 생긴다
     · 일부 지원자는 두 팀에 걸친다 → 합동면접

   ⚠️ 개인정보가 아니다. 이름·학교·전공은 전부 만들어 낸 값이며, 씨앗이 같으면 언제나
      같은 파일이 나온다(재현 가능해야 측정을 비교할 수 있다).

   실행:  node scripts/make-large.mjs [인원=500] [팀수=20]
   결과:  tests/large/ (gitignore 되어 커밋되지 않는다) */
import ExcelJS from 'exceljs'
import fs from 'node:fs'
import path from 'node:path'

const N = Number(process.argv[2] ?? 500)
const TEAMS = Number(process.argv[3] ?? 20)
const OUT = path.resolve(import.meta.dirname, `../../tests/large/${N}`)

/* 결정적 난수 — 씨앗이 같으면 같은 파일이 나온다 */
let seed = 20260817
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296)
const pick = a => a[Math.floor(rnd() * a.length)]

const COLUMNS = [
  '지원자 번호', '한글성명', '생년월일', '나이', '성별', '국적', '병역구분', '복무 종료일', '계급',
  '1지망_조직', '1지망_직무', '1지망_지역', 'R&D/N-R&D', '직무', '최종학력_학교유형', '최종학력_학교명',
  '최종학력_졸업구분', '최종학력_졸업일', '최종학력_주전공', '최종학력_환산학점', '최종학력_전공환산학점',
  '최종학력_복수/부전공 구분', '최종학력_복수/부전공명', '학사1_학교명', '학사1_학교유형', '학사1_졸업구분',
  '학사1_졸업일', '학사1_주전공', '학사1_환산학점', '학사1_전공환산학점', '학사1_복수/부전공 구분',
  '학사1_복수/부전공명', '공인어학성적1_언어', '공인어학성적1_시험명', '공인어학성적1_점수/등급',
  '공인어학성적1_취득일자', '공인어학성적2_언어', '공인어학성적2_시험명', '공인어학성적2_점수/등급',
  '공인어학성적2_취득일자', '자격증1_자격증명', '자격증2_자격증명', '자격증3_자격증명', '러브지니',
  'LG Aimers', '보훈청 추천', '이전 지원 전체 횟수', '타겟랩여부', '지도교수', '1차서류 결과',
  '한글성', '한글이름',
]

const SURNAME = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황']
const GIVEN = ['서준', '도윤', '하준', '지호', '예준', '시우', '민준', '주원', '지후', '건우', '수아', '지아', '서연', '하윤', '채원', '유진']
const SCHOOL = ['가람대학교', '누리대학교', '다온대학교', '마루대학교', '새빛대학교', '한별대학교']
const MAJOR = ['컴퓨터공학', '전기전자공학', '기계공학', '화학공학', '산업공학', '재료공학', '시각디자인', '경영학']
const ROLE = ['AI·데이터', '생산기술', '로봇·자동화', '배터리 R&D', '소프트웨어', 'UX·디자인', '품질', '사업기획']
/* 과정1/2/3 = 학사/석사/박사. 실 데이터의 분포(학사가 가장 많다)를 흉내낸다 */
const COURSE = ['과정1', '과정1', '과정1', '과정1', '과정2', '과정2', '과정3']

const teamName = i => `${['미래', '로봇', '배터리', '전극', '생산', '프로세스', 'AI', '미술', '소재', '품질'][i % 10]}${Math.floor(i / 10) + 1}팀`
const teams = Array.from({ length: TEAMS }, (_, i) => teamName(i))

/* 팀마다 면접관 헤더가 다르다 — 실 데이터 20개 파일에서 관찰된 네 가지 */
const IV_HEADER = ['면접관', '팀 면접관', '인원', '면접관 성명']

const applicants = Array.from({ length: N }, (_, i) => {
  const id = 3000000 + i * 7
  const name = pick(SURNAME) + pick(GIVEN)
  return {
    id,
    name,
    course: pick(COURSE),
    school: pick(SCHOOL),
    major: pick(MAJOR),
    role: pick(ROLE),
  }
})

/** 지원자 한 명의 마스터 행 — 컬럼 순서대로 값을 채운다 */
function rowOf(a) {
  return COLUMNS.map(c => {
    switch (c) {
      case '지원자 번호': return a.id
      case '한글성명': return a.name
      case '한글성': return a.name[0]
      case '한글이름': return a.name.slice(1)
      case '최종학력_학교유형': return a.course
      case '최종학력_학교명': case '학사1_학교명': return a.school
      case '최종학력_주전공': case '학사1_주전공': return a.major
      case '1지망_직무': case '직무': return a.role
      case '나이': return 24 + Math.floor(rnd() * 6)
      case '성별': return rnd() < 0.5 ? '남' : '여'
      case '국적': return '대한민국'
      case '최종학력_환산학점': case '최종학력_전공환산학점': return (3 + rnd()).toFixed(2)
      case '1차서류 결과': return '합격'
      default: return ''
    }
  })
}

/* 팀별 요청 — 지원자를 팀에 고루 나누고, 15% 는 두 팀에 걸치게 해 합동면접을 만든다 */
const requests = new Map(teams.map(t => [t, []]))
applicants.forEach((a, i) => {
  const first = teams[i % TEAMS]
  requests.get(first).push(a)
  if (rnd() < 0.15) requests.get(teams[(i + 3) % TEAMS]).push(a)   // 합동면접
})

/* 팀별 면접관 — 팀마다 3~5명이 돌아가며 본다 */
const panels = new Map(
  teams.map((t, ti) => [t, Array.from({ length: 3 + (ti % 3) }, (_, k) => `${t.slice(0, 2)}면접${k + 1}`)]),
)

async function writeSheet(file, headerRow, header, rows) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Sheet1')
  for (let r = 1; r < headerRow; r++) ws.addRow([])       // 위쪽 빈 그룹 헤더 자리
  ws.addRow(header)
  rows.forEach(r => ws.addRow(r))
  await wb.xlsx.writeFile(file)
  return fs.statSync(file).size
}

fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

let bytes = await writeSheet(path.join(OUT, '취합파일.xlsx'), 4, COLUMNS, applicants.map(rowOf))
console.log(`취합파일.xlsx            ${applicants.length}명 · ${COLUMNS.length}컬럼 · ${(bytes / 1024).toFixed(0)}KB`)

let total = 0
let blank = 0
for (const [i, team] of teams.entries()) {
  const list = requests.get(team)
  const panel = panels.get(team)
  const header = [...COLUMNS, IV_HEADER[i % IV_HEADER.length]]
  const rows = list.map((a, k) => {
    /* 회신의 8% 는 면접관 칸이 비어 있다 — 실 데이터에서 '면접관 미매칭' 제외가 나오는 이유 */
    const iv = rnd() < 0.08 ? '' : panel[k % panel.length]
    if (!iv) blank++
    return [...rowOf(a), iv]
  })
  total += rows.length
  bytes = await writeSheet(path.join(OUT, `희망지원자_${team}_re.xlsx`), 3, header, rows)
  if (i < 2 || i === teams.length - 1)
    console.log(`희망지원자_${team}_re.xlsx  ${rows.length}건 · 헤더 "${header[header.length - 1]}" · ${(bytes / 1024).toFixed(0)}KB`)
}

console.log(`\n  지원자 ${N}명 · 팀 ${TEAMS}개 · 요청 ${total}건 (면접관 미기재 ${blank}건)`)
console.log(`  → ${path.relative(process.cwd(), OUT)}`)
