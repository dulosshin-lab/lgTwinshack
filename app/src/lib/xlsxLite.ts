/* 엑셀(.xlsx) 초경량 리더 — ① 신청 포털의 명단 업로드 전용.
   ────────────────────────────────────────────────────────────────────────
   .xlsx 는 zip 컨테이너 + XML 이므로, 브라우저 내장 기능만으로 읽는다:

     zip 해제  → DataView 로 central directory 를 훑고 DecompressionStream 으로 inflate
     XML 해석  → DOMParser

   범위는 "첫 워크시트의 값 읽기" 로 한정한다 — 쓰기·수식 계산·서식은 다루지 않는다.
   편성 앱(io/xlsx.ts, ExcelJS)과 달리 여기서는 명부 컬럼만 필요하기 때문이다.
   ExcelJS 를 그대로 쓰지 않는 이유: 포털 화면까지 번들에 끌려 들어오면 첫 로딩이 무거워진다.
   (public/portal/xlsx-lite.js 를 그대로 옮겼다 — 알고리즘은 바꾸지 않았다.) */
import type { Grid, GridValue } from './portalCore'

const SIG_EOCD = 0x06054b50 // End of central directory
const SIG_CEN = 0x02014b50 // Central directory entry
const SIG_LOC = 0x04034b50 // Local file header

interface ZipEntry {
  name: string
  method: number
  compressedSize: number
  localOffset: number
}

