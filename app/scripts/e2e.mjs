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

/** 표 하나의 눈금을 잰다 — 시간 슬롯 줄 높이와 조 열 너비.
    격자라면 줄은 내용과 무관하게 같은 높이고, 조 열은 모두 같은 폭이다.
    브라우저 반올림 때문에 ±1px 은 봐준다. */
const gridMetrics = (target, scope) =>
  target.$eval(scope, root => {
    const px = el => el.getBoundingClientRect()
    const rows = [...root.querySelectorAll('tr[data-tt-row]')].map(el => px(el).height)
    const cols = [...root.querySelectorAll('th[data-tt-col]')].map(el => px(el).width)
    const spread = xs => (xs.length ? Math.max(...xs) - Math.min(...xs) : Infinity)
    const time = root.querySelector('tr[data-tt-row] > th')
    return {
      rows: rows.length,
      cols: cols.length,
      rowH: Math.round(rows[0] ?? 0),
      colW: Math.round(cols[0] ?? 0),
      timeW: Math.round(time ? px(time).width : 0),
      rowSpread: Math.round(spread(rows) * 100) / 100,
      colSpread: Math.round(spread(cols) * 100) / 100,
      font: getComputedStyle(root.querySelector('table')).fontSize,
    }
  })

/** 점심 띠 — 한 줄만 있어야 하고 문구에 「점심」과 시각 두 개가 들어간다 */
const lunchBandOf = async (locator) => {
  const count = await locator.count()
  const text = count ? (await locator.first().innerText()).replace(/\s+/g, ' ').trim() : ''
  return { count, text, ok: count === 1 && text.includes('점심') && /\d{2}:\d{2}.\d{2}:\d{2}/.test(text) }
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
check('홈 화면이 뜬다', await page.locator('text=지원자 500명 일정을 2초 안에 편성합니다').isVisible())
check('페이지 머리(역할별 데모 제목)가 없다', (await page.locator('h1').count()) === 0)
check('요구사항 이행 체크가 6건 이상이다', (await page.locator('[data-req-item]').count()) >= 6,
  `${await page.locator('[data-req-item]').count()}건`)
/* 카드 제목은 상단 이동줄의 단계 이름과 **같아야** 한다 — 카드 다섯 장이 곧 ①~⑤ 다 */
check('① 희망자 취합 카드가 있다', (await page.locator('h3:has-text("희망자 취합")').count()) > 0)
check('사이트 푸터가 있다', await page.locator('footer:has-text("면접 AX")').isVisible())
check('푸터에 문의처가 있다',
  await page.locator('footer a[href="mailto:woobina@gmail.com"]').isVisible())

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
await more.nth(1).click()                       // ② 일정 편성
await page.waitForTimeout(300)
check('자세히 보기를 누르면 기능 목록이 펼쳐진다',
  (await page.locator('text=제약 ①②③④ 위반 건수와 상세').isVisible()))
await page.screenshot({ path: path.join(SHOTS, '1-home.png'), fullPage: true })
await more.nth(1).click()                       // 다시 접는다

// ---------- 2. 첫 진입 → 1단계 자료 → 엑셀 업로드 → 편성하기 ----------
/* ② 편성은 이제 **번호가 붙은 단계**로 시작한다. 들어오자마자 표를 그리지 않는다 —
   1단계에서 무엇으로 편성할지(① 신청 / 희망지원자 엑셀)를 먼저 고른다. */
await page.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
check('첫 진입에는 표를 그리지 않는다', (await page.locator('[data-admin-slot-card]').count()) === 0)
check('첫 진입은 1단계 자료 선택으로 시작한다', await page.locator('[data-admin-step="1"]').isVisible())
check('1~4단계가 번호 카드로 늘어선다', (await page.locator('[data-admin-step]').count()) === 4,
  `${await page.locator('[data-admin-step]').count()}장`)
/* 넷이 흰 배경·같은 테두리로만 서 있으면 순서가 아니라 설정 더미로 읽힌다 —
   원형 번호 배지가 ①②③④ 를 말하고, 카드 사이 세로선이 넷을 한 줄로 묶는다 */
{
  const badges = await page.$$eval('[data-admin-step] [data-step-badge]',
    els => els.map(el => el.textContent.trim()).join(''))
  check('단계 카드 넷에 번호 배지가 있다 (①②③④)', badges === '1234', badges)
}
/* 배지는 **순서 표시**일 뿐 진행 표시가 아니다 — 2·3·4단계는 기본값이 늘 있어 체크를 붙이면
   거짓말이 된다. 상태가 진짜로 있는 것은 1단계뿐이라, 자료가 없을 때만 주의색이 된다 */
{
  const border = await page.$eval('[data-admin-step="1"]', el => getComputedStyle(el).borderTopColor)
  check('자료가 없으면 1단계가 경고 상태다 (테두리 · 한 줄 안내)',
    (await page.locator('[data-admin-step="1"] [data-admin-step-warn]').count()) === 1
      && border === 'rgb(161, 92, 7)', border)
  check('2·3·4단계에는 가짜 진행 표시(체크)가 없다',
    (await page.locator('[data-admin-step-warn]').count()) === 1
      && (await page.locator('[data-admin-step="2"], [data-admin-step="3"], [data-admin-step="4"]')
        .filter({ hasText: '완료' }).count()) === 0)
}
check('기본 선택이 「① 신청으로 진행」이다',
  (await page.locator('[data-admin-source="portal"]').getAttribute('aria-checked')) === 'true')
check('신청이 하나도 없으면 ① 경로가 비활성이고 그 이유가 적혀 있다',
  (await page.locator('[data-admin-source="portal"]').isDisabled())
    && (await page.locator('[data-admin-source-note]').innerText()).includes('① 희망자 취합'))
check('자료를 고르기 전에는 업로더가 열려 있지 않다', (await page.locator('[data-tour="upload"]').count()) === 0)

/* 백업은 레일에서 **헤더 대화상자**로 옮겼다 — 1~4단계 순서에 섞이지 않게 */
check('데이터가 없어도 헤더에 백업 버튼이 있다', await page.locator('[data-backup-open]').isVisible())
check('레일에는 백업이 없다', (await page.locator('aside [data-backup-open]').count()) === 0)
await page.locator('[data-backup-open]').click()
await page.waitForSelector('[data-backup-dialog]')
check('백업 대화상자에 내려받기 안내가 보인다',
  (await page.locator('[data-backup-dialog]').innerText()).includes('정기적으로 내려받아'))
await page.locator('[data-backup-close]').click()
await page.waitForSelector('[data-backup-dialog]', { state: 'detached', timeout: 10_000 })
check('백업 대화상자가 닫힌다', (await page.locator('[data-backup-dialog]').count()) === 0)

/* 「희망지원자 엑셀 업로드」를 고르면 업로더가 1단계 카드 **안에서** 열린다 */
await page.locator('[data-admin-source="excel"]').click()
await page.waitForSelector('[data-tour="upload"]', { timeout: 20_000 })
check('엑셀 업로드를 고르면 업로더가 그 카드 안에서 열린다',
  (await page.locator('[data-admin-step="1"] [data-tour="upload"]').count()) === 1
    && await page.locator('text=취합파일과 희망지원자 파일을 놓으세요').isVisible())

await page.locator('input[type=file][accept=".xlsx,.json"]').setInputFiles(xlsx.map(n => path.join(DATA, n)))
// 읽기 완료까지 기다린다 (상단 요약 문자열이 채워진다)
await page.waitForSelector('text=/대상 \\d+명/', { timeout: 120_000 })

const side = await page.locator('aside').innerText()
check(`엑셀 ${xlsx.length}개가 목록에 남는다`, xlsx.every(n => side.includes(n)))
/* 자료가 잡히면 1단계는 평소 상태로 돌아간다 — 경고가 남아 있으면 그것이 곧 거짓말이다 */
check('자료가 잡히면 1단계 경고가 풀린다',
  (await page.locator('[data-admin-step-warn]').count()) === 0
    && (await page.$eval('[data-admin-step="1"]', el => getComputedStyle(el).borderTopColor)) === 'rgb(221, 221, 221)')

const summary = (await page.locator('header').first().innerText()).replace(/\s+/g, ' ')
console.log(`\n  요약: ${summary.split('HR 간사').pop()?.trim()}\n`)

check('파일 8개', summary.includes('파일 8개'), summary)
check('요청 109건', summary.includes('요청 109건'))
check('매칭 69건', summary.includes('매칭 69건'))
check('대상 60명', summary.includes('대상 60명'))

/* 엑셀을 올려도 표는 아직 없다. 2~4단계를 확인하고 「편성하기」를 눌러야 표가 만들어진다 */
check('업로드 직후에는 편성 대기다', (await page.locator('[data-admin-ready]').count()) === 1)
check('업로드 직후에는 표가 없다', (await page.locator('[data-admin-slot-card]').count()) === 0)
/* 예전에는 "레일이 스크롤 없이 다 보이는가" 를 쟀다. 단계 카드 넷이 서면서 레일 안쪽은
   세로 스크롤을 가질 수 있게 됐다 — 대신 **1단계와 「편성하기」가 스크롤 없이 한 화면에**
   있는지를 본다. 순서의 시작과 주 버튼이 동시에 보이지 않으면 단계로 읽히지 않는다. */
{
  const fit = await page.evaluate(() => {
    const box = sel => document.querySelector(sel).getBoundingClientRect()
    const inView = b => b.top >= 0 && b.bottom <= window.innerHeight
    const run = box('[data-run-schedule]')
    return {
      scrolled: Math.round(window.scrollY),
      vh: window.innerHeight,
      railH: Math.round(box('[data-admin-settings-sidebar]').height),
      step1: inView(box('[data-admin-step="1"]')),
      run: inView(run),
      runBottom: Math.round(run.bottom),
    }
  })
  check('레일을 펼친 채로 1단계와 「편성하기」가 한 화면에 보인다',
    fit.scrolled === 0 && fit.step1 && fit.run,
    `레일 ${fit.railH}px · 편성하기 하단 ${fit.runBottom}px / ${fit.vh}px`)
}

/* 「리셋」 — 1~4단계를 전부 기본값으로. 한 번 되묻는다 */
const sizeOn = key =>
  page.locator(`[data-param-size="${key}"]`).getAttribute('class').then(c => c.includes('bg-crimson'))
await page.locator('[data-param-size="full"]').click()
await page.waitForTimeout(200)
check('프리셋을 바꾸면 3단계가 따라간다', (await sizeOn('full')) && !(await sizeOn('current')))
{
  let asked = ''
  const accept = d => { asked = d.message(); void d.accept() }
  page.on('dialog', accept)
  await page.locator('[data-admin-reset]').click()
  await page.waitForTimeout(400)
  page.off('dialog', accept)
  check('리셋은 되돌리기 전에 한 번 묻는다', asked.includes('기본값'), asked.replace(/\s+/g, ' ').slice(0, 40))
}
await page.waitForSelector('[data-tour="upload"]', { timeout: 20_000 })
check('「리셋」이 1~4단계를 기본값으로 되돌린다', (await sizeOn('current')) && !(await sizeOn('full')))

await page.locator('aside [data-run-schedule]').click()
await page.waitForSelector('[data-admin-slot-card]', { timeout: 120_000 })
check('편성하기를 누르면 표가 생긴다 (60명)', (await page.locator('[data-admin-slot-card]').count()) === 60)

/* ---------- 2-b. 편성 뒤 레일은 「운영 모드」다 ---------- */
check('편성하면 1~4단계가 한 줄 요약으로 접힌다',
  (await page.locator('[data-admin-settings-toggle]').isVisible())
    && (await page.locator('[data-admin-step]').count()) === 0)
check('요약줄에 세션 · 조 · 일수가 나온다',
  /\d+세션 · \d+조 · \d+일/.test(await page.locator('[data-admin-settings-toggle]').innerText()),
  (await page.locator('[data-admin-settings-toggle]').innerText()).replace(/\s+/g, ' '))
/* 설정(8세션 · 4조)은 결과가 아니다 — 맨 윗줄이 **편성 결과**를 실제 숫자로 말해야 한다 */
{
  const banner = (await page.locator('[data-admin-result-banner]').innerText()).replace(/\s+/g, ' ')
  const cards = await page.locator('[data-admin-slot-card]').count()
  const color = await page.$eval('[data-admin-result-banner]', el => getComputedStyle(el).color)
  check('운영 모드 맨 위가 편성 결과를 말한다 (실제 인원 · 일수 · 크림슨)',
    banner.includes(`${cards}명`) && /\d+일/.test(banner) && color === 'rgb(165, 0, 52)',
    `${banner} · ${color}`)
}
/* 이미 표가 있는데 가장 진한 버튼이 표를 다시 짜는 동작이면 시선이 잘못된 곳으로 간다.
   색이 전환되는 중에 재면 중간값이 잡힌다 — 끝난 뒤에 잰다 */
{
  await page.waitForTimeout(300)
  const bg = await page.$eval('aside [data-run-schedule]', el => getComputedStyle(el).backgroundColor)
  const [r, g, b] = bg.match(/\d+/g).map(Number)
  check('운영 모드에서 「다시 편성」이 주 버튼이 아니다 (크림슨 채움이 아니다)',
    !(r === 165 && g === 0 && b === 52) && g > 200, bg)
}
check('그 자리에 변경 대응과 수동 배치가 올라온다',
  (await page.locator('aside [data-change-bar]').count()) === 1
    && (await page.locator('aside [data-tour="manual"]').count()) === 1)
/* 두 도구는 단계 카드와 같은 급의 카드다 — 그 안쪽 접이식은 하위임이 글자 크기로 보여야 한다 */
{
  const fontOf = sel => page.$eval(sel, el => parseFloat(getComputedStyle(el).fontSize))
  const px = [
    await fontOf('[data-change-bar] [data-tool-title]'),
    await fontOf('[data-change-fold="confirm"] span'),
    await fontOf('[data-tour="manual"] [data-tool-title]'),
    await fontOf('[data-manual-fold="version"] span'),
  ]
  check('변경 대응·수동 재배치 제목이 그 안쪽 접이식보다 큰 글자다',
    px[0] > px[1] && px[2] > px[3], `제목 ${px[0]}/${px[2]}px · 접이식 ${px[1]}/${px[3]}px`)
}
await page.locator('[data-admin-settings-toggle]').click()
await page.waitForSelector('[data-admin-step="1"]')
check('요약줄을 누르면 1~4단계가 다시 펴진다', (await page.locator('[data-admin-step]').count()) === 4)
await page.locator('[data-admin-settings-toggle]').click()
await page.waitForTimeout(200)
check('한 번 더 누르면 다시 접힌다', (await page.locator('[data-admin-step]').count()) === 0)

// ---------- 3. 편성 결과 ----------
/* 화면 기본값은 1일 8세션(현행 운영)이라 하한이 3일이다.
   README 의 2일·피크 3조는 엔진 기본값(14세션) 기준이며 그쪽은 단위 검사가 지킨다. */
check('최소 일수를 계산해 보여준다', side.includes('물리적 하한 3일'), side.match(/물리적 하한[^\n]*/)?.[0] ?? '')
await page.screenshot({ path: path.join(SHOTS, '2-admin.png'), fullPage: true })

// ---------- 3-b. ② 편성 격자 — 눈금이 고른가 ----------
/* 카드가 떠 있던 시절에는 면접관이 1명이냐 2명이냐에 따라 줄이 들쭉날쭉했다.
   격자로 읽히려면 줄 높이와 조 열 너비가 내용과 무관하게 같아야 한다. */
const adminGrid = await gridMetrics(page, '[data-admin-day]')
check('② 편성 시간 줄 높이가 모두 같다', adminGrid.rowSpread <= 1,
  `${adminGrid.rows}줄 · ${adminGrid.rowH}px · 편차 ${adminGrid.rowSpread}px`)
/* 줄 높이는 48px 상자 + 1px 맞물린 선 = 49px. 면접관 두 명이 들어가도 잘리지 않는 눈금이다 */
check('② 편성 줄 높이가 49px 이다 (48px 상자 + 1px 선)', Math.abs(adminGrid.rowH - 49) <= 1,
  `${adminGrid.rowH}px`)
check('② 편성 조 열 너비가 모두 같다', adminGrid.cols >= 2 && adminGrid.colSpread <= 1,
  `${adminGrid.cols}열 · ${adminGrid.colW}px · 편차 ${adminGrid.colSpread}px`)
check('② 편성 시간 열이 96px 이다', Math.abs(adminGrid.timeW - 96) <= 1, `${adminGrid.timeW}px`)
{
  const band = await lunchBandOf(page.locator('[data-admin-day]').first().locator('[data-admin-lunch]'))
  check('② 편성에 점심 띠가 한 줄 있다', band.ok, `${band.count}줄 · ${band.text}`)
}

// ---------- 3-c. ② 슬롯 속 — ④ 면접팀과 같은 문법인가 ----------
/* 슬롯 안이 조용해야 한 화면에 60명이 읽힌다. 손잡이는 손이 올라올 때만,
   팀 칩은 색 없이 테두리만, 「합동」은 ④ 와 같은 자리에. */
{
  const slot = page.locator('[data-admin-slot-card]').first()
  const handle = slot.locator('[data-admin-move-handle]')
  await page.mouse.move(0, 0)                   // 손을 뗀 상태에서 잰다
  await page.waitForTimeout(150)
  check('평상시에는 「이동」 손잡이가 안 보인다', !(await handle.isVisible()))
  await slot.hover()
  await page.waitForTimeout(150)
  check('슬롯에 마우스를 올리면 「이동」이 나타난다',
    (await handle.isVisible()) && (await handle.innerText()).includes('이동'))

  /* 골라 둔 카드는 예외다 — 지금 무엇이 골라져 있는지가 사라지면 안내 문구가 허공에 뜬다 */
  await handle.click()
  await page.waitForTimeout(150)
  await page.mouse.move(0, 0)
  await page.waitForTimeout(150)
  check('골라 둔 카드의 손잡이는 hover 를 떼도 남는다',
    (await handle.isVisible()) && (await handle.getAttribute('aria-pressed')) === 'true')
  await handle.click()                          // 되돌린다 — 뒤 검사는 원래 상태를 본다
  await page.mouse.move(0, 0)
  await page.waitForTimeout(200)
  check('고르기를 풀면 손잡이도 다시 숨는다',
    !(await handle.isVisible()) && (await page.locator('[role="status"]:has-text("이동 위치 선택 중")').count()) === 0)

  /* 팀 캡슐 색은 걷어냈다 — 여덟 색이 깔리면 지원자 이름과 「합동」이 묻힌다 */
  const chipBg = await page.$eval('[data-admin-affiliation-chip]',
    el => getComputedStyle(el).backgroundColor)
  check('팀 칩에 배경색이 칠해져 있지 않다',
    /^(transparent|rgba\(0, 0, 0, 0\))$/.test(chipBg), chipBg)

  /* 「합동」 — 한 자리가 두 팀을 묶고 있다는 사실은 편성에서 더 무겁다 */
  const joint = await page.$$eval('[data-admin-day] span',
    els => els.filter(el => el.textContent.trim() === '합동').length)
  if (joint > 0) check('② 편성에 「합동」 배지가 있다', true, `${joint}건`)
  else console.log('  skip ② 「합동」 배지 — 이 데이터에는 합동 면접이 없다')
}

// 인쇄용 진행표 — 방별 진행표 + 위원 개인표를 버튼 하나로. 보이는 미리보기가 그대로 A4 로 나간다
await page.locator('[data-print-sheets-open]').click()
await page.waitForSelector('[data-print-sheets]')
const sheetsText = await page.locator('[data-print-sheets]').innerText()
check('진행표 미리보기가 뜬다', sheetsText.includes('방별 진행표') && sheetsText.includes('면접위원 개인표'))
check('진행표에 세션 시간이 나온다', /\d{2}:\d{2}\s?[–~-]\s?\d{2}:\d{2}/.test(sheetsText))
await page.screenshot({ path: path.join(SHOTS, '8-print-sheets.png'), fullPage: false })
await page.locator('[data-print-sheets] button:has-text("편성 화면으로")').click()
await page.waitForSelector('[data-admin-slot-card]')

// ---------- 3-d. 표 머리 — 조 번호만 세운다 ----------
/* 「샘플 링크」 표기는 걷어냈다. 링크 기능 자체는 그대로다(상세·진행표·③ 화면이 안내한다) */
check('표 머리에 「샘플 링크」 표기가 없다',
  !(await page.locator('[data-admin-day] thead').first().innerText()).includes('샘플'))

// ---------- 3-e. 제약 카드 — 스크롤해도 붙어 있고, 옮기면 다시 센다 ----------
/* 드래그로 한 사람을 옮기는 순간 ③④ 숫자가 바뀐다. 그 숫자가 화면 밖에 있으면
   담당자는 무엇을 대가로 옮겼는지 모른 채 옮기게 된다 — 그래서 sticky 로 붙여 두었다. */
{
  await page.evaluate(() => window.scrollTo(0, 800))
  await page.waitForTimeout(300)
  const box = await page.$eval('[data-admin-conditions]', el => {
    const r = el.getBoundingClientRect()
    return { pos: getComputedStyle(el).position, top: Math.round(r.top), bottom: Math.round(r.bottom) }
  })
  const scrolled = await page.evaluate(() => Math.round(window.scrollY))
  check('제약 카드가 스크롤한 뒤에도 화면에 보인다 (sticky)',
    box.pos === 'sticky' && scrolled > 200 && box.top >= 0 && box.bottom <= 1000,
    `scrollY ${scrolled} · top ${box.top}px · bottom ${box.bottom}px`)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(200)
}

const ruleCounts = () =>
  page.$$eval('[data-admin-conditions] article .tnum', els => els.map(e => e.textContent.trim()).join(','))
{
  const before = await ruleCounts()
  const card = page.locator('[data-admin-slot-card]:not([data-admin-locked])').first()
  await card.hover()
  await card.locator('[data-admin-move-handle]').click()
  await page.waitForSelector('[data-admin-empty-slot]:not([disabled])', { timeout: 15_000 })
  await page.locator('[data-admin-empty-slot]:not([disabled])').first().click()
  await page.waitForTimeout(400)
  const after = await ruleCounts()
  check('옮기면 제약 카드 숫자가 그 자리에서 다시 계산된다', before !== after, `${before} → ${after}`)
  await page.locator('[data-tour="manual"] button:has-text("자동 편성으로 되돌리기")').click()
  await page.waitForTimeout(400)
  check('되돌리면 제약 카드 숫자도 함께 돌아온다', (await ruleCounts()) === before, before)
}

// ---------- 3-f. 햄버거 — 접으면 표가 전체 폭을 쓴다 ----------
const boardWidth = () => page.$eval('[data-admin-schedule-board]', el => Math.round(el.getBoundingClientRect().width))
{
  const opened = await boardWidth()
  await page.locator('[data-admin-rail-toggle]').click()
  await page.waitForTimeout(350)
  const collapsed = await boardWidth()
  check('햄버거로 레일을 접으면 표가 넓어진다',
    (await page.locator('[data-admin-settings-sidebar]').count()) === 0 && collapsed > opened + 200,
    `${opened}px → ${collapsed}px`)
  await page.locator('[data-admin-rail-toggle]').click()
  await page.waitForSelector('[data-admin-settings-sidebar]')
  await page.waitForTimeout(250)
  check('다시 누르면 레일이 펴진다', Math.abs((await boardWidth()) - opened) <= 2,
    `${collapsed}px → ${await boardWidth()}px`)
}

// ---------- 3-g. 재편성 경고 — 문구가 정확한가 ----------
/* A절 보장에 따라 **확정 통보분은 재편성해도 움직이지 않는다.**
   사라지는 것은 손으로 옮긴 배치와 확정되지 않은 자리다. 경고가 그것을 그대로 말해야 한다. */
{
  const sigOf = () =>
    page.$eval('[data-admin-day]', sec =>
      [...sec.querySelectorAll('[data-admin-slot-card]')].map(el => el.dataset.adminSlotCard).join(','))
  await page.locator('[data-admin-settings-toggle]').click()
  await page.waitForSelector('[data-param-size="wide"]')
  await page.locator('[data-param-size="wide"]').click()
  await page.waitForTimeout(200)
  const sigBefore = await sigOf()
  const totalBefore = await page.locator('[data-admin-slot-card]').count()

  await page.locator('aside [data-run-schedule]').click()
  await page.waitForSelector('[data-rerun-dialog]', { timeout: 15_000 })
  const warn = (await page.locator('[data-rerun-dialog]').innerText()).replace(/\s+/g, ' ')
  check('설정을 바꾸고 다시 편성하면 경고가 뜬다', warn.length > 0)
  check('경고가 확정 통보분은 안 움직인다고 말한다', warn.includes('확정 통보분은 움직이지 않습니다'), warn.slice(0, 60))
  check('경고가 사라지는 것을 정확히 말한다',
    warn.includes('손으로 옮긴 배치') && warn.includes('확정하지 않은 자리'))
  check('선택지가 셋이다 (저장하고 계속 · 그냥 계속 · 취소)',
    (await page.locator('[data-rerun-save]').count()) === 1
      && (await page.locator('[data-rerun-go]').count()) === 1
      && (await page.locator('[data-rerun-cancel]').count()) === 1)

  await page.locator('[data-rerun-cancel]').click()
  await page.waitForSelector('[data-rerun-dialog]', { state: 'detached', timeout: 10_000 })
  check('취소하면 표가 그대로다',
    (await page.locator('[data-admin-slot-card]').count()) === totalBefore && (await sigOf()) === sigBefore)

  // 원래 크기로 되돌리고 설정을 다시 접는다 — 뒤 검사들이 8×4 표를 본다
  await page.locator('[data-param-size="current"]').click()
  await page.waitForTimeout(200)
  await page.locator('[data-admin-settings-toggle]').click()
  await page.waitForTimeout(200)
}

// ---------- 4. 새로고침해도 남는가 (IndexedDB + 마지막 설정) ----------
/* 자동 편성은 없앴다. 대신 「편성하기」를 눌러 본 브라우저는 그때의 설정과 고른 자료가
   localStorage 에 남아 있어 새로고침하면 같은 표가 그대로 살아난다. */
await page.reload({ waitUntil: 'networkidle' })
await page.waitForSelector('text=/대상 \\d+명/', { timeout: 120_000 })
await page.waitForSelector('[data-admin-slot-card]', { timeout: 120_000 })
check('새로고침해도 파일과 편성이 남는다',
  (await page.locator('header').first().innerText()).includes('대상 60명')
    && (await page.locator('[data-admin-slot-card]').count()) === 60,
  `${await page.locator('[data-admin-slot-card]').count()}명`)
check('새로고침한 뒤에도 레일은 운영 모드다', (await page.locator('[data-admin-settings-toggle]').count()) === 1)

// ---------- 5. 나머지 라우트 ----------
for (const [route, marker] of [['team', '면접관팀 일정'], ['applicant', '나의 면접 일정'], ['interview', '면접 진행 워크스페이스']]) {
  await page.goto(`${BASE}/#/${route}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  check(`/${route} 화면이 뜬다`, await page.locator(`text=${marker}`).first().isVisible())
  await page.screenshot({ path: path.join(SHOTS, `3-${route}.png`), fullPage: true })
}

// ---------- 5-b. ④ 면접팀 격자 — ② 편성과 같은 문법인가 ----------
/* 두 표는 같은 격자여야 한다. 눈금이 어긋나면 화면마다 다른 표처럼 읽힌다. */
await page.goto(`${BASE}/#/team`, { waitUntil: 'networkidle' })
await page.waitForSelector('[data-team-timetable] table', { timeout: 60_000 })
const teamGrid = await gridMetrics(page, '[data-team-timetable] section')
check('④ 면접팀 시간 줄 높이가 모두 같다', teamGrid.rowSpread <= 1,
  `${teamGrid.rows}줄 · ${teamGrid.rowH}px · 편차 ${teamGrid.rowSpread}px`)
/* 눈금은 index.css 의 --tt-row-h 한 곳에서 나온다 — 한쪽만 커지면 두 표라는 말이 깨진다 */
check('④ 면접팀 줄 높이도 49px 이다', Math.abs(teamGrid.rowH - 49) <= 1, `${teamGrid.rowH}px`)
check('④ 면접팀 조 열 너비가 모두 같다', teamGrid.cols >= 2 && teamGrid.colSpread <= 1,
  `${teamGrid.cols}열 · ${teamGrid.colW}px · 편차 ${teamGrid.colSpread}px`)
{
  const band = await lunchBandOf(page.locator('[data-team-timetable] section').first().locator('[data-team-lunch]'))
  check('④ 면접팀에도 점심 띠가 한 줄 있다', band.ok, `${band.count}줄 · ${band.text}`)
}
check('두 표가 같은 줄 높이·시간 열 폭·글자 크기를 쓴다',
  Math.abs(adminGrid.rowH - teamGrid.rowH) <= 1
    && Math.abs(adminGrid.timeW - teamGrid.timeW) <= 1
    && adminGrid.font === teamGrid.font,
  `② ${adminGrid.rowH}px/${adminGrid.timeW}px/${adminGrid.font} · ④ ${teamGrid.rowH}px/${teamGrid.timeW}px/${teamGrid.font}`)
/* 점선 「빈 슬롯」 버튼은 걷어냈다 — 빈 칸은 격자의 빈 칸이고, 끌어올 수 있을 때만 켜진다 */
await page.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
await page.waitForSelector('[data-admin-slot-card]', { timeout: 120_000 })
check('빈 칸은 평소에 꺼져 있다 (끌 수 있을 때만 켜진다)',
  (await page.locator('[data-admin-empty-slot]:not([disabled])').count()) === 0,
  `${await page.locator('[data-admin-empty-slot]').count()}칸`)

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

/* 격자로 바꾼 뒤에도 잠금과 이동이 그대로인가 — 확정분은 못 끌고, 나머지는 끌 수 있다 */
check('확정 통보분은 끌 수 없다',
  (await page.locator('[data-admin-locked][draggable="true"]').count()) === 0
    && (await page.locator('[data-admin-locked] [data-admin-move-handle]').count()) === 0)
const freeCard = '[data-admin-slot-card]:not([data-admin-locked])'
check('확정 안 된 칸은 끌 수 있다',
  (await page.locator(`${freeCard}[draggable="true"]`).count()) > 0,
  `${await page.locator(`${freeCard}[draggable="true"]`).count()}칸`)

/* 드래그를 못 쓰는 손에도 같은 이동이 있다 — 손잡이로 고르면 갈 수 있는 빈 칸만 켜진다.
   손잡이는 손이 올라와야 폭이 생기므로 칸을 먼저 짚는다(키보드로는 Tab 이 같은 일을 한다) */
const freeSlot = page.locator(freeCard).first()
const handle = freeSlot.locator('[data-admin-move-handle]')
await freeSlot.hover()
await handle.click()
await page.waitForSelector('[data-admin-empty-slot]:not([disabled])', { timeout: 15_000 }).catch(() => {})
check('칸을 고르면 갈 수 있는 빈 칸만 켜진다',
  (await page.locator('[data-admin-empty-slot]:not([disabled])').count()) > 0,
  `${await page.locator('[data-admin-empty-slot]:not([disabled])').count()}칸 / 빈 칸 ${await page.locator('[data-admin-empty-slot]').count()}개`)
await handle.click()                            // 되돌린다 — 뒤 검사는 원래 상태를 본다
await page.waitForTimeout(200)
check('고르기를 취소하면 다시 다 꺼진다',
  (await page.locator('[data-admin-empty-slot]:not([disabled])').count()) === 0)

// 뒤쪽 일자의 지원자 한 명을 취소한다
await page.locator('[data-change-fold="cancel"]').click()
/* 접이식은 항목마다 따로 여닫는다 — 취소를 넣다가 확정 현황을 잠깐 보려고 열었을 뿐인데
   하던 자리가 닫히면 안 된다. 위에서 「통보 확정」을 이미 펴 두었다 */
{
  const openState = id => page.locator(`[data-change-fold="${id}"]`).getAttribute('aria-expanded')
  check('접이식을 둘 연달아 열면 둘 다 열려 있다',
    (await openState('confirm')) === 'true' && (await openState('cancel')) === 'true',
    `확정 ${await openState('confirm')} · 취소 ${await openState('cancel')}`)
  await page.locator('[data-change-fold="confirm"]').click()
  await page.waitForTimeout(200)
  check('열린 항목을 다시 누르면 그것만 닫힌다',
    (await openState('confirm')) === 'false' && (await openState('cancel')) === 'true',
    `확정 ${await openState('confirm')} · 취소 ${await openState('cancel')}`)
}
const victim = await page.$$eval('[data-change-victim] option', opts => {
  const late = opts.find(o => /^[23]일차/.test(o.textContent ?? ''))
  return late ? { value: late.value, label: late.textContent } : null
})
check('취소할 지원자를 고를 수 있다', victim !== null)
await page.selectOption('[data-change-victim]', victim.value)
await page.waitForTimeout(400)
const preview = await page.locator('[data-change-bar]').innerText()
check('취소 전에 두 정책의 결과를 미리 보여준다',
  preview.includes('비워두면:') && preview.includes('당기면:'),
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

// ---------- 7. 신청 포털 (#/portal) ----------
/* ① 은 이제 별도 정적 페이지가 아니라 **같은 SPA 의 라우트**다 — 같은 IndexedDB 를
   같은 코드(io/idb.ts)로 열므로 버전 어긋남 자체가 사라졌다.

   업무 순서를 그대로 따라간다. **빈 화면에서 시작한다** — 미리 채워 둔 명단도 신청도 없다:
     빈 상태 진입 → 샘플 명단 업로드 → 전달 → 팀이 한 명 신청 →
     진짜 명단(취합파일)으로 갈아타기(이전 신청 정리) → 각 조직에 전달 →
     팀 화면에 목록 등장 → 신청 → 희망자 선택 완료 → HR 현황에 완료로 뜬다 → 선택 다시 열기
     → HR 이 희망자 취합을 마감하고 ② 편성으로 넘어간다(7-c). */
await page.goto(`${BASE}/#/portal`, { waitUntil: 'networkidle' })
await page.waitForSelector('[data-portal-publish]', { timeout: 60_000 })
check('포털은 HR 화면으로 열린다',
  await page.locator('h1:has-text("면접 희망자 취합 · 각 조직 전달")').isVisible())
check('HR 탭이 선택된 상태다',
  (await page.locator('[data-portal-role="hr"]').getAttribute('aria-selected')) === 'true')

/* 첫 진입은 **빈 상태**다 — 명단 0명 · 신청 0건 · 미전달. HR 이 1단계부터 밟는 화면이다 */
const rosterBadge0 = await page.locator('[data-portal-roster-badge]').innerText()
check('첫 진입은 명단이 비어 있다', rosterBadge0.includes('명단 없음'), rosterBadge0)
check('명단이 없으면 1단계가 무엇을 올릴지 알려준다',
  (await page.locator('[data-portal-roster-empty]').innerText()).includes('취합파일.xlsx'))
const req0 = await page.$$eval('[data-portal-team-count]', els =>
  els.reduce((n, el) => n + Number(el.textContent.replace(/\D/g, '')), 0))
check('첫 진입은 신청이 0건이다', req0 === 0, `${req0}건`)
check('첫 진입은 아직 전달 전이다',
  (await page.locator('[data-portal-published]').count()) === 0
    && (await page.locator('[data-portal-publish]').isDisabled()))
check('팀별 신청 현황이 나온다',
  (await page.locator('[aria-labelledby="team-status-title"]').innerText()).includes('AI솔루션팀'))
check('포털에도 도움말 챗봇 버튼이 있다', await page.locator('[data-helpdesk-fab]').isVisible())

/* 3단계도 1·2단계와 같은 카드 — 세 단계가 같은 문법으로 읽혀야 순서로 보인다.
   JSON 미리보기 판은 걷어냈지만 다운로드 버튼은 남는다 (팀 PC 가 다를 때 ② 로 건너가는 길) */
const statusCard = page.locator('[data-tour="portal-status"]')
check('3단계도 1·2단계와 같은 카드다',
  (await statusCard.getAttribute('class')).includes('portal-panel')
    && (await statusCard.innerText()).includes('3단계'))
check('JSON 미리보기 판이 없다', (await page.locator('[data-portal-json]').count()) === 0)
check('scheduler-input.json 다운로드 버튼은 남아 있다',
  (await page.locator('[data-portal-download]').count()) === 1)
/* 막대는 "많이 고른 팀이 잘한 것" 처럼 읽혀 완료 여부를 가렸다 — 폭을 그리는 인라인 스타일이 없어야 한다 */
check('팀별 현황에 막대 그래프가 없다',
  await page.$eval('[aria-labelledby="team-status-title"]',
    el => el.querySelectorAll('[style*="width"], progress, [role="progressbar"]').length === 0))

/* 「샘플 명단 업로드」를 눌렀을 때만 명단이 채워진다 */
await page.locator('[data-roster-sample]').click()
await page.waitForFunction(
  () => document.querySelector('[data-portal-roster-badge]')?.textContent.includes('467'),
  null, { timeout: 60_000 })
check('「샘플 명단 업로드」를 누르면 명단이 채워진다',
  (await page.locator('[data-portal-roster-badge]').innerText()).includes('샘플 명단'),
  await page.locator('[data-portal-roster-badge]').innerText())
check('명단이 차면 빈 상태 안내가 사라진다', (await page.locator('[data-portal-roster-empty]').count()) === 0)
await page.screenshot({ path: path.join(SHOTS, '4-portal.png'), fullPage: true })

/* 샘플로 한 번 굴려 본다 — 전달하고 팀이 한 명 신청한다.
   바로 뒤에서 진짜 명단으로 갈아탈 때 "새 명단에 없는 신청을 정리했다" 가 사실인지 이 한 건이 증명한다 */
await page.locator('[data-portal-publish]').click()
await page.waitForSelector('[data-portal-published]', { timeout: 20_000 })
await page.locator('[data-portal-role="team"]').click()
await page.waitForSelector('[data-portal-table]', { timeout: 60_000 })
await page.locator('[data-portal-open]').first().click()
await page.waitForSelector('[data-portal-detail-section]')
await page.locator('#interviewers').fill('샘플면접')
await page.locator('[data-portal-save]').click()
await page.waitForSelector('[data-portal-dialog]', { state: 'detached', timeout: 10_000 })
check('샘플 명단으로도 신청이 저장된다',
  (await page.locator('[data-portal-mine]').innerText()).includes('1건'),
  await page.locator('[data-portal-mine]').innerText())
await page.locator('[data-portal-role="hr"]').click()
await page.waitForSelector('[data-portal-publish]')

/* 1단계 — 명단 엑셀 업로드. ① 화면이 취합파일(54컬럼)을 브라우저 안에서 직접 읽는다.
   zip 해제(DecompressionStream)와 XML 해석(DOMParser)은 브라우저 전용이라 여기서만 검증된다. */
await page.setInputFiles('input[type=file][accept=".xlsx"]', path.join(DATA, '취합파일.xlsx'))
/* 샘플 업로드 결과 카드가 이미 떠 있다 — 그 카드를 읽고 지나가지 않도록 **파일명이 바뀔 때까지** 기다린다 */
await page.waitForFunction(
  () => document.querySelector('[data-portal-upload-result]')?.textContent.includes('취합파일.xlsx'),
  null, { timeout: 60_000 })
const uploadCard = (await page.locator('[data-portal-upload-result]').innerText()).replace(/\s+/g, ' ')
check('업로드 결과에 파일명과 읽은 인원이 나온다',
  uploadCard.includes('취합파일.xlsx') && uploadCard.includes('467명을 읽었습니다'), uploadCard.slice(0, 60))
check('새 명단에 없는 이전 신청을 정리했다고 알린다',
  /이전 신청 \d+건을 정리했습니다/.test(uploadCard), uploadCard.match(/이전 신청[^ ]* \d+건[^—]*/)?.[0] ?? '')
check('취합파일을 올리면 실제 명부 467명으로 갈아탄다',
  (await page.locator('[data-portal-roster-badge]').innerText()).includes('467'))

/* 전달 전 — 팀 화면은 목록을 감추고 기다리라고 말한다 */
await page.locator('[data-portal-role="team"]').click()
await page.waitForSelector('[data-portal-wait]', { timeout: 20_000 })
check('팀 화면 제목이 팀 담당자용으로 바뀐다',
  await page.locator('h1:has-text("면접 희망 지원자 찾기")').isVisible())
check('전달 전에는 지원자 목록이 없다', (await page.locator('[data-portal-table]').count()) === 0)
check('전달 전 팀 화면은 기다리라고 알린다',
  (await page.locator('[data-portal-wait]').innerText()).includes('아직 명단을 전달하지 않았습니다'))

/* 2단계 — 각 조직에 전달 */
await page.locator('[data-portal-role="hr"]').click()
await page.waitForSelector('[data-portal-publish]')
await page.locator('[data-portal-publish]').click()
await page.waitForSelector('[data-portal-published]', { timeout: 20_000 })
const publishedAt = await page.locator('[data-portal-published]').innerText()
check('전달하면 인원과 시각이 남는다',
  /467명 · \d+월 \d+일 \d{2}:\d{2} 전달됨/.test(publishedAt), publishedAt)
check('전달한 뒤에는 전달 버튼이 잠긴다', await page.locator('[data-portal-publish]').isDisabled())

/* 3단계 — 전달한 뒤에야 팀 화면에 목록이 나타난다 */
await page.locator('[data-portal-role="team"]').click()
await page.waitForSelector('[data-portal-table]', { timeout: 60_000 })
check('전달하면 팀 화면에 지원자 목록이 나타난다', (await page.locator('[data-portal-table]').count()) === 1)
/* 머리 텍스트에는 열 이름 말고도 `<>`(너비 손잡이)와 ▲▼(정렬 방향)이 섞여 있다 —
   그것들은 장식이라 걷어내고 이름만 본다 */
const headText = async () =>
  (await page.locator('[data-portal-table] thead').innerText()).replace(/[<>▲▼]/g, '').replace(/\s+/g, ' ').trim()
const rosterHeads = await headText()
check('엑셀 명부에서는 학점·어학 열이 생긴다',
  rosterHeads.includes('학점') && rosterHeads.includes('어학'), rosterHeads)

// ---------- 7-a. 지원자 목록 표 — 한 쪽 100명 · 머리로 정렬 · 손잡이로 너비 ----------
/* 담당자는 467명을 훑으며 고른다. 25명씩 끊으면 쪽 넘기기가 일이 되고,
   훑으려면 원하는 기준으로 세울 수 있어야 하며, 열 너비도 손에 맞아야 한다. */
const rowCount = () => page.locator('[data-portal-table] tbody tr').count()
const firstName = () => page.locator('[data-portal-table] tbody tr').first().locator('td').first().innerText()
const sortState = col => page.locator(`[data-portal-table] th[data-portal-col="${col}"]`).getAttribute('aria-sort')
const colWidth = col =>
  page.$eval(`[data-portal-table] th[data-portal-col="${col}"]`, el => Math.round(el.getBoundingClientRect().width))

check('한 쪽에 100명까지 나온다', (await rowCount()) === 100, `${await rowCount()}줄`)
check('이동줄이 1~100 / 467 이다',
  (await page.locator('[data-portal-prev]').locator('xpath=../..').innerText()).replace(/\s+/g, ' ').includes('1~100 / 467'))
check('정렬 전에는 어느 열도 세워져 있지 않다', (await sortState('name')) === 'none')

/** 첫 칸은 아바타·이름·번호가 겹쳐 있다 — 사람을 가리키는 것은 두 번째 줄(이름)이다 */
const nameOf = cell => cell.split('\n')[1] ?? cell
const idOrderFirst = await firstName()
await page.locator('[data-portal-sort="name"]').click()
await page.waitForTimeout(300)
const ascFirst = await firstName()
const ascPage = await page.$$eval('[data-portal-table] tbody tr td:first-child', els => els.map(el => el.innerText))
check('머리를 누르면 그 열로 정렬된다 (오름차순)',
  (await sortState('name')) === 'ascending' && ascFirst !== idOrderFirst,
  `${nameOf(idOrderFirst)} → ${nameOf(ascFirst)}`)

await page.locator('[data-portal-sort="name"]').click()
await page.waitForTimeout(300)
const descFirst = await firstName()
check('다시 누르면 역순이 된다',
  (await sortState('name')) === 'descending' && descFirst !== ascFirst,
  `${nameOf(ascFirst)} → ${nameOf(descFirst)}`)

/* 정렬은 보이는 100명이 아니라 **467명 전체**에 걸려야 한다.
   전체를 세웠다면 내림차순의 첫 사람(이름이 가장 뒤)은 오름차순 첫 쪽(가장 앞 100명)에 없다.
   보이는 100명만 뒤집었다면 같은 100명 안에서 나오므로 반드시 걸린다. */
check('정렬이 보이는 100명이 아니라 467명 전체에 걸린다',
  (await rowCount()) === 100 && !ascPage.includes(descFirst),
  `내림차순 첫 사람 ${nameOf(descFirst)}`)

await page.locator('[data-portal-sort="name"]').click()
await page.waitForTimeout(300)
check('세 번째로 누르면 정렬이 풀려 원래 순서로 돌아온다',
  (await sortState('name')) === 'none' && (await firstName()) === idOrderFirst)

/* 손잡이 — 끌면 그 열만 넓어지고, 끌기가 정렬을 발동시키면 안 된다 */
const widthBefore = await colWidth('name')
const grip = await page.locator('[data-portal-resizer="name"]').boundingBox()
await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
await page.mouse.down()
await page.mouse.move(grip.x + grip.width / 2 + 90, grip.y + grip.height / 2, { steps: 8 })
await page.mouse.up()
await page.waitForTimeout(300)
const widthAfter = await colWidth('name')
check('손잡이를 끌면 그 열 너비가 바뀐다', widthAfter > widthBefore + 40, `${widthBefore}px → ${widthAfter}px`)
check('끌어도 정렬은 발동하지 않는다',
  (await sortState('name')) === 'none' && (await firstName()) === idOrderFirst)
check('머리 텍스트에는 손잡이 글자가 섞여도 열 이름은 그대로다',
  (await headText()).includes('지원자') && (await headText()).includes('작업'))
check('마지막 열(작업)에는 손잡이도 정렬도 없다',
  (await page.locator('[data-portal-resizer="action"]').count()) === 0
    && (await page.locator('[data-portal-sort="action"]').count()) === 0)

/* 손잡이를 두 번 누르면 기본 너비로 — 뒤의 검사들이 원래 표를 보게 되돌린다 */
await page.locator('[data-portal-resizer="name"]').dblclick()
await page.waitForTimeout(300)
check('손잡이를 두 번 누르면 기본 너비로 돌아간다',
  Math.abs((await colWidth('name')) - widthBefore) <= 2, `${await colWidth('name')}px`)

/* 면접관 없는 신청은 거절된다 — 편성 대상이 아니기 때문이다 */
const mineBefore = Number((await page.locator('[data-portal-mine]').innerText()).replace(/\D/g, ''))
await page.locator('[data-portal-open]').first().click()
await page.waitForSelector('[data-portal-detail-section]')
const rosterDetail = await page.locator('[data-portal-detail]').innerText()
check('상세에 인적·학력·어학 항목이 묶여 나온다',
  rosterDetail.includes('생년월일') && rosterDetail.includes('환산 학점') && rosterDetail.includes('어학'))
check('엑셀 날짜가 일련값이 아니라 날짜로 보인다', /\d{4}-\d{2}-\d{2}/.test(rosterDetail))
await page.locator('#interviewers').fill('   ')
await page.locator('[data-portal-save]').click()
await page.waitForTimeout(300)
check('면접관 없는 신청은 거절한다',
  (await page.locator('[data-portal-form-error]').innerText()).includes('면접관을 한 명 이상'))

/* 신청 저장 — 내 팀 신청이 1건 늘어난다 */
await page.locator('#interviewers').fill('검면접, 이면접')
await page.locator('[data-portal-save]').click()
await page.waitForFunction(
  n => Number(document.querySelector('[data-portal-mine]')?.textContent.replace(/\D/g, '')) === n + 1,
  mineBefore, { timeout: 10_000 })
check('신청을 저장하면 내 팀 신청이 1건 늘어난다', true, `${mineBefore} → ${mineBefore + 1}`)

/* 「희망자 선택 완료」 — 그 팀만 읽기 전용으로 잠긴다 */
await page.locator('[data-portal-lock]').click()
await page.waitForSelector('[data-portal-locked]', { timeout: 20_000 })
const lockedBadge = await page.locator('[data-portal-locked]').innerText()
check('선택 완료를 누르면 완료 시각 배지가 붙는다',
  /선택 완료 · \d+월 \d+일 \d{2}:\d{2}/.test(lockedBadge), lockedBadge)
check('잠기면 다시 열기 버튼으로 바뀐다',
  (await page.locator('[data-portal-lock]').count()) === 0
    && (await page.locator('[data-portal-unlock]').isVisible()))
await page.locator('[data-portal-open]').first().click()
await page.waitForSelector('[data-portal-readonly]')
check('잠긴 팀은 상세에서 저장·취소를 할 수 없다',
  (await page.locator('[data-portal-save]').count()) === 0
    && (await page.locator('[data-portal-cancel]').count()) === 0)
await page.locator('[data-portal-dismiss]').click()

/* HR 현황이 그 팀을 완료로 잡는가 */
await page.locator('[data-portal-role="hr"]').click()
await page.waitForSelector('[data-portal-team-status="ai"]', { timeout: 20_000 })
check('HR 현황에 그 팀이 「선택 완료」로 뜬다',
  (await page.locator('[data-portal-team-status="ai"]').innerText()).includes('선택 완료'),
  await page.locator('[data-portal-team-status="ai"]').innerText())
check('선택 완료 팀 수가 지표에 잡힌다',
  (await page.locator('[data-portal-metric="done"] [data-portal-metric-value]').innerText()).trim() === '1',
  await page.locator('[data-portal-metric="done"] [data-portal-metric-value]').innerText())

/* 「선택 다시 열기」 — 팀이 스스로 푼다 */
await page.locator('[data-portal-role="team"]').click()
await page.waitForSelector('[data-portal-unlock]')
await page.locator('[data-portal-unlock]').click()
await page.waitForSelector('[data-portal-lock]', { timeout: 20_000 })
check('선택 다시 열기로 팀이 스스로 푼다', (await page.locator('[data-portal-locked]').count()) === 0)
await page.locator('[data-portal-role="hr"]').click()
await page.waitForSelector('[data-portal-team-status="ai"]')
check('HR 현황이 다시 「선택 중」으로 돌아온다',
  (await page.locator('[data-portal-team-status="ai"]').innerText()).includes('선택 중'))

/* 다시 샘플 명단으로 — 명단이 바뀌면 전달도 처음으로 돌아간다 */
await page.locator('[data-roster-sample]').click()
await page.waitForFunction(
  () => document.querySelector('[data-portal-roster-badge]')?.textContent.includes('샘플 명단'),
  null, { timeout: 60_000 })
check('샘플 명단으로 다시 갈아탄다', true)
check('명단을 바꾸면 전달이 처음으로 돌아간다', (await page.locator('[data-portal-published]').count()) === 0)
await page.locator('[data-portal-publish]').click()
await page.waitForSelector('[data-portal-published]', { timeout: 20_000 })

/* 검색 — 입력 노드가 살아남고(React 제어 컴포넌트), 목록이 걸러진다 */
await page.locator('[data-portal-role="team"]').click()
await page.waitForSelector('[data-portal-table]', { timeout: 60_000 })
await page.evaluate(() => { document.querySelector('#candidate-search').dataset.alive = '1' })
await page.locator('#candidate-search').fill('컴퓨터')
await page.waitForTimeout(400)
check('검색해도 입력 노드가 안 사라진다',
  (await page.locator('#candidate-search').getAttribute('data-alive')) === '1')
check('검색어가 그대로 남는다', (await page.locator('#candidate-search').inputValue()) === '컴퓨터')
check('목록은 걸러진다',
  Number((await page.locator('[data-portal-filter-count]').innerText()).replace(/[^0-9]/g, '')) < 467,
  await page.locator('[data-portal-filter-count]').innerText())
await page.locator('[data-portal-reset-filters]').click()
await page.waitForTimeout(300)

// ---------- 7-c. 4단계 — 희망자 취합 마감 ----------
/* 마감은 **데이터를 넘기는 단추가 아니다** — ② 편성은 같은 IndexedDB 를 이미 실시간으로 읽는다
   (그 사실은 8-b 가 따로 증명한다). 여기서 보는 것은 업무 신호로서의 마감이다:
   전 팀이 한 번에 잠기고 · 팀은 스스로 못 열고 · HR 은 ② 편성으로 넘어간다. */

/* 마감하려면 신청이 한 건은 있어야 한다 — 방금 명단을 갈아타 신청이 정리된 상태다 */
await page.locator('[data-portal-open]').first().click()
await page.waitForSelector('[data-portal-detail-section]')
await page.locator('#interviewers').fill('마감면접')
await page.locator('[data-portal-save]').click()
await page.waitForSelector('[data-portal-dialog]', { state: 'detached', timeout: 10_000 })

await page.locator('[data-portal-role="hr"]').click()
await page.waitForSelector('[data-portal-close]', { timeout: 20_000 })
const closeCard = page.locator('section[aria-labelledby="close-title"]')
check('4단계도 1·2·3단계와 같은 카드다',
  (await closeCard.getAttribute('class')).includes('portal-panel')
    && (await closeCard.innerText()).includes('4단계'))
check('마감 전에는 마감 버튼이 눌린다',
  !(await page.locator('[data-portal-close]').isDisabled())
    && (await page.locator('[data-portal-closed]').count()) === 0)

/* 아직 고르는 중인 팀의 손을 멈추게 하는 일이다 — 남은 팀 수를 밝히고 한 번 되묻는다 */
let asked = ''
const acceptClose = dialog => { asked = dialog.message(); void dialog.accept() }
page.on('dialog', acceptClose)
await page.locator('[data-portal-close]').click()
await page.waitForSelector('[data-portal-closed]', { timeout: 20_000 })
page.off('dialog', acceptClose)
check('선택 중인 팀이 남아 있으면 남은 팀 수를 밝히고 되묻는다',
  /「선택 중」인 팀이 \d+팀/.test(asked), asked.replace(/\s+/g, ' ').slice(0, 60))
const closedBadge = await page.locator('[data-portal-closed]').innerText()
check('마감하면 마감 시각이 남는다',
  /마감됨 · \d+월 \d+일 \d{2}:\d{2}/.test(closedBadge), closedBadge)

const statuses = await page.$$eval('[data-portal-team-status]', els => els.map(el => el.textContent))
check('마감하면 모든 팀이 「선택 완료」로 바뀐다',
  statuses.length > 0 && statuses.every(t => t.includes('선택 완료')),
  `${statuses.filter(t => t.includes('선택 완료')).length}/${statuses.length}팀`)
check('「선택 완료 팀」 지표가 전체 팀 수와 같아진다',
  Number(await page.locator('[data-portal-metric="done"] [data-portal-metric-value]').innerText()) === statuses.length,
  await page.locator('[data-portal-metric="done"] [data-portal-metric-value]').innerText())

/* 팀 화면 — 잠긴 이유를 모른 채 버튼만 죽어 있으면 고장으로 읽힌다 */
await page.locator('[data-portal-role="team"]').click()
await page.waitForSelector('[data-portal-locked]', { timeout: 20_000 })
const unlockBtn = page.locator('[data-portal-unlock]')
check('마감되면 팀은 스스로 다시 열 수 없다',
  (await unlockBtn.count()) === 0 || (await unlockBtn.isDisabled()))
check('왜 못 여는지 팀 화면이 알려준다',
  (await page.locator('[data-portal-team-note]').innerText()).includes('HR 이 희망자 취합을 마감했습니다'),
  (await page.locator('[data-portal-team-note]').innerText()).slice(0, 40))

/* 마감 뒤 주 버튼은 다음 단계로 가는 문이다 — 문서 재로드 없는 SPA 라우트 이동이어야 한다 */
await page.locator('[data-portal-role="hr"]').click()
await page.waitForSelector('[data-portal-goto-admin]', { timeout: 20_000 })
await page.evaluate(() => { window.__closeAlive = '1' })
await page.locator('[data-portal-goto-admin]').click()
await page.waitForFunction(() => location.hash === '#/admin', null, { timeout: 20_000 })
check('「② 일정 편성으로 이동」이 문서 재로드 없이 ② 로 넘어간다',
  await page.evaluate(() => location.hash === '#/admin' && window.__closeAlive === '1'))

/* 「마감 해제」 — 되돌리면 팀이 다시 스스로 열 수 있다 (검사는 여기서 이어진다) */
await page.locator('[data-nav-step="1"]').click()
await page.waitForSelector('[data-portal-unclose]', { timeout: 60_000 })
await page.locator('[data-portal-unclose]').click()
await page.waitForSelector('[data-portal-close]', { timeout: 20_000 })
check('마감을 해제하면 다시 마감 전 상태다', (await page.locator('[data-portal-closed]').count()) === 0)
await page.locator('[data-portal-role="team"]').click()
await page.waitForSelector('[data-portal-table]', { timeout: 60_000 })
check('마감이 풀리면 팀별 잠금은 남되 팀이 스스로 열 수 있다',
  (await page.locator('[data-portal-locked]').count()) === 1
    && !(await page.locator('[data-portal-unlock]').isDisabled()))
await page.locator('[data-portal-unlock]').click()
await page.waitForSelector('[data-portal-lock]', { timeout: 20_000 })

// ---------- 7-b. 상단 이동줄 — 업무 순서대로인가 ----------
await page.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
await page.waitForSelector('nav[aria-label="업무 순서"]')
const navText = (await page.locator('nav[aria-label="업무 순서"]').innerText()).replace(/\s+/g, ' ').trim()
check('상단 이동줄이 업무 순서다', navText === '홈 1 희망자 취합 2 일정 편성 3 지원자 안내 4 면접팀 안내 5 면접 진행', navText)
/* 구간 경계(점선)는 걷어냈다 — 칸이 고르게 늘어서야 순서로 읽힌다. 홈만 반 폭이다 */
check('이동줄에 구간 점선이 없다', (await page.locator('[data-nav-phase-break]').count()) === 0)
check('홈은 반 폭, 단계 칸은 고르다', await page.evaluate(() => {
  const w = el => Math.round(el.getBoundingClientRect().width)
  const home = w(document.querySelector('[data-nav-home]'))
  const steps = [...document.querySelectorAll('[data-nav-step]')].map(w)
  return home <= 60 && steps.every(x => x === steps[0])
}))
check('① 이 같은 SPA 의 라우트 칩이다', (await page.locator('[data-nav-step="1"]').getAttribute('href')) === '#/portal')
/* 로고는 공개 저장소에 없다(gitignore). 배포 폴더에 있으면 CI 시그니처가 뜨고,
   없으면 자리를 접는다 — visibility 로 숨기면 86px 짜리 구멍이 남는다 */
const hasLogo = fs.existsSync(path.join(import.meta.dirname, '../dist/brand/lg-ci-lockup.jpg'))
check(hasLogo ? '로고가 있으면 CI 시그니처가 뜬다' : '로고가 없으면 마크 자리를 접는다',
  (await page.locator('[data-brand-lockup]').getAttribute('data-brand-lockup')) === (hasLogo ? 'logo' : 'text'))
check('제품명이 「면접 AX」다',
  (await page.locator('[data-brand-lockup]').innerText()).includes('면접 AX'))
/* 페이지를 오가도 이동줄이 같은 자리 — 헤더가 상단에 고정된다 */
check('헤더가 상단에 고정된다 (sticky)',
  await page.$eval('header', el => getComputedStyle(el).position) === 'sticky')

/* 도움말 챗봇 — 우측 하단 플로팅. 열면 대화 패널과 입력창이 나온다.
   배포본 config.js 에 실제 키가 있을 수 있다 — 검사가 배포 설정에 좌우되면 안 되므로
   키를 지웠다 넣었다 하며 두 경로를 모두 강제로 지나간다. 밖으로는 한 번도 안 나간다. */
check('도움말 챗봇 버튼이 있다', await page.locator('[data-helpdesk-fab]').isVisible())
await page.locator('[data-helpdesk-fab]').click()
await page.waitForSelector('[data-helpdesk-panel]')
check('챗봇 패널이 열리고 입력창이 있다', await page.locator('[data-helpdesk-input]').isVisible())
check('첫 인사가 현재 화면을 알고 있다',
  (await page.locator('[data-helpdesk-panel]').innerText()).includes('② 일정 편성'))

/* ① 키 없음 — 연결 안내만 하고 fetch 를 부르지 않는다 */
await page.evaluate(() => { window.APP_CONFIG = { ...window.APP_CONFIG, LLM_API_KEY: '' } })
await page.locator('[data-helpdesk-input]').fill('테스트 질문')
await page.locator('[data-helpdesk-send]').click()
await page.waitForTimeout(400)
check('키가 없으면 연결 안내를 답한다 (외부 호출 없음)',
  (await page.locator('[data-helpdesk-panel]').innerText()).includes('연결되지 않았습니다'))

/* ② 키 있음 — 응답이 올 때까지 원형 스피너가 돌고, 오면 답으로 바뀐다.
   진짜 API 대신 가짜 응답을 물려 밖으로 나가지 않게 한다 */
await page.route('**/fake-llm', async route => {
  await new Promise(r => setTimeout(r, 700))
  await route.fulfill({ json: { choices: [{ message: { content: '가짜 응답입니다.' } }] } })
})
await page.evaluate(() => {
  window.APP_CONFIG = { ...window.APP_CONFIG, LLM_API_URL: '/fake-llm', LLM_API_KEY: 'test-key' }
})
await page.locator('[data-helpdesk-input]').fill('스피너 검사')
await page.locator('[data-helpdesk-send]').click()
await page.waitForTimeout(250)
check('답을 기다리는 동안 스피너가 돈다', await page.locator('.hd-msg.wait .hd-spin').isVisible())
await page.waitForTimeout(900)
check('답이 오면 스피너 자리가 답으로 바뀐다',
  (await page.locator('[data-helpdesk-panel]').innerText()).includes('가짜 응답입니다')
    && (await page.locator('.hd-spin').count()) === 0)
await page.unroute('**/fake-llm')
await page.locator('.hd-close').click()

/* ① 칩을 누르면 **문서 재로드 없이** 포털로 간다 — 별도 페이지 시절의 전체 네비게이션
   (화면 깜빡임)이 사라졌다는 것을 창 변수의 생존으로 증명한다. */
await page.evaluate(() => { window.__spaAlive = '1' })
await page.locator('[data-nav-step="1"]').click()
await page.waitForSelector('[data-portal-table]', { timeout: 60_000 })
check('① 을 누르면 문서 재로드 없이 포털이 열린다',
  await page.evaluate(() => window.__spaAlive === '1' && location.hash.startsWith('#/portal')))
check('포털에서는 ① 이 현재 단계다',
  (await page.locator('[data-nav-step="1"]').getAttribute('aria-current')) === 'page')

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
  /* 새 흐름 — 1단계에서 엑셀 경로를 고르면 업로더가 열린다 */
  await p2.locator('[data-admin-source="excel"]').click()
  await p2.waitForSelector('[data-tour="upload"]', { timeout: 20_000 })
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
  // (편성 뒤 레일은 운영 모드라 1단계 업로더를 다시 펴야 파일 목록이 보인다)
  await p2.locator('[data-admin-settings-toggle]').click()
  await p2.waitForSelector('[data-admin-step="1"]')
  await p2.locator(`[aria-label="${master[0]} 삭제"]`).click()
  await p2.waitForSelector('[data-admin-ready]', { timeout: 60_000 })
  await p2.locator('aside [data-run-schedule]').click()
  await p2.waitForSelector('[data-admin-slot-card]', { timeout: 60_000 })
  check('취합파일이 없어도 회신 파일만으로 편성된다',
    (await p2.locator('[data-admin-slot-card]').count()) === 60,
    `${await p2.locator('[data-admin-slot-card]').count()}명`)
  // 편성하면 레일이 다시 운영 모드로 접힌다 — 업로더의 안내를 보려면 1단계를 편다
  await p2.locator('[data-admin-settings-toggle]').click()
  await p2.waitForSelector('[data-admin-step="1"]')
  check('취합파일 없이 읽고 있다는 것을 알려준다',
    (await p2.locator('[data-uploader-hint="info"]').innerText()).includes('취합파일 없이'))
  await ctx.close()
}

// ---------- 8-a. 「샘플 데이터 업로드」 — 엑셀이 손에 없어도 편성까지 간다 ----------
/* 함께 배포하는 팀 회신 8개(public/sample/)를 담당자가 끌어다 놓은 것과 **같은 길**로 넣는다.
   디스크 이름은 ASCII 인데 올릴 때 한글 이름을 붙이는 것이 핵심이다 —
   팀 이름을 파일명에서 뽑으므로(core/resolve) 이름이 안 살아나면 팀이 통째로 사라진다. */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  await seenTours(ctx)
  const p3 = await ctx.newPage()
  await p3.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
  await p3.locator('[data-admin-source="excel"]').click()
  await p3.waitForSelector('[data-uploader-sample]', { timeout: 20_000 })
  check('엑셀이 없으면 「샘플 데이터 업로드」를 권한다',
    (await p3.locator('[data-uploader-sample]').count()) === 1)

  await p3.locator('[data-uploader-sample]').click()
  await p3.waitForSelector('text=대상 60명', { timeout: 60_000 })
  check('샘플만으로 실제 자료와 같은 대상 60명이 잡힌다',
    (await p3.locator('header').first().innerText()).includes('대상 60명'))
  check('샘플이 한글 파일명으로 복원된다 (팀 이름을 파일명에서 뽑는다)',
    (await p3.locator('[data-tour="upload"] [title]').first().innerText()).startsWith('희망지원자_'))
  check('파일이 올라오면 샘플 버튼은 물러난다',
    (await p3.locator('[data-uploader-sample]').count()) === 0)

  await p3.locator('aside [data-run-schedule]').click()
  await p3.waitForSelector('[data-admin-slot-card]', { timeout: 60_000 })
  check('샘플로도 60명이 편성된다',
    (await p3.locator('[data-admin-slot-card]').count()) === 60,
    `${await p3.locator('[data-admin-slot-card]').count()}명`)
  await ctx.close()
}

// ---------- 8-b. ① 포털 → ② 편성 — 파일 없이 이어진다 ----------
/* 같은 브라우저에서 포털이 명부·신청을 IndexedDB 에 두므로, 편성 화면은 엑셀 없이 그것을 읽는다.
   (전에는 파일 0개면 신청 경로를 시도조차 안 해서 이 흐름이 끊겨 있었다)
   덧붙여, **잠금은 협업 신호일 뿐 파이프라인 게이트가 아니라는 것**도 여기서 확인한다 —
   「희망자 선택 완료」를 누른 뒤에도 그 신청이 그대로 편성 대상이어야 한다. */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  await seenTours(ctx)
  const p4 = await ctx.newPage()
  await p4.goto(`${BASE}/#/portal`, { waitUntil: 'networkidle' })
  await p4.waitForSelector('[data-portal-publish]', { timeout: 60_000 })
  await p4.setInputFiles('input[type=file][accept=".xlsx"]', path.join(DATA, '취합파일.xlsx'))
  await p4.waitForFunction(
    () => document.querySelector('[data-portal-roster-badge]')?.textContent.includes('467'),
    null, { timeout: 60_000 })
  await p4.locator('[data-portal-publish]').click()
  await p4.waitForSelector('[data-portal-published]', { timeout: 20_000 })
  await p4.locator('[data-portal-role="team"]').click()
  await p4.waitForSelector('[data-portal-table]', { timeout: 60_000 })
  await p4.locator('[data-portal-open]').first().click()
  await p4.waitForSelector('[data-portal-detail-section]')
  await p4.locator('#interviewers').fill('정면접, 오면접')
  await p4.locator('[data-portal-save]').click()
  await p4.waitForSelector('[data-portal-dialog]', { state: 'detached', timeout: 10_000 })
  await p4.locator('[data-portal-lock]').click()
  await p4.waitForSelector('[data-portal-locked]', { timeout: 20_000 })

  await p4.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
  await p4.waitForSelector('[data-admin-ready], [data-admin-slot-card]', { timeout: 60_000 })
  check('포털 신청이 엑셀 없이 편성 대상으로 잡힌다',
    /대상 \d+명/.test(await p4.locator('header').first().innerText()))
  if (await p4.locator('[data-admin-ready]').count()) await p4.locator('aside [data-run-schedule]').click()
  await p4.waitForSelector('[data-admin-slot-card]', { timeout: 60_000 })
  check('포털 신청만으로 표가 만들어진다 (선택 완료로 잠겨 있어도)',
    (await p4.locator('[data-admin-slot-card]').count()) >= 1)
  await ctx.close()
}

// ---------- 8-c. 다른 탭까지 실시간 ----------
/* HR 이 현황을 열어 둔 채 팀이 다른 창에서 신청한다 — 그 사이를 새로고침으로 메우게 하면
   "실시간 현황" 이라는 말이 무색해진다. 탭 둘(A=팀 · B=HR)을 같은 컨텍스트에 띄우고,
   **B 를 새로고침하지 않은 채** A 의 신청과 「선택 완료」가 B 에 나타나는지 본다. */
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  await seenTours(ctx)
  const doneMetric = p => p.locator('[data-portal-metric="done"] [data-portal-metric-value]')

  /* B(HR)를 먼저 연다 — 화면 선택은 localStorage 에 남으므로, A 가 팀 화면으로 바꾼 뒤에
     B 를 열면 B 까지 팀 화면으로 열린다.
     포털은 빈 상태로 시작하므로 명단 준비도 B(HR)가 한다 — 원래 HR 의 일이다.
     이 준비까지 끝낸 뒤에 기준값을 재고, 그 다음부터 B 는 손대지 않는다. */
  const b = await ctx.newPage()          // HR 현황
  await b.goto(`${BASE}/#/portal`, { waitUntil: 'networkidle' })
  await b.waitForSelector('[data-portal-publish]', { timeout: 60_000 })
  await b.locator('[data-roster-sample]').click()
  await b.waitForFunction(
    () => document.querySelector('[data-portal-roster-badge]')?.textContent.includes('467'),
    null, { timeout: 60_000 })
  await b.locator('[data-portal-publish]').click()
  await b.waitForSelector('[data-portal-published]', { timeout: 20_000 })
  await b.waitForSelector('[data-portal-team-status="ai"]', { timeout: 60_000 })
  const doneBefore = Number(await doneMetric(b).innerText())
  const aiBefore = Number((await b.locator('[data-portal-team-count="ai"]').innerText()).replace(/\D/g, ''))
  const rowBefore = await b.locator('[data-portal-team-status="ai"]').innerText()
  check('B 탭은 처음에 그 팀을 「선택 중」으로 본다', rowBefore.includes('선택 중'), rowBefore)
  /* 창 변수의 생존이 곧 "새로고침하지 않았다" 는 증거다 — 문서가 다시 로드되면 사라진다 */
  await b.evaluate(() => { window.__bAlive = '1' })

  const a = await ctx.newPage()          // 팀 화면
  await a.goto(`${BASE}/#/portal`, { waitUntil: 'networkidle' })
  await a.waitForSelector('[data-portal-publish]', { timeout: 60_000 })
  await a.locator('[data-portal-role="team"]').click()
  await a.waitForSelector('[data-portal-table]', { timeout: 60_000 })

  // A 에서 신청 한 건 — B 의 팀별 건수가 새로고침 없이 늘어나야 한다
  await a.locator('#status-filter').selectOption('unrequested')
  await a.waitForTimeout(300)
  await a.locator('[data-portal-open]').first().click()
  await a.waitForSelector('[data-portal-detail]')
  await a.locator('#interviewers').fill('실시간, 확인')
  await a.locator('[data-portal-save]').click()
  await a.waitForSelector('[data-portal-dialog]', { state: 'detached', timeout: 10_000 })

  const grew = await b.waitForFunction(
    n => Number(document.querySelector('[data-portal-team-count="ai"]')?.textContent.replace(/\D/g, '')) === n + 1,
    aiBefore, { timeout: 15_000 }).then(() => true).catch(() => false)
  check('A 의 신청이 B 에 새로고침 없이 반영된다', grew,
    `${aiBefore}건 → ${await b.locator('[data-portal-team-count="ai"]').innerText()}`)

  // A 에서 선택 완료 — B 의 상태 열과 완료 팀 지표가 따라와야 한다
  await a.locator('[data-portal-lock]').click()
  await a.waitForSelector('[data-portal-locked]', { timeout: 20_000 })
  const flipped = await b.waitForFunction(
    () => document.querySelector('[data-portal-team-status="ai"]')?.textContent.includes('선택 완료'),
    null, { timeout: 15_000 }).then(() => true).catch(() => false)
  check('A 의 「선택 완료」가 B 에 새로고침 없이 반영된다', flipped,
    await b.locator('[data-portal-team-status="ai"]').innerText())
  check('완료 팀 지표도 함께 오른다',
    Number(await doneMetric(b).innerText()) === doneBefore + 1,
    `${doneBefore} → ${await doneMetric(b).innerText()}`)
  check('B 는 그동안 한 번도 새로고침되지 않았다',
    await b.evaluate(() => window.__bAlive === '1'))
  await b.screenshot({ path: path.join(SHOTS, '9-portal-live.png'), fullPage: false })
  await ctx.close()
}

