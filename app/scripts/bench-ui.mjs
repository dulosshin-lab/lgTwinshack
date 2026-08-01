/* 규모에서 화면이 버티는가 (체크리스트 D절).

   bench.mjs 는 Node 에서 파이프라인만 잰다. 담당자가 실제로 겪는 것은 **브라우저**다 —
   500명이면 격자가 수천 칸이 되고, 그걸 React 가 한 번에 그린다.

   재는 것:
     · 엑셀을 놓고 첫 격자가 뜰 때까지
     · 그려진 카드 수 · 격자 폭(가로 스크롤 여부)
     · 파라미터를 바꿨을 때 다시 그려지는 시간
     · 확정 → 취소 → 재편성(A절) 이 화면에서 몇 초인가

   실행:  node scripts/make-large.mjs 500 20
          python -m http.server 8899 --directory dist &
          node scripts/bench-ui.mjs [500] */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const N = Number(process.argv[2] ?? 500)
const BASE = process.argv[3] ?? 'http://127.0.0.1:8899'
const ROOT = path.resolve(import.meta.dirname, '../..')
const DIR = path.join(ROOT, `tests/large/${N}`)
const SHOTS = path.join(ROOT, 'tests/screenshots')

if (!fs.existsSync(DIR)) {
  console.error(`합성 데이터가 없다 — 먼저:  node scripts/make-large.mjs ${N}`)
  process.exit(1)
}
const xlsx = fs.readdirSync(DIR).filter(n => n.endsWith('.xlsx') && !n.startsWith('~$'))

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
/* 안내 팝업은 측정 대상이 아니다 */
await ctx.addInitScript(() => {
  for (const k of ['home', 'admin', 'applicant', 'team', 'interview', 'portal'])
    localStorage.setItem('tour.seen.' + k, '1')
})
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => errors.push(String(e)))

const t = (label, ms, note = '') =>
  console.log(`  ${label.padEnd(30)} ${String(Math.round(ms)).padStart(6)}ms${note ? '  ' + note : ''}`)

console.log(`\n  화면 규모 측정 — 합성 ${N}명 · 엑셀 ${xlsx.length}개 · 1600×1000\n`)

await page.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })

// ① 엑셀 투입 → 편성하기 → 첫 격자 (표는 왼쪽 하단 「편성하기」가 만든다)
let t0 = Date.now()
await page.locator('input[type=file][accept=".xlsx,.json"]').setInputFiles(xlsx.map(n => path.join(DIR, n)))
await page.waitForSelector('[data-admin-ready]', { timeout: 300_000 })
await page.locator('aside [data-run-schedule]').click()
await page.waitForSelector('[data-admin-slot-card]', { timeout: 300_000 })
const tLoad = Date.now() - t0

const cards = await page.locator('[data-admin-slot-card]').count()
const days = await page.locator('[data-admin-day]').count()
const summary = (await page.locator('header').first().innerText()).replace(/\s+/g, ' ')
t('엑셀 투입 → 첫 격자', tLoad, `카드 ${cards}개 · ${days}일치`)
console.log(`  ${'상단 요약'.padEnd(30)}         ${summary.split('안내').pop().trim()}`)

// ② 격자 폭 — 가로 스크롤이 필요한가
const width = await page.$eval('[data-admin-schedule-board] table', el => ({
  scroll: el.scrollWidth,
  client: el.parentElement.clientWidth,
}))
console.log(
  `  ${'격자 가로'.padEnd(30)}        ${width.scroll}px / 보이는 폭 ${width.client}px` +
  (width.scroll > width.client ? '  → 가로 스크롤 필요' : '  → 한 화면에 들어감'),
)

// ③ 파라미터 변경 → 다시 편성 (표 크기 10×6 → 편성하기)
await page.locator('[data-param-size="wide"]').click()
t0 = Date.now()
await page.locator('aside [data-run-schedule]').click()
await page.waitForFunction(
  () => document.querySelectorAll('[data-admin-slot-card]').length > 0 &&
        document.querySelector('[data-admin-settings-sidebar]').innerText.includes('10세션'),
  null, { timeout: 120_000 },
).catch(() => {})
await page.waitForTimeout(200)
t('표 크기 변경 → 다시 편성', Date.now() - t0, `${await page.locator('[data-admin-day]').count()}일치`)
await page.locator('[data-param-size="current"]').click()
await page.locator('aside [data-run-schedule]').click()
await page.waitForTimeout(600)

// ④ A절 — 1일차 확정 → 지원자 취소 → 재편성
await page.locator('[data-change-fold="confirm"]').click()
t0 = Date.now()
await page.locator('[data-change-confirm="0"]').click()
await page.waitForSelector('[data-admin-locked]', { timeout: 120_000 })
t('1일차 확정', Date.now() - t0, `자물쇠 ${await page.locator('[data-admin-locked]').count()}개`)

await page.locator('[data-change-fold="cancel"]').click()
const victim = await page.$$eval('[data-change-victim] option', o => o.find(x => /^[3-9]일차/.test(x.textContent))?.value)
t0 = Date.now()
await page.selectOption('[data-change-victim]', victim)
await page.waitForFunction(() => document.querySelector('[data-change-bar]').innerText.includes('비워두면'), null, { timeout: 120_000 })
t('취소 미리보기 (두 정책을 실제로 편성)', Date.now() - t0)

t0 = Date.now()
await page.locator('[data-change-cancel]').click()
await page.waitForSelector('[data-notify-panel]', { timeout: 120_000 })
const line = (await page.locator('[data-notify-panel]').innerText()).split('\n').find(l => l.includes('명 중'))
t('취소 → 재편성 → 재통보 명단', Date.now() - t0, line ?? '')

// ⑤ 다른 화면들
for (const [route, sel] of [['team', '[data-tour="team-block"]'], ['applicant', '[data-tour="my-when"]'], ['interview', '[data-tour="iv-work"]']]) {
  t0 = Date.now()
  await page.goto(`${BASE}/#/${route}`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector(sel, { timeout: 120_000 })
  t(`/${route} 화면`, Date.now() - t0)
}

await page.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
await page.waitForSelector('[data-admin-slot-card]')
await page.screenshot({ path: path.join(SHOTS, `scale-${N}.png`), fullPage: false })

console.log(`\n  JS 오류 ${errors.length}건${errors.length ? ' — ' + errors[0] : ''}`)
console.log(`  스크린샷 tests/screenshots/scale-${N}.png\n`)
await browser.close()
