/* 끝단 검증 — 빌드본을 브라우저에 띄우고 엑셀을 넣어 편성까지 확인한다.
   서버가 없어졌으므로 이 검사가 "정말 브라우저만으로 도는가" 를 증명하는 자리다.

   실행:  node scripts/e2e.mjs [http://127.0.0.1:8899]  */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.argv[2] ?? 'http://127.0.0.1:8899'
const ROOT = path.resolve(import.meta.dirname, '../..')
const DATA = path.join(ROOT, 'data')
const SHOTS = path.join(import.meta.dirname, '../../tests/screenshots')

const xlsx = fs.readdirSync(DATA).filter(n => n.endsWith('.xlsx') && !n.startsWith('~$'))

let failed = 0
const check = (name, ok, detail = '') => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
  if (!ok) failed++
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })

/* 화면 안내(진입 팝업)는 처음 한 번 뜬다. 아래 검사들이 그 팝업에 가려지지 않도록
   '이미 봤음' 으로 시작한다 — 안내 자체는 9절에서 새 컨텍스트로 따로 본다. */
const TOUR_KEYS = ['home', 'admin', 'applicant', 'team', 'interview', 'portal']
const seenTours = target =>
  target.addInitScript(keys => {
    for (const k of keys) localStorage.setItem(`tour.seen.${k}`, '1')
  }, TOUR_KEYS)
await seenTours(page)

/* 브랜드 자산(로고)은 공개 저장소에 없다 — 배포할 때 brand/ 에 넣는다.
   없으면 화면이 조용히 숨기도록 되어 있으므로 이 404 는 오류가 아니다. */
const EXPECTED_404 = /\/brand\/|favicon/

const errors = []
const missing = []
page.on('pageerror', e => errors.push(String(e)))
page.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()))
page.on('response', r => {
  if (r.status() >= 400 && !EXPECTED_404.test(r.url())) missing.push(`${r.status()} ${r.url()}`)
})

fs.mkdirSync(SHOTS, { recursive: true })

// ---------- 1. 첫 화면 ----------
await page.goto(BASE, { waitUntil: 'networkidle' })
check('홈 화면이 뜬다', await page.locator('text=팀 간 커뮤니케이션 비용을 없앴습니다').isVisible())
check('페이지 머리(역할별 데모 제목)가 없다', (await page.locator('h1').count()) === 0)
check('요구사항 이행 체크가 6건 이상이다', (await page.locator('[data-req-item]').count()) >= 6,
  `${await page.locator('[data-req-item]').count()}건`)
check('신청 포털 카드가 있다', (await page.locator('h3:has-text("면접 신청 포털")').count()) > 0)
check('사이트 푸터가 있다', await page.locator('footer:has-text("면접 관리 시스템")').isVisible())

// 보안이 구조라는 것 — LG 심사에서 가장 먼저 나올 질문에 홈이 답한다
const trust = page.locator('section[aria-labelledby="trust-heading"]')
check('보안 섹션이 있다', await trust.isVisible())
check('보안 카드 4장 — 무전송·오프라인·도입비용·검증', (await trust.locator('article').count()) === 4)
check('개인정보 무전송을 명시한다', (await trust.innerText()).includes('PC 를 떠나지 않습니다'))
check('보안 카드가 체크 포인트로 끊겨 있다', (await trust.locator('li').count()) >= 10,
  `${await trust.locator('li').count()}개`)

// 자세히 보기 — 화면마다 들어 있는 기능이 펼쳐진다
const more = page.locator('button:has-text("자세히 보기")')
check('화면 5개에 자세히 보기가 있다', (await more.count()) === 5, `${await more.count()}개`)
await more.nth(1).click()                       // HR 간사 운영
await page.waitForTimeout(300)
check('자세히 보기를 누르면 기능 목록이 펼쳐진다',
  (await page.locator('text=제약 ①②③④ 위반 건수와 상세').isVisible()))
await page.screenshot({ path: path.join(SHOTS, '1-home.png'), fullPage: true })
await more.nth(1).click()                       // 다시 접는다

