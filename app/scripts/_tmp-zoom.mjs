import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const DATA = path.resolve(import.meta.dirname, '../../data')
const OUT = path.resolve(import.meta.dirname, '../../tests/screenshots')
const xlsx = fs.readdirSync(DATA).filter(n => n.endsWith('.xlsx') && !n.startsWith('~$'))
const b = await chromium.launch()
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3 })).newPage()
await p.goto('http://127.0.0.1:8899/#/admin', { waitUntil: 'networkidle' })
await p.locator('input[type=file][accept=".xlsx,.json"]').setInputFiles(xlsx.map(n => path.join(DATA, n)))
await p.waitForSelector('[data-admin-slot-card]', { timeout: 120000 })
await p.waitForSelector('[data-tour-intro]')
await p.locator('[data-tour-start]').click()
await p.waitForSelector('[data-tour-bubble]')
await p.waitForTimeout(900)
await p.screenshot({ path: path.join(OUT, 'zoom-coach.png'), clip: { x: 20, y: 200, width: 680, height: 350 } })
await b.close()
console.log('ok')
