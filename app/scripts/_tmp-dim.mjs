import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const DATA = path.resolve(import.meta.dirname, '../../data')
const xlsx = fs.readdirSync(DATA).filter(n => n.endsWith('.xlsx') && !n.startsWith('~$'))
const b = await chromium.launch()
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
await p.goto('http://127.0.0.1:8899/#/admin', { waitUntil: 'networkidle' })
await p.locator('input[type=file][accept=".xlsx,.json"]').setInputFiles(xlsx.map(n => path.join(DATA, n)))
await p.waitForSelector('[data-admin-slot-card]', { timeout: 120000 })
await p.waitForSelector('[data-tour-intro]')

const info = await p.evaluate(() => {
  const back = document.querySelector('[data-tour-intro] > div')
  const cs = getComputedStyle(back)
  const r = back.getBoundingClientRect()
  return { bg: cs.backgroundColor, w: r.width, h: r.height, z: getComputedStyle(back.parentElement).zIndex }
})
console.log('backdrop:', JSON.stringify(info))

await p.locator('[data-tour-start]').click()
await p.waitForSelector('[data-tour-bubble]')
await p.waitForTimeout(900)
await p.screenshot({ path: path.resolve(import.meta.dirname, '../../tests/screenshots/6b-coach.png') })
const ring = await p.evaluate(() => {
  const el = document.querySelector('[data-tour-ring]')
  const r = el.getBoundingClientRect()
  return { top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) }
})
console.log('ring:', JSON.stringify(ring))
await b.close()
