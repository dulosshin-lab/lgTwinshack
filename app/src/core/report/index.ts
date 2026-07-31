/* 내보내기 — 편성 결과를 표(행 배열)로 만든다.
   **파일로 떨구는 일은 하지 않는다** — 그건 io/download.ts 가 맡는다.
   덕분에 이 폴더는 브라우저 없이 테스트된다. */
import type { Block, Result } from '@/core/schedule'

/** 이름 마스킹 — 개인정보 마스킹 토글이 켜지면 성만 남긴다 */
export type NameFn = (name: string | null | undefined) => string
/** 조 번호 → Webex 링크 */
export type LinkFn = (room: number) => string

export interface ReportOptions {
  nameOf: NameFn
  linkOf: LinkFn
  masked: boolean
}

/** 배정 결과 — 지원자 1명 1행. Webex 링크는 블록 단위로 붙는다 */
export function scheduleRows(res: Result, blocks: Block[], { nameOf, linkOf, masked }: ReportOptions): unknown[][] {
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
      masked ? '****' : p.app.id, nameOf(p.app.name),
      p.interviewers.map(i => nameOf(i)).join(' · '),
      b ? `${b.slotFrom + 1}–${b.slotTo + 1}세션(${b.apps.length}명)` : '',
      linkOf(p.room),
    ])
  })
  if (res.unplaced.length) {
    rows.push([])
    rows.push(['미배정'])
    res.unplaced.forEach(a =>
      rows.push(['', '', '', '', '', a.edu, a.teams.join(' · '), '', '', masked ? '****' : a.id, nameOf(a.name)])
    )
  }
  return rows
}

/** 블록 단위 — 면접위원에게 나가는 형태. 한 블록 = Webex 한 번 입장 */
export function blockRows(res: Result, blocks: Block[], { nameOf, linkOf }: ReportOptions): unknown[][] {
  const rows: unknown[][] = [['일자', '요일', '조', '팀', '시작', '종료', '인원', '면접관', 'Webex', '지원자']]
  blocks.forEach(b => {
    const d = res.dates[b.day]
    const ivs = [...new Set(b.apps.flatMap(p => p.interviewers))]
    rows.push([
      d?.iso ?? '', d?.wd ?? '', b.room + 1, b.team,
      res.times[b.slotFrom]?.label.split('–')[0] ?? '',
      res.times[b.slotTo]?.label.split('–')[1] ?? '',
      b.apps.length,
      ivs.map(i => nameOf(i)).join(' · '),
      linkOf(b.room),
      b.apps.map(p => nameOf(p.app.name)).join(' · '),
    ])
  })
  return rows
}

export interface MoveLike {
  created_at: string
  applicant_id: number
  name: string
  from_day: number; from_slot: number; from_room: number
  to_day: number; to_slot: number; to_room: number
  note: string
}

/** 수동 이동 로그 — 서버 시절 GET /api/moves.csv 가 내려주던 것과 같은 형식 */
export function moveRows(moves: MoveLike[]): unknown[][] {
  const rows: unknown[][] = [['시각', '지원자번호', '지원자', '이동전(일/세션/조)', '이동후(일/세션/조)', '메모']]
  moves.forEach(m =>
    rows.push([
      m.created_at, m.applicant_id, m.name,
      `${m.from_day + 1}/${m.from_slot + 1}/${m.from_room + 1}`,
      `${m.to_day + 1}/${m.to_slot + 1}/${m.to_room + 1}`,
      m.note,
    ])
  )
  return rows
}

/** 파일명 — 첫 면접일을 붙인다 */
export const scheduleFilename = (res: Result) => `면접일정_${res.dates[0]?.iso ?? 'schedule'}.csv`
export const blockFilename = (res: Result) => `면접블록_${res.dates[0]?.iso ?? 'blocks'}.csv`
