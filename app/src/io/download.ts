/* 부수효과 — 만들어진 표를 파일로 떨군다. core/report 는 행만 만들고 이 일은 모른다. */

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV 내려받기. BOM 을 붙여야 엑셀이 UTF-8 로 열어 한글이 안 깨진다 */
export function downloadCsv(name: string, rows: unknown[][]): void {
  const body = rows.map(r => r.map(cell).join(',')).join('\r\n')
  downloadBlob(name, new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' }))
}

export function downloadBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}
