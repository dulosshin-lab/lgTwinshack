/* 규모 측정 (체크리스트 D절).

   요구서는 500명+ / 회, 면접 조 수십 개를 말한다. 우리가 검증한 것은 60명이었다.
   여기서 재는 것은 셋이다 — **엑셀 파싱 · 편성 · 검증**. 화면 렌더는 e2e 가 따로 본다.

   실행:  node scripts/make-large.mjs 500 20     # 먼저 데이터를 만들고
          npx vite-node scripts/bench.mjs        # 잰다 (TS 를 그대로 import 하므로 vite-node)

   기본은 60(실 데이터) · 200 · 500 · 1000 을 차례로 잰다. */
import fs from 'node:fs'
import path from 'node:path'
import { performance } from 'node:perf_hooks'
import { readSheet } from '../src/io/xlsx.ts'
import { mergeAsMaster, parseMaster, parseTeam } from '../src/core/ingest/index.ts'
import { resolve, MASTER_FILE } from '../src/core/resolve/index.ts'
import { Sched } from '../src/core/schedule/index.ts'
import { snapshotAll, snapshotDay, activePins, diffOf, snapshotOf } from '../src/core/change/index.ts'

const ROOT = path.resolve(import.meta.dirname, '../..')
const CFG = { rooms: 4, sessions: 8, amSessions: 4, days: 0, startDate: '2026-08-17', skipWeekend: true }

const ms = v => `${v.toFixed(0)}ms`.padStart(7)
const num = (v, w = 5) => String(v).padStart(w)

/** 한 폴더(엑셀 묶음)를 파이프라인에 태우고 구간별 시간을 잰다 */
async function run(dir, label) {
  const names = fs.readdirSync(dir).map(n => n.normalize('NFC')).filter(n => n.endsWith('.xlsx') && !n.startsWith('~$'))
  const teamFiles = names.filter(n => /^희망지원자_.+\.xlsx$/.test(n)).sort()
  const hasMaster = names.includes(MASTER_FILE)
  const bytes = names.reduce((a, n) => a + fs.statSync(path.join(dir, n)).size, 0)

  // ① 파싱 — 바이트를 Sheet 로. 실제로 브라우저가 하는 일과 같은 순서다
  let t = performance.now()
  const sheets = []
  for (const f of teamFiles) sheets.push(await readSheet(fs.readFileSync(path.join(dir, f)).buffer, f))
  const masterSheet = hasMaster ? await readSheet(fs.readFileSync(path.join(dir, MASTER_FILE)).buffer, MASTER_FILE) : null
  const tRead = performance.now() - t

  // ② ingest — Sheet 를 행 목록으로
  t = performance.now()
  const master = masterSheet ? parseMaster(masterSheet) : mergeAsMaster(sheets)
  const teams = []
  sheets.forEach((sh, i) => {
    const { parsed, warnings } = parseTeam(sh, master.columns)
    if (parsed) teams.push({ file: teamFiles[i], parsed, warnings })
  })
  const tIngest = performance.now() - t

  // ③ resolve — 조인과 대상 선별
  t = performance.now()
  const payload = resolve({ master, teams })
  const tResolve = performance.now() - t

  // ④ 편성
  t = performance.now()
  const result = Sched.schedule(payload.apps, CFG)
  const tSched = performance.now() - t

  // ⑤ 검증
  t = performance.now()
  const V = Sched.validate(result)
  const tValidate = performance.now() - t

  // ⑥ 변경 대응 — 1일차 확정 후 한 명 취소하고 다시 편성 (A절이 규모에서도 도는가)
  const confirmed = [{ day: 0, at: '', pins: snapshotDay(result, 0) }]
  const pins = activePins(confirmed, new Set())
  const gone = result.placed.find(p => p.day > 0)?.app.id
  t = performance.now()
  const after = Sched.schedule(payload.apps.filter(a => a.id !== gone), { ...CFG, pinned: pins })
  const d = diffOf(snapshotOf(result, ''), after)
  const tChange = performance.now() - t

  const hard = V.r1.length + V.r2.length
  const held = snapshotDay(result, 0).every(p => {
    const q = after.placed.find(x => x.app.id === p.id)
    return !q || (q.day === p.day && q.slot === p.slot && q.room === p.room)
  })

  return {
    label,
    files: names.length,
    kb: Math.round(bytes / 1024),
    apps: payload.apps.length,
    excluded: payload.excluded.length,
    days: result.totalDays,
    peak: result.placed.length ? Math.max(...result.placed.map(p => p.room + 1)) : 0,
    unplaced: result.unplaced.length,
    hard,
    soft: V.r3.length + V.r4.length,
    tRead, tIngest, tResolve, tSched, tValidate, tChange,
    total: tRead + tIngest + tResolve + tSched + tValidate,
    renotify: d.applicants.length,
    held,
    snapshotN: snapshotAll(result).length,
  }
}

/* exceljs 는 첫 호출에서 통째로 로드된다 — 그 시간이 첫 줄에만 얹히면 비교가 안 된다.
   재기 전에 한 번 예열한다. */
{
  const warm = path.join(ROOT, 'data', MASTER_FILE)
  if (fs.existsSync(warm)) await readSheet(fs.readFileSync(warm).buffer, MASTER_FILE)
}