// ---------- 2. 엑셀 업로드 ----------
await page.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
check('데이터가 없어도 업로더가 보인다', await page.locator('text=취합파일과 희망지원자 파일을 놓으세요').isVisible())
/* 백업은 접힌 요약줄로 보인다 — 펼치면 안내와 버튼이 나온다 */
check('데이터가 없어도 백업 패널이 보인다', await page.locator('[data-tour="backup"]').isVisible())
await page.locator('[data-tour="backup"] summary').click()
check('백업을 펼치면 내려받기 안내가 보인다', await page.locator('text=정기적으로 내려받아').isVisible())
await page.locator('[data-tour="backup"] summary').click()

await page.locator('input[type=file][accept=".xlsx,.json"]').setInputFiles(xlsx.map(n => path.join(DATA, n)))
// 읽기 완료까지 기다린다 (상단 요약 문자열이 채워진다)
await page.waitForSelector('text=/대상 \\d+명/', { timeout: 120_000 })

const side = await page.locator('aside').innerText()
check(`엑셀 ${xlsx.length}개가 목록에 남는다`, xlsx.every(n => side.includes(n)))

const summary = (await page.locator('header').first().innerText()).replace(/\s+/g, ' ')
console.log(`\n  요약: ${summary.split('HR 간사').pop()?.trim()}\n`)

check('파일 8개', summary.includes('파일 8개'), summary)
check('요청 109건', summary.includes('요청 109건'))
check('매칭 69건', summary.includes('매칭 69건'))
check('대상 60명', summary.includes('대상 60명'))

/* 새 흐름 — 엑셀을 올려도 표는 아직 없다. 운영 설정을 확인하고
   왼쪽 하단 「편성하기」를 눌러야 표가 만들어진다. */
check('업로드 직후에는 편성 대기다', (await page.locator('[data-admin-ready]').count()) === 1)
check('업로드 직후에는 표가 없다', (await page.locator('[data-admin-slot-card]').count()) === 0)
/* 운영 설정이 스크롤 없이 다 보이는가 — 접이식(제약·Webex·백업)과 압축 배치의 목적이다 */
{
  const sb = await page.evaluate(() => {
    const el = document.querySelector('[data-admin-settings-sidebar] .overflow-y-auto')
    return { scroll: el.scrollHeight, client: el.clientHeight }
  })
  check('운영 설정이 스크롤 없이 보인다', sb.scroll <= sb.client + 2, `${sb.scroll}px / ${sb.client}px`)
}
await page.locator('aside [data-run-schedule]').click()
await page.waitForSelector('[data-admin-slot-card]', { timeout: 120_000 })
check('편성하기를 누르면 표가 생긴다 (60명)', (await page.locator('[data-admin-slot-card]').count()) === 60)

// ---------- 3. 편성 결과 ----------
/* 화면 기본값은 1일 8세션(현행 운영)이라 하한이 3일이다.
   README 의 2일·피크 3조는 엔진 기본값(14세션) 기준이며 그쪽은 단위 검사가 지킨다. */
check('최소 일수를 계산해 보여준다', side.includes('물리적 하한 3일'), side.match(/물리적 하한[^\n]*/)?.[0] ?? '')
await page.screenshot({ path: path.join(SHOTS, '2-admin.png'), fullPage: true })

// 인쇄용 진행표 — 방별 진행표 + 위원 개인표를 버튼 하나로. 보이는 미리보기가 그대로 A4 로 나간다
await page.locator('[data-print-sheets-open]').click()
await page.waitForSelector('[data-print-sheets]')
const sheetsText = await page.locator('[data-print-sheets]').innerText()
check('진행표 미리보기가 뜬다', sheetsText.includes('방별 진행표') && sheetsText.includes('면접위원 개인표'))
check('진행표에 세션 시간이 나온다', /\d{2}:\d{2}\s?[–~-]\s?\d{2}:\d{2}/.test(sheetsText))
await page.screenshot({ path: path.join(SHOTS, '8-print-sheets.png'), fullPage: false })
await page.locator('[data-print-sheets] button:has-text("편성 화면으로")').click()
await page.waitForSelector('[data-admin-slot-card]')