// ---------- 9. 화면 안내 — 진입 팝업과 순서 안내 ----------
/* 처음 들어온 사람이 "여기가 어디고 무엇부터 보면 되는지" 를 아는가.
   안내는 화면당 한 번만 뜨므로 기록이 없는 새 컨텍스트에서 본다. */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const p3 = await ctx.newPage()
  await p3.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })

  await p3.waitForSelector('[data-tour-intro]', { timeout: 10_000 })
  const intro = await p3.locator('[data-tour-intro]').innerText()
  check('화면에 들어오면 무슨 화면인지 알려준다', intro.includes('HR 간사 운영'),
    intro.replace(/\s+/g, ' ').slice(0, 60))
  check('이 화면에서 볼 것을 짚어 준다', intro.includes('격자'))

  /* 진입 안내를 닫고 1단계부터 실제로 밟는다 — 안내가 떠 있으면 카드를 누를 수 없다.
     둘러보기는 아래에서 「안내」 버튼으로 다시 연다. */
  await p3.locator('[data-tour-skip]').click()
  await p3.waitForSelector('[data-tour-intro]', { state: 'detached', timeout: 10_000 })
  await p3.locator('[data-admin-source="excel"]').click()
  await p3.waitForSelector('[data-tour="upload"]', { timeout: 20_000 })
  await p3.locator('input[type=file][accept=".xlsx,.json"]').setInputFiles(xlsx.map(n => path.join(DATA, n)))

  /* 엑셀 파싱이 끝나 레일(1단계·표 크기·편성하기)이 그려진 뒤에 둘러보기를 시작한다 —
     파싱 중에는 그 대상들이 없어 안내가 뒷 단계로 건너뛴다 */
  await p3.waitForSelector('[data-admin-ready]', { timeout: 120_000 })
  await p3.locator('[data-tour-open]').click()
  await p3.waitForSelector('[data-tour-intro]')
  await p3.locator('[data-tour-start]').click()
  await p3.waitForSelector('[data-tour-bubble]')
  check('둘러보기가 UI 를 가리킨다', (await p3.locator('[data-tour-ring]').count()) === 1)
  const first = await p3.locator('[data-tour-bubble]').innerText()
  check('첫 단계는 1단계 자료(엑셀·신청) 고르기다', first.includes('엑셀'),
    first.replace(/\s+/g, ' ').slice(0, 40))

  await p3.locator('[data-tour-next]').click()
  await p3.waitForTimeout(700)
  check('다음 단계로 넘어간다', (await p3.locator('[data-tour-bubble]').innerText()).includes('2 /'))

  await p3.keyboard.press('Escape')
  await p3.waitForTimeout(300)
  check('Esc 로 닫힌다', (await p3.locator('[data-tour-bubble]').count()) === 0)

  /* 안내를 닫았으니 이제 편성한다 — 새로고침해도 마지막 설정으로 표가 살아나는 것을 함께 본다 */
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

  // 신청 포털도 같은 안내 체계다 — 라우트로 들어오면 진입 안내가 뜨고 둘러보기가 UI 를 가리킨다
  await p3.goto(`${BASE}/#/portal`, { waitUntil: 'networkidle' })
  await p3.waitForSelector('[data-tour-intro]', { timeout: 20_000 })
  check('신청 포털에도 진입 안내가 뜬다',
    (await p3.locator('[data-tour-intro]').innerText()).includes('여기서 시작합니다'))
  await p3.locator('[data-tour-start]').click()
  await p3.waitForSelector('[data-tour-bubble]')
  check('포털 안내도 UI 를 가리킨다', (await p3.locator('[data-tour-ring]').count()) === 1)
  await p3.screenshot({ path: path.join(SHOTS, '7-portal-tour.png'), fullPage: false })
  await ctx.close()
}

// ---------- 결과 ----------
check('자바스크립트 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '))
check('못 받은 리소스가 없다', missing.length === 0, [...new Set(missing)].slice(0, 3).join(' | '))

await browser.close()
console.log(`\n${failed ? `${failed} FAILED` : '전부 통과'}\n`)
process.exit(failed ? 1 : 0)