const targets = [
  { dir: path.join(ROOT, 'data'), label: '실 데이터 60' },
  ...[200, 500, 1000].map(n => ({ dir: path.join(ROOT, `tests/large/${n}`), label: `합성 ${n}` })),
].filter(t => fs.existsSync(t.dir))

console.log('\n  규모 측정 — 하루 8세션 · 4조 고정 · Node ' + process.version + '\n')
console.log('  ' + [
  '데이터'.padEnd(12), '파일'.padStart(4), '용량'.padStart(7), '대상'.padStart(6), '제외'.padStart(5),
  '읽기'.padStart(8), 'ingest'.padStart(8), 'resolve'.padStart(8), '편성'.padStart(8), '검증'.padStart(8), '합계'.padStart(8),
].join(' '))
console.log('  ' + '─'.repeat(104))

const rows = []
for (const t of targets) {
  const r = await run(t.dir, t.label)
  rows.push(r)
  console.log('  ' + [
    r.label.padEnd(12), num(r.files, 4), `${num(r.kb, 5)}KB`, `${num(r.apps, 4)}명`, `${num(r.excluded, 3)}명`,
    ms(r.tRead), ms(r.tIngest), ms(r.tResolve), ms(r.tSched), ms(r.tValidate), ms(r.total),
  ].join(' '))
}

console.log('\n  편성 결과')
console.log('  ' + [
  '데이터'.padEnd(12), '소요일'.padStart(6), '피크조'.padStart(6), '미배정'.padStart(6),
  '하드①②'.padStart(7), '소프트③④'.padStart(8), 'A절 재편성'.padStart(10), '재통보'.padStart(6), '확정분 불변'.padStart(10),
].join(' '))
console.log('  ' + '─'.repeat(96))
for (const r of rows) {
  console.log('  ' + [
    r.label.padEnd(12), `${num(r.days, 4)}일`, `${num(r.peak, 4)}조`, `${num(r.unplaced, 4)}명`,
    `${num(r.hard, 5)}건`, `${num(r.soft, 6)}건`, ms(r.tChange), `${num(r.renotify, 4)}명`,
    (r.held ? 'OK' : '깨짐').padStart(10),
  ].join(' '))
}

/* 소프트 위반이 규모에 따라 어떻게 느는가 — 1인당으로 보면 늘어나는지 그대로인지 보인다 */
console.log('\n  소프트 위반 ③④ 는 인원에 비례하는가')
for (const r of rows) {
  console.log(`    ${r.label.padEnd(12)} ${num(r.soft, 4)}건 ÷ ${num(r.apps, 4)}명 = ${(r.soft / r.apps).toFixed(2)}건/명`)
}

/* 조 수를 늘리면 소요일이 어디까지 내려가는가 — 요구서의 "면접 조 수십 개" 가 이 이야기다.
   조를 늘려도 제약 ②(한 팀이 하루에 볼 수 있는 면접 = 1일 세션 수) 밑으로는 안 내려간다. */
const big = targets[targets.length - 1]
if (big && rows.length > 1) {
  const names = fs.readdirSync(big.dir).map(n => n.normalize('NFC')).filter(n => n.endsWith('.xlsx'))
  const teamFiles = names.filter(n => /^희망지원자_.+\.xlsx$/.test(n)).sort()
  const sheets = []
  for (const f of teamFiles) sheets.push(await readSheet(fs.readFileSync(path.join(big.dir, f)).buffer, f))
  const master = names.includes(MASTER_FILE)
    ? parseMaster(await readSheet(fs.readFileSync(path.join(big.dir, MASTER_FILE)).buffer, MASTER_FILE))
    : mergeAsMaster(sheets)
  const teams = []
  sheets.forEach((sh, i) => {
    const { parsed, warnings } = parseTeam(sh, master.columns)
    if (parsed) teams.push({ file: teamFiles[i], parsed, warnings })
  })
  const apps = resolve({ master, teams }).apps
  const min = Sched.minDays(apps, CFG)

  console.log(
    `\n  ${big.label} — 조 수를 늘리면 (하한 ${min.days}일: ${min.team} ${min.requests}건 ÷ ${min.sessions}세션)`,
  )
  console.log('    ' + ['조 수'.padStart(5), '소요일'.padStart(6), '미배정'.padStart(6), '하드'.padStart(5), '소프트'.padStart(6), '편성'.padStart(8)].join(' '))
  for (const rooms of [4, 8, 12, 16, 20, 24]) {
    const t0 = performance.now()
    let r
    try { r = Sched.schedule(apps, { ...CFG, rooms }) } catch { continue }
    const dt = performance.now() - t0
    const V = Sched.validate(r)
    console.log('    ' + [
      `${num(rooms, 3)}조`, `${num(r.totalDays, 4)}일`, `${num(r.unplaced.length, 4)}명`,
      `${num(V.r1.length + V.r2.length, 3)}건`, `${num(V.r3.length + V.r4.length, 4)}건`, ms(dt),
    ].join(' '))
  }
}

const bad = rows.filter(r => r.hard > 0 || r.unplaced > 0 || !r.held)
console.log(
  bad.length
    ? `\n  ⚠ 규모에서 깨진 것: ${bad.map(r => r.label).join(', ')}\n`
    : '\n  하드 제약 0건 · 미배정 0명 · 확정분 불변 — 모든 규모에서 유지\n',
)