// ---------- 4. 새로고침해도 남는가 (IndexedDB) ----------
await page.reload({ waitUntil: 'networkidle' })
await page.waitForSelector('text=/대상 \\d+명/', { timeout: 120_000 })
check('새로고침해도 파일과 편성이 남는다', (await page.locator('header').first().innerText()).includes('대상 60명'))

// ---------- 5. 나머지 라우트 ----------
for (const [route, marker] of [['team', '면접관팀 일정'], ['applicant', '나의 면접 일정'], ['interview', '면접 진행 워크스페이스']]) {
  await page.goto(`${BASE}/#/${route}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  check(`/${route} 화면이 뜬다`, await page.locator(`text=${marker}`).first().isVisible())
  await page.screenshot({ path: path.join(SHOTS, `3-${route}.png`), fullPage: true })
}

// ---------- 6. 변경 대응 (A절) ----------
/* 이 절의 주장을 끝단에서 확인한다 — **이미 통보한 사람은 안 움직인다.**
   엑셀 투입 → 편성 → 1일차 확정 → 지원자 취소 → 재편성 → 확정분이 그대로인가. */
await page.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
await page.waitForSelector('[data-admin-slot-card]', { timeout: 120_000 })

/** 1일차 카드를 읽는 순서(세션 → 조)대로 늘어놓은 서명. 한 명이라도 자리가 바뀌면 달라진다 */
const day1Sig = () =>
  page.$eval('[data-admin-day]', sec =>
    [...sec.querySelectorAll('[data-admin-slot-card]')].map(el => el.dataset.adminSlotCard).join(','))
const placedCount = () => page.locator('[data-admin-slot-card]').count()

const before = await day1Sig()
const total0 = await placedCount()
check('변경 대응 패널이 접힌 채로 있다', (await page.locator('[data-change-bar]').count()) === 1)
check('확정 전에는 재통보 명단이 없다', (await page.locator('[data-notify-panel]').count()) === 0)

// 1일차 확정
await page.locator('[data-change-fold="confirm"]').click()
await page.locator('[data-change-confirm="0"]').click()
await page.waitForSelector('[data-admin-locked]')
const locks = await page.locator('[data-admin-locked]').count()
check('1일차를 확정하면 그 날 전원에 자물쇠가 붙는다',
  locks > 0 && locks === before.split(',').length, `${locks}건`)

// 뒤쪽 일자의 지원자 한 명을 취소한다
await page.locator('[data-change-fold="cancel"]').click()
const victim = await page.$$eval('[data-change-victim] option', opts => {
  const late = opts.find(o => /^[23]일차/.test(o.textContent ?? ''))
  return late ? { value: late.value, label: late.textContent } : null
})
check('취소할 지원자를 고를 수 있다', victim !== null)
await page.selectOption('[data-change-victim]', victim.value)
await page.waitForTimeout(400)
const preview = await page.locator('[data-change-bar]').innerText()
check('취소 전에 두 정책의 결과를 미리 보여준다',
  preview.includes('비워두면 —') && preview.includes('당기면 —'),
  preview.match(/비워두면[^\n]*/)?.[0] ?? '')

await page.locator('[data-change-cancel]').click()
await page.waitForSelector('[data-notify-panel]', { timeout: 30_000 })

check('취소한 사람이 편성에서 빠진다', (await placedCount()) === total0 - 1, `${total0} → ${await placedCount()}`)
check('확정한 1일차는 한 명도 안 움직인다', (await day1Sig()) === before)

const notice = await page.locator('[data-notify-panel]').innerText()
check('재통보 명단이 KPI 문장으로 뜬다', /\d+명 중 \d+명/.test(notice),
  notice.split('\n').find(l => l.includes('명 중')) ?? '')
check('취소가 지원자 명단에 잡힌다', notice.includes('취소'))

const movedBefore = await page.locator('[data-notify-applicants] > li').count()

// 면접관 한 명을 불가로 — 같은 팀 다른 면접관으로 교체된다
await page.locator('[data-change-fold="block"]').click()
const team = await page.$$eval('[data-change-ivteam] option', o => o[1]?.value ?? '')
await page.selectOption('[data-change-ivteam]', team)
await page.waitForTimeout(200)
const iv = await page.$$eval('[data-change-ivname] option', o => o[1]?.value ?? '')
await page.selectOption('[data-change-ivname]', iv)
await page.waitForTimeout(200)
await page.locator('[data-change-ivblock]').click()
await page.waitForTimeout(600)

check('확정분은 면접관을 바꿔도 자리가 그대로다', (await day1Sig()) === before)
check('면접관만 바뀌면 지원자 재통보 대상이 늘지 않는다',
  (await page.locator('[data-notify-applicants] > li').count()) === movedBefore,
  `${movedBefore} → ${await page.locator('[data-notify-applicants] > li').count()}`)
check('면접관 명단에는 잡힌다',
  (await page.locator('[data-notify-panel]').innerText()).includes('면접관에게 알릴 것'))

await page.screenshot({ path: path.join(SHOTS, '5-change.png'), fullPage: true })

// 되돌린다 — 뒤에 오는 검사와 다음 실행이 원래 상태를 보게 한다
await page.locator('[data-change-bar] button:has-text("전부 되돌리기")').click()
await page.waitForTimeout(600)
check('전부 되돌리면 원래 편성으로 돌아온다',
  (await placedCount()) === total0 && (await day1Sig()) === before)

// ---------- 7. 신청 포털 ----------
await page.goto(`${BASE}/portal/index.html`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
/* 포털은 편성 앱과 **같은 IndexedDB** 를 쓴다. 앱 쪽 DB 버전을 올리고 포털을 안 맞추면
   앱이 먼저 열린 브라우저에서 포털이 VersionError 로 통째로 죽는다 — 실제로 그런 적이 있다.
   그래서 "글자가 보인다" 가 아니라 **화면이 실제로 그려졌는가** 를 본다. */
await page.waitForTimeout(1200)
const portalBody = await page.locator('#app').innerText()
check('신청 포털이 뜬다', (await page.locator('#app .page').count()) === 1, portalBody.slice(0, 60))
check('포털이 앱과 같은 저장소를 문제없이 연다', !portalBody.includes('데모를 시작하지 못했습니다'))
await page.screenshot({ path: path.join(SHOTS, '4-portal.png'), fullPage: true })

// ---------- 7-b. 상단 이동줄 — 업무 순서대로인가 ----------
await page.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
await page.waitForSelector('nav[aria-label="업무 순서"]')
const navText = (await page.locator('nav[aria-label="업무 순서"]').innerText()).replace(/\s+/g, ' ').trim()
check('상단 이동줄이 업무 순서다', navText === '홈 1 면접관 지정 ↗ 2 편성 3 지원자 일정 4 면접팀 일정 5 면접 진행', navText)
check('만드는 구간과 전달 구간 사이에 경계가 있다',
  (await page.locator('[data-nav-phase-break]').count()) === 1)
check('① 은 신청 포털로 나간다', (await page.locator('[data-nav-step="1"]').getAttribute('href')) === 'portal/index.html')
/* 로고는 공개 저장소에 없다(gitignore). 배포 폴더에 있으면 CI 시그니처가 뜨고,
   없으면 자리를 접는다 — visibility 로 숨기면 86px 짜리 구멍이 남는다 */
const hasLogo = fs.existsSync(path.join(import.meta.dirname, '../dist/brand/lg-ci-lockup.jpg'))
check(hasLogo ? '로고가 있으면 CI 시그니처가 뜬다' : '로고가 없으면 마크 자리를 접는다',
  (await page.locator('[data-brand-lockup]').getAttribute('data-brand-lockup')) === (hasLogo ? 'logo' : 'text'))
check('제품명이 「면접 관리 시스템」이다',
  (await page.locator('[data-brand-lockup]').innerText()).includes('면접 관리 시스템'))
/* 페이지를 오가도 이동줄이 같은 자리 — 헤더가 상단에 고정된다 */
check('헤더가 상단에 고정된다 (sticky)',
  await page.$eval('header', el => getComputedStyle(el).position) === 'sticky')

/* 도움말 챗봇 — 우측 하단 플로팅. 열면 대화 패널과 입력창이 나온다.
   키가 없는 환경(CI)에서는 질문 시 연결 안내만 하고 밖으로 나가지 않는다 */
check('도움말 챗봇 버튼이 있다', await page.locator('[data-helpdesk-fab]').isVisible())
await page.locator('[data-helpdesk-fab]').click()
await page.waitForSelector('[data-helpdesk-panel]')
check('챗봇 패널이 열리고 입력창이 있다', await page.locator('[data-helpdesk-input]').isVisible())
check('첫 인사가 현재 화면을 알고 있다',
  (await page.locator('[data-helpdesk-panel]').innerText()).includes('② 편성'))
await page.locator('[data-helpdesk-input]').fill('테스트 질문')
await page.locator('[data-helpdesk-send]').click()
await page.waitForTimeout(400)
check('키가 없으면 연결 안내를 답한다 (외부 호출 없음)',
  (await page.locator('[data-helpdesk-panel]').innerText()).includes('연결되지 않았습니다'))
await page.locator('.hd-close').click()

await page.goto(`${BASE}/portal/index.html`, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
/* 포털만 헤더가 달라 한 번 들어오면 다른 단계로 갈 길이 없었다. 두 화면의 이동줄이 같아야 한다 —
   마크업이 React 와 정적 HTML 로 갈라져 있어서, 한쪽만 고치면 여기가 깨진다. */
const portalNav = (await page.locator('.step-rail').innerText()).replace(/\s+/g, ' ').trim()
check('포털 이동줄이 편성 앱과 같다', portalNav === navText, portalNav)
check('포털에서 ② 편성으로 갈 수 있다',
  (await page.locator('.step-chip[href="../#/admin"]').count()) === 1)
check('포털에서는 ① 이 현재 단계다',
  (await page.locator('.step-chip.is-on').getAttribute('aria-current')) === 'page')
check('포털에도 도움말 챗봇 버튼이 있다', await page.locator('[data-helpdesk-fab]').isVisible())

/* HR 화면에서 팀 화면으로 돌아올 수 있는가.
   app.js 가 HR 화면에서 #team-context 를 통째로 숨긴다(팀 선택은 팀 화면 전용) —
   역할 탭을 그 안에 두면 돌아올 길이 사라진다. 실제로 한 번 그렇게 만들었다. */
await page.locator('.role-tab[data-role="hr"]').click()
await page.waitForTimeout(600)
check('HR 화면이 열린다', (await page.locator('#app').innerText()).includes('면접 신청 취합 현황'))
check('HR 화면에서도 역할 탭이 보인다 — 팀 화면으로 돌아올 수 있다',
  await page.locator('.role-tab[data-role="team"]').isVisible())
await page.locator('.role-tab[data-role="team"]').click()
await page.waitForTimeout(600)
check('팀 화면으로 돌아온다', (await page.locator('#app').innerText()).includes('면접 희망 지원자 찾기'))

/* 검색창에 한글이 제대로 들어가는가.
   예전에는 글자마다 페이지 전체를 innerHTML 로 다시 그려서 **입력 중인 노드가 사라졌다** —
   한글은 음절이 끝날 때마다 compositionend 가 나므로 조합하던 자모가 날아갔다.
   진짜 IME 는 흉내낼 수 없으니, 그 원인인 "입력 노드가 살아남는가" 를 직접 본다. */
await page.evaluate(() => { document.querySelector('#candidate-search').dataset.alive = '1' })
await page.locator('#candidate-search').fill('컴퓨터')
await page.waitForTimeout(500)
check('검색해도 입력 노드가 안 사라진다',
  (await page.locator('#candidate-search').getAttribute('data-alive')) === '1')
check('검색어가 그대로 남는다', (await page.locator('#candidate-search').inputValue()) === '컴퓨터')
check('목록은 걸러진다',
  Number((await page.locator('.filter-count').innerText()).replace(/[^0-9]/g, '')) < 467,
  await page.locator('.filter-count').innerText())

/* 명단 엑셀 업로드 — ① 화면이 취합파일(54컬럼)을 브라우저 안에서 직접 읽는다.
   zip 해제(DecompressionStream)와 XML 해석(DOMParser)은 브라우저 전용이라 여기서만 검증된다. */
await page.setInputFiles('input[type=file][accept=".xlsx"]', path.join(DATA, '취합파일.xlsx'))
await page.waitForFunction(
  () => document.querySelector('.page-actions')?.innerText.includes('취합파일.xlsx'), null, { timeout: 60_000 })
check('취합파일을 올리면 실제 명부 467명으로 갈아탄다',
  (await page.locator('.page-actions').innerText()).includes('467'))
const rosterHeads = (await page.locator('.data-table thead').innerText()).replace(/\s+/g, ' ')
check('엑셀 명부에서는 학점·어학 열이 생긴다',
  rosterHeads.includes('학점') && rosterHeads.includes('어학'), rosterHeads)

await page.locator('[data-action="open-candidate"]').first().click()
await page.waitForSelector('#candidate-detail .detail-section')
const rosterDetail = await page.locator('#candidate-detail').innerText()
check('상세에 인적·학력·어학 항목이 묶여 나온다',
  rosterDetail.includes('생년월일') && rosterDetail.includes('환산 학점') && rosterDetail.includes('어학'))
check('엑셀 날짜가 일련값이 아니라 날짜로 보인다', /\d{4}-\d{2}-\d{2}/.test(rosterDetail))
await page.locator('#dialog-dismiss').click()

await page.locator('[data-action="reset-roster"]').click()
await page.waitForFunction(
  () => document.querySelector('.page-actions')?.innerText.includes('샘플 명단'), null, { timeout: 60_000 })
check('샘플 명단으로 되돌아온다', true)

/* 넓은 모니터에서 본문이 쪼그라들지 않는가.
   .page 에 폭 제한과 (100vw-1600)/2 패딩이 **둘 다** 걸려 있으면 정렬이 두 번 먹는다 —
   2560px 에서 1600 − 480×2 = 640px 로 무너졌었다. 헤더와 본문의 왼쪽 선도 맞아야 한다. */
{
  const wide = await browser.newContext({ viewport: { width: 2560, height: 900 } })
  await seenTours(wide)
  const pw = await wide.newPage()
  await pw.goto(`${BASE}/portal/index.html`, { waitUntil: 'networkidle' })
  await pw.waitForSelector('.data-table', { timeout: 60_000 })
  const box = await pw.evaluate(() => {
    const page = document.querySelector('.page')
    const cs = getComputedStyle(page)
    /* 헤더의 왼쪽 선 = 헤더 패딩이 끝나는 지점(로고가 시작하는 자리). 로고 유무와 무관하다 */
    const header = document.querySelector('.app-header')
    const hr = header.getBoundingClientRect()
    return {
      inner: Math.round(page.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)),
      bodyLeft: Math.round(document.querySelector('.filter-rail').getBoundingClientRect().left),
      headLeft: Math.round(hr.left + parseFloat(getComputedStyle(header).paddingLeft)),
    }
  })
  check('넓은 화면에서 포털 본문이 안 쪼그라든다', box.inner >= 1500, `본문 ${box.inner}px`)
  check('헤더와 본문의 왼쪽 선이 맞는다', box.bodyLeft === box.headLeft, `${box.headLeft} / ${box.bodyLeft}`)
  await wide.close()
}

// ---------- 8. 파일 조합 — 무엇이 있어야 편성이 되나 ----------
/* 두 파일이 하는 일이 다르다. 회신 파일은 "누가·어느 팀이·누가 면접관인가"(편성의 짝),
   취합파일은 "그 사람이 누구인가"(성명·학력). 짝이 없으면 편성 자체가 성립하지 않는다.
   저장소가 비어 있어야 하므로 새 컨텍스트에서 본다. */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  await seenTours(ctx)
  const p2 = await ctx.newPage()
  const teamOnly = xlsx.filter(n => /^희망지원자_.+\.xlsx$/.test(n.normalize('NFC')))
  const master = xlsx.filter(n => !/^희망지원자_/.test(n.normalize('NFC')))

  await p2.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
  await p2.locator('input[type=file][accept=".xlsx,.json"]').setInputFiles(master.map(n => path.join(DATA, n)))
  await p2.waitForSelector('[data-uploader-hint]', { timeout: 60_000 })
  check('취합파일만 올리면 무엇이 모자란지 알려준다',
    (await p2.locator('[data-uploader-hint="warn"]').innerText()).includes('희망지원자 파일이 없습니다'))
  check('취합파일만으로는 편성되지 않는다', (await p2.locator('[data-admin-slot-card]').count()) === 0)

  await p2.locator('input[type=file][accept=".xlsx,.json"]').setInputFiles(teamOnly.map(n => path.join(DATA, n)))
  /* 취합파일만 있던 상태도 '편성 대기' 라서, 회신 파일 파싱이 끝난 것은 요약 숫자로 확인한다 */
  await p2.waitForSelector('text=대상 60명', { timeout: 60_000 })
  check('둘 다 있으면 대상 60명', (await p2.locator('header').first().innerText()).includes('대상 60명'))
  await p2.locator('aside [data-run-schedule]').click()
  await p2.waitForSelector('[data-admin-slot-card]', { timeout: 60_000 })

  // 이제 취합파일만 뺀다 — 회신 파일이 지원자 정보를 이고 있어 편성이 유지되어야 한다.
  // 파일이 바뀌었으므로 표가 접히고, 편성하기를 다시 눌러 같은 60명이 나와야 한다.
  await p2.locator(`[aria-label="${master[0]} 삭제"]`).click()
  await p2.waitForSelector('[data-admin-ready]', { timeout: 60_000 })
  await p2.locator('aside [data-run-schedule]').click()
  await p2.waitForSelector('[data-admin-slot-card]', { timeout: 60_000 })
  check('취합파일이 없어도 회신 파일만으로 편성된다',
    (await p2.locator('[data-admin-slot-card]').count()) === 60,
    `${await p2.locator('[data-admin-slot-card]').count()}명`)
  check('취합파일 없이 읽고 있다는 것을 알려준다',
    (await p2.locator('[data-uploader-hint="info"]').innerText()).includes('취합파일 없이'))
  await ctx.close()
}

// ---------- 8-b. ① 포털 → ② 편성 — 파일 없이 이어진다 ----------
/* 같은 브라우저에서 포털이 명부·신청을 IndexedDB 에 두므로, 편성 화면은 엑셀 없이 그것을 읽는다.
   (전에는 파일 0개면 신청 경로를 시도조차 안 해서 이 흐름이 끊겨 있었다) */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  await seenTours(ctx)
  const p4 = await ctx.newPage()
  await p4.goto(`${BASE}/portal/index.html`, { waitUntil: 'networkidle' })
  await p4.waitForSelector('.data-table', { timeout: 60_000 })
  await p4.setInputFiles('input[type=file][accept=".xlsx"]', path.join(DATA, '취합파일.xlsx'))
  await p4.waitForFunction(
    () => document.querySelector('.page-actions')?.innerText.includes('467'), null, { timeout: 60_000 })
  await p4.locator('[data-action="open-candidate"]').first().click()
  await p4.waitForSelector('#candidate-detail .detail-section')
  await p4.locator('#interviewers').fill('정면접, 오면접')
  await p4.locator('#request-save').click()
  await p4.waitForTimeout(600)

  await p4.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
  await p4.waitForSelector('[data-admin-ready], [data-admin-slot-card]', { timeout: 60_000 })
  check('포털 신청이 엑셀 없이 편성 대상으로 잡힌다',
    /대상 \d+명/.test(await p4.locator('header').first().innerText()))
  if (await p4.locator('[data-admin-ready]').count()) await p4.locator('aside [data-run-schedule]').click()
  await p4.waitForSelector('[data-admin-slot-card]', { timeout: 60_000 })
  check('포털 신청만으로 표가 만들어진다', (await p4.locator('[data-admin-slot-card]').count()) >= 1)
  await ctx.close()
}

// ---------- 9. 화면 안내 — 진입 팝업과 순서 안내 ----------
/* 처음 들어온 사람이 "여기가 어디고 무엇부터 보면 되는지" 를 아는가.
   안내는 화면당 한 번만 뜨므로 기록이 없는 새 컨텍스트에서 본다. */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const p3 = await ctx.newPage()
  await p3.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
  /* 파일 넣기는 팝업이 떠 있어도 된다 — input 은 포인터를 안 쓴다 */
  await p3.locator('input[type=file][accept=".xlsx,.json"]').setInputFiles(xlsx.map(n => path.join(DATA, n)))

  await p3.waitForSelector('[data-tour-intro]', { timeout: 10_000 })
  const intro = await p3.locator('[data-tour-intro]').innerText()
  check('화면에 들어오면 무슨 화면인지 알려준다', intro.includes('HR 간사 운영'),
    intro.replace(/\s+/g, ' ').slice(0, 60))
  check('이 화면에서 볼 것을 짚어 준다', intro.includes('격자'))

  /* 엑셀 파싱이 끝나 사이드바(업로드·표 크기·편성하기)가 그려진 뒤에 둘러보기를 시작한다 —
     파싱 중에는 그 대상들이 없어 안내가 뒷 단계로 건너뛴다 */
  await p3.waitForSelector('[data-admin-ready]', { timeout: 120_000 })
  await p3.locator('[data-tour-start]').click()
  await p3.waitForSelector('[data-tour-bubble]')
  check('둘러보기가 UI 를 가리킨다', (await p3.locator('[data-tour-ring]').count()) === 1)
  const first = await p3.locator('[data-tour-bubble]').innerText()
  check('첫 단계는 엑셀 투입이다', first.includes('엑셀'), first.replace(/\s+/g, ' ').slice(0, 40))

  await p3.locator('[data-tour-next]').click()
  await p3.waitForTimeout(700)
  check('다음 단계로 넘어간다', (await p3.locator('[data-tour-bubble]').innerText()).includes('2 /'))

  await p3.keyboard.press('Escape')
  await p3.waitForTimeout(300)
  check('Esc 로 닫힌다', (await p3.locator('[data-tour-bubble]').count()) === 0)

  /* 안내를 닫았으니 이제 편성한다 — 새로고침 후에는 자동으로 다시 편성되는 것도 본다 */
  await p3.locator('aside [data-run-schedule]').click()
  await p3.waitForSelector('[data-admin-slot-card]', { timeout: 120_000 })

  await p3.reload({ waitUntil: 'networkidle' })
  await p3.waitForSelector('[data-admin-slot-card]', { timeout: 120_000 })
  await p3.waitForTimeout(900)
  check('한 번 본 안내는 다시 안 뜬다', (await p3.locator('[data-tour-intro]').count()) === 0)

  await p3.locator('[data-tour-open]').click()
  await p3.waitForSelector('[data-tour-intro]')
  check('「안내」 로 언제든 다시 볼 수 있다', (await p3.locator('[data-tour-intro]').count()) === 1)
  await p3.screenshot({ path: path.join(SHOTS, '6-tour.png'), fullPage: false })

  // 신청 포털은 별도 정적 페이지라 안내도 따로 만들었다 — 같은 규칙으로 도는지 본다
  await p3.goto(`${BASE}/portal/index.html`, { waitUntil: 'networkidle' })
  await p3.waitForSelector('.tour-intro', { timeout: 20_000 })
  check('신청 포털에도 진입 안내가 뜬다',
    (await p3.locator('.tour-intro').innerText()).includes('여기서 시작합니다'))
  await p3.locator('[data-tour-start]').click()
  await p3.waitForSelector('.tour-bubble')
  check('포털 안내도 UI 를 가리킨다', (await p3.locator('.tour-ring').count()) === 1)
  await p3.screenshot({ path: path.join(SHOTS, '7-portal-tour.png'), fullPage: false })
  await ctx.close()
}

// ---------- 결과 ----------
check('자바스크립트 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '))
check('못 받은 리소스가 없다', missing.length === 0, [...new Set(missing)].slice(0, 3).join(' | '))

await browser.close()
console.log(`\n${failed ? `${failed} FAILED` : '전부 통과'}\n`)
process.exit(failed ? 1 : 0)
