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
check('홈 화면이 뜬다', await page.locator('text=한 번 만든 면접 일정을').isVisible())

// 업무 흐름 지도 — 현행 5단계 중 어디를 맡는지, 두 트랙이 보이는가
const flow = page.locator('section[aria-labelledby="flow-heading"]')
const flowText = await flow.innerText()
check('업무 흐름 지도가 보인다', await flow.isVisible())
/* 개념도는 단계 이름을 번호 태그로 줄였다 — 다섯 단계가 모두 어딘가에 묶여 있는지만 본다 */
check('AS-IS 에 5단계가 모두 묶여 있다', ['① ②', '③', '④ ⑤'].every(s => flowText.includes(s)),
  flowText.replace(/\s+/g, ' ').slice(0, 90))
check('TO-BE 에서 ①~④ 가 사라진다고 밝힌다', flowText.includes('① ② ③ ④ 가 사라집니다'))
check('되돌아가는 거리가 대비된다', flowText.includes('처음부터 다시') && flowText.includes('여기만 다시'))
check('두 트랙 메시지가 있다', flowText.includes('오늘 도입할 수 있고') && flowText.includes('문제를 애초에 없앱니다'))
check('신청 포털 카드가 있다', (await page.locator('h3:has-text("면접 신청 포털")').count()) > 0)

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
check('데이터가 없어도 백업 패널이 보인다', await page.locator('text=정기적으로 내려받아').isVisible())

await page.locator('input[type=file][accept=".xlsx,.json"]').setInputFiles(xlsx.map(n => path.join(DATA, n)))
// 편성 완료까지 기다린다 (상단 요약 문자열이 채워진다)
await page.waitForSelector('text=/대상 \\d+명/', { timeout: 120_000 })

const side = await page.locator('aside').innerText()
check(`엑셀 ${xlsx.length}개가 목록에 남는다`, xlsx.every(n => side.includes(n)))

const summary = (await page.locator('header').first().innerText()).replace(/\s+/g, ' ')
console.log(`\n  요약: ${summary.split('HR 간사').pop()?.trim()}\n`)

check('파일 8개', summary.includes('파일 8개'), summary)
check('요청 109건', summary.includes('요청 109건'))
check('매칭 69건', summary.includes('매칭 69건'))
check('대상 60명', summary.includes('대상 60명'))

// ---------- 3. 편성 결과 ----------
/* 화면 기본값은 1일 8세션(현행 운영)이라 하한이 3일이다.
   README 의 2일·피크 3조는 엔진 기본값(14세션) 기준이며 그쪽은 단위 검사가 지킨다. */
check('최소 일수를 계산해 보여준다', side.includes('물리적 하한 3일'), side.match(/물리적 하한[^\n]*/)?.[0] ?? '')
await page.screenshot({ path: path.join(SHOTS, '2-admin.png'), fullPage: true })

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

// ---------- 6. 신청 포털 ----------
await page.goto(`${BASE}/portal/index.html`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
check('신청 포털이 뜬다', (await page.locator('body').innerText()).includes('지원자'))
await page.screenshot({ path: path.join(SHOTS, '4-portal.png'), fullPage: true })

// ---------- 결과 ----------
check('자바스크립트 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '))
check('못 받은 리소스가 없다', missing.length === 0, [...new Set(missing)].slice(0, 3).join(' | '))

await browser.close()
console.log(`\n${failed ? `${failed} FAILED` : '전부 통과'}\n`)
process.exit(failed ? 1 : 0)
