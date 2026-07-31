/* 지원자 마스터(취합파일.xlsx) → 지원자번호별 전 컬럼.
   server/build_apps.py 의 _read_master 를 옮긴 것이다.

   회신 파일과 달리 **전 컬럼을 그대로 보존한다** — 화면의 상세·필터가 쓰는 attrs 의 원천이다. */
import { KEY, STD_HEADER_ROW, findHeaderRow } from './headers'
import { type Cell, type Sheet, cellOf, textOf } from './types'

export interface MasterRow {
  [column: string]: Cell
}

export interface ParsedMaster {
  /** 지원자번호 → 그 행의 전 컬럼 */
  rows: Map<Cell, MasterRow>
  /** 마스터가 가진 컬럼명 집합 — 회신 파일의 표준 컬럼 판정에 쓰인다 */
  columns: Set<string>
  header_row: number
  warnings: string[]
}

export function parseMaster(sheet: Sheet): ParsedMaster {
  const hr = findHeaderRow(sheet)
  if (hr === null) throw new Error(`${sheet.name}: 헤더 행(지원자 번호)을 찾지 못함`)

  const warnings: string[] = []
  if (hr !== STD_HEADER_ROW) warnings.push(`[마스터] 헤더 행이 표준(${STD_HEADER_ROW}행)과 다름 → ${hr}행`)

  // 컬럼명 → 컬럼번호. 같은 이름이 여러 번 나오면 첫 등장이 이긴다.
  const cols = new Map<string, number>()
  for (let c = 1; c <= sheet.columnCount; c++) {
    const v = textOf(sheet, hr, c)
    if (v !== null && !cols.has(v)) cols.set(v, c)
  }

  const keyCol = cols.get(KEY)
  if (keyCol === undefined) throw new Error(`${sheet.name}: '${KEY}' 컬럼이 없습니다`)

  const rows = new Map<Cell, MasterRow>()
  for (let r = hr + 1; r <= sheet.rowCount; r++) {
    const aid = cellOf(sheet, r, keyCol)
    if (aid === null) continue
    const row: MasterRow = {}
    for (const [name, c] of cols) row[name] = cellOf(sheet, r, c)
    rows.set(aid, row)
  }

  return { rows, columns: new Set(cols.keys()), header_row: hr, warnings }
}
