import type { Block, Result } from '@/engine'
import { nameOf } from './mask'
import { linkOf, type WebexLinks } from './webex'

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function download(name: string, rows: unknown[][]) {
  const body = rows.map(r => r.map(cell).join(',')).join('\r\n')
  // BOM — 엑셀이 UTF-8 CSV 를 한글로 열게 하려면 필요하다
  const blob = new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/** 배정 결과 — 지원자 1명 1행. Webex 링크는 블록 단위로 붙는다. */
export function exportSchedule(res: Result, blocks: Block[], links: WebexLinks, masked: boolean) {
  const blockOf = new Map<number, Block>()
  blocks.forEach(b => b.apps.forEach(p => blockOf.set(p.app.id, b)))

  const rows: unknown[][] = [[
    '일자', '요일', '세션', '시간', '조', '학력', '주관팀', '참여팀', '합동',
    '지원자번호', '성명', '면접관', '블록', 'Webex',
  ]]
  const sorted = [...res.placed].sort((a, b) => a.day - b.day || a.slot - b.slot || a.room - b.room)
  sorted.forEach(p => {
    const d = res.dates[p.day]
    const b = blockOf.get(p.app.id)
    rows.push([
      d?.iso ?? '', d?.wd ?? '', p.slot + 1, res.times[p.slot]?.label ?? '', p.room + 1,
      p.edu, p.team, p.teams.join(' · '), p.teams.length > 1 ? 'Y' : '',
      masked ? '****' : p.app.id, nameOf(p.app.name, masked),
      p.interviewers.map(i => nameOf(i, masked)).join(' · '),
      b ? `${b.slotFrom + 1}–${b.slotTo + 1}세션(${b.apps.length}명)` : '',
      linkOf(links, p.room),
    ])
  })
  if (res.unplaced.length) {
    rows.push([])
    rows.push(['미배정'])
    res.unplaced.forEach(a =>
      rows.push(['', '', '', '', '', a.edu, a.teams.join(' · '), '', '', masked ? '****' : a.id, nameOf(a.name, masked)])
    )
  }
  download(`면접일정_${res.dates[0]?.iso ?? 'schedule'}.csv`, rows)
}

/** 블록 단위 — 면접위원에게 나가는 형태. 한 블록 = Webex 한 번 입장 */
export function exportBlocks(res: Result, blocks: Block[], links: WebexLinks, masked: boolean) {
  const rows: unknown[][] = [['일자', '요일', '조', '팀', '시작', '종료', '인원', '면접관', 'Webex', '지원자']]
  blocks.forEach(b => {
    const d = res.dates[b.day]
    const ivs = [...new Set(b.apps.flatMap(p => p.interviewers))]
    rows.push([
      d?.iso ?? '', d?.wd ?? '', b.room + 1, b.team,
      res.times[b.slotFrom]?.label.split('–')[0] ?? '',
      res.times[b.slotTo]?.label.split('–')[1] ?? '',
      b.apps.length,
      ivs.map(i => nameOf(i, masked)).join(' · '),
      linkOf(links, b.room),
      b.apps.map(p => nameOf(p.app.name, masked)).join(' · '),
    ])
  })
  download(`면접블록_${res.dates[0]?.iso ?? 'blocks'}.csv`, rows)
}