/** zip 항목 목록 — {name, method, compressedSize, localOffset} */
function centralDirectory(view: DataView<ArrayBuffer>): ZipEntry[] {
  // EOCD 는 파일 끝에서 최대 64KB + 22B 안에 있다 (zip 주석이 그만큼 길 수 있다)
  const len = view.byteLength
  let eocd = -1
  for (let i = len - 22; i >= Math.max(0, len - 22 - 0xffff); i--) {
    if (view.getUint32(i, true) === SIG_EOCD) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('엑셀(.xlsx) 파일이 아닙니다. zip 구조를 찾지 못했습니다')

  const count = view.getUint16(eocd + 10, true)
  let p = view.getUint32(eocd + 16, true) // central directory 시작
  const entries: ZipEntry[] = []
  const utf8 = new TextDecoder('utf-8')
  for (let i = 0; i < count; i++) {
    if (view.getUint32(p, true) !== SIG_CEN) break
    const method = view.getUint16(p + 10, true)
    const compressedSize = view.getUint32(p + 20, true)
    const nameLen = view.getUint16(p + 28, true)
    const extraLen = view.getUint16(p + 30, true)
    const commentLen = view.getUint16(p + 32, true)
    const localOffset = view.getUint32(p + 42, true)
    const name = utf8.decode(new Uint8Array(view.buffer, view.byteOffset + p + 46, nameLen))
    entries.push({ name, method, compressedSize, localOffset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

/** zip 항목 하나 → 문자열(XML). method 0(무압축)·8(deflate)만 지원한다 */
async function extract(view: DataView<ArrayBuffer>, entry: ZipEntry): Promise<string> {
  // local header 의 name/extra 길이는 central directory 와 다를 수 있어 직접 읽는다
  const p = entry.localOffset
  if (view.getUint32(p, true) !== SIG_LOC) throw new Error(`zip 항목이 깨졌습니다: ${entry.name}`)
  const nameLen = view.getUint16(p + 26, true)
  const extraLen = view.getUint16(p + 28, true)
  const start = p + 30 + nameLen + extraLen
  const bytes = new Uint8Array(view.buffer, view.byteOffset + start, entry.compressedSize)

  if (entry.method === 0) return new TextDecoder('utf-8').decode(bytes)
  if (entry.method !== 8) throw new Error(`지원하지 않는 압축 방식(${entry.method})입니다: ${entry.name}`)

  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Response(stream).text()
}

function parseXml(text: string, what: string): Document {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error(`${what} XML 을 해석하지 못했습니다`)
  return doc
}

/** "BC7" → 열 번호(1-indexed 55) */
function colOf(ref: string): number {
  let c = 0
  for (const ch of ref) {
    const code = ch.charCodeAt(0)
    if (code < 65 || code > 90) break
    c = c * 26 + (code - 64)
  }
  return c
}

/** 첫 워크시트의 zip 내 경로 — workbook.xml 의 첫 sheet r:id 를 rels 로 푼다 */
async function firstSheetPath(view: DataView<ArrayBuffer>, entries: ZipEntry[]): Promise<string> {
  const byName = new Map(entries.map(e => [e.name, e]))
  try {
    const wb = parseXml(await extract(view, byName.get('xl/workbook.xml')!), 'workbook')
    const sheet = wb.querySelector('sheet')
    const rid =
      sheet &&
      (sheet.getAttribute('r:id') ||
        sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'))
    if (rid && byName.has('xl/_rels/workbook.xml.rels')) {
      const rels = parseXml(await extract(view, byName.get('xl/_rels/workbook.xml.rels')!), 'rels')
      for (const rel of rels.querySelectorAll('Relationship')) {
        if (rel.getAttribute('Id') === rid) {
          const target = rel.getAttribute('Target')!.replace(/^\//, '')
          return target.startsWith('xl/') ? target : 'xl/' + target
        }
      }
    }
  } catch {
    /* workbook 해석에 실패하면 아래 관례 경로로 넘어간다 */
  }
  const fallback = entries.find(e => /^xl\/worksheets\/sheet\d+\.xml$/.test(e.name))
  if (!fallback) throw new Error('워크시트를 찾지 못했습니다')
  return fallback.name
}

/**
 * ArrayBuffer → 값 격자.
 * 반환: { rows, rowCount, columnCount } — rows[r][c] 는 0-indexed, 값은 string|number|null.
 * 공유 문자열(t="s")·인라인 문자열·수식 결과 문자열(t="str")·불리언·숫자를 값으로 편다.
 */
export async function readGrid(buffer: ArrayBuffer): Promise<Grid & { rowCount: number; columnCount: number }> {
  const view = new DataView(buffer)
  const entries = centralDirectory(view)
  const byName = new Map(entries.map(e => [e.name, e]))

  let shared: string[] = []
  if (byName.has('xl/sharedStrings.xml')) {
    const doc = parseXml(await extract(view, byName.get('xl/sharedStrings.xml')!), 'sharedStrings')
    shared = [...doc.getElementsByTagName('si')].map(si =>
      // rPh(일본어 후리가나) 안의 t 는 값이 아니다 — 값 t 만 모은다
      [...si.getElementsByTagName('t')].filter(t => !t.closest('rPh')).map(t => t.textContent).join(''),
    )
  }

  const sheetDoc = parseXml(
    await extract(view, byName.get(await firstSheetPath(view, entries))!),
    'worksheet',
  )
  const rows: GridValue[][] = []
  let columnCount = 0
  for (const rowEl of sheetDoc.getElementsByTagName('row')) {
    const r = Number(rowEl.getAttribute('r')) - 1
    if (!(r >= 0)) continue
    const out = (rows[r] ??= [])
    for (const cell of rowEl.getElementsByTagName('c')) {
      const ref = cell.getAttribute('r') || ''
      const c = colOf(ref) - 1
      if (c < 0) continue
      const t = cell.getAttribute('t')
      let value: GridValue = null
      if (t === 'inlineStr') {
        value = [...cell.getElementsByTagName('t')].map(x => x.textContent).join('')
      } else {
        const v = cell.getElementsByTagName('v')[0]
        if (v === undefined) continue
        if (t === 's') value = shared[Number(v.textContent)] ?? null
        else if (t === 'str') value = v.textContent
        else if (t === 'b') value = v.textContent === '1' ? 'TRUE' : 'FALSE'
        else value = Number(v.textContent)
      }
      if (typeof value === 'string') {
        value = value.trim()
        if (value === '') value = null
      }
      if (value !== null) {
        out[c] = value
        if (c + 1 > columnCount) columnCount = c + 1
      }
    }
  }
  // 구멍(빈 행)을 배열로 메운다 — 소비 쪽이 undefined 검사를 안 해도 되게
  for (let i = 0; i < rows.length; i++) rows[i] ??= []
  return { rows, rowCount: rows.length, columnCount }
}
