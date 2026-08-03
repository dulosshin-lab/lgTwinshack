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

/* 재통보 명단 — 변경 뒤 "누구에게 다시 연락해야 하는가" 를 그대로 메일에 붙일 수 있게 낸다.
   지원자용과 면접관용을 나누는 이유는 A절의 핵심과 같다:
   면접관만 갈리고 시간이 그대로면 지원자는 연락받을 이유가 없다. */

/** 일자를 붙여 읽게 만든다 — 격자의 "N일차" 만으로는 메일에 못 쓴다 */
const when = (res: Result, day: number, slot: number) =>
  `${res.dates[day]?.iso ?? `${day + 1}일차`}(${res.dates[day]?.wd ?? ''}) ${res.times[slot]?.label ?? `${slot + 1}세션`}`

const spot = (res: Result, c: { day: number; slot: number; room: number } | null) =>
  c ? `${when(res, c.day, c.slot)} ${c.room + 1}조` : '없음'

/** 지원자용 — 시간·조가 바뀐 사람만 */
export function applicantNoticeRows(res: Result, diff: DiffLike, { nameOf, linkOf, masked }: ReportOptions): unknown[][] {
  const rows: unknown[][] = [['구분', '지원자번호', '성명', '참여팀', '변경 전', '변경 후', 'Webex']]
  diff.applicants.forEach(c =>
    rows.push([
      c.kind, masked ? '****' : c.id, nameOf(c.name), c.teams.join(' · '),
      spot(res, c.before), spot(res, c.after), c.after ? linkOf(c.after.room) : '',
    ])
  )
  return rows
}

/** 면접관용 — 자기가 보기로 한 면접이 달라진 사람 */
export function interviewerNoticeRows(res: Result, diff: DiffLike, { nameOf, masked }: ReportOptions): unknown[][] {
  const rows: unknown[][] = [['면접관', '구분', '지원자번호', '지원자', '변경 전', '변경 후', '비고']]
  diff.interviewers.forEach(iv =>
    iv.items.forEach(c =>
      rows.push([
        nameOf(iv.name), c.kind, masked ? '****' : c.id, nameOf(c.name),
        spot(res, c.before), spot(res, c.after),
        /* 시간이 그대로면 지원자에게는 알릴 것이 없다 — 그 사실을 명단에 적어 둔다 */
        c.kind === '면접관' ? '지원자 재통보 불필요(시간 동일)' : '',
      ])
    )
  )
  return rows
}

/** report 는 core/change 를 몰라도 된다 — 필요한 모양만 여기서 말한다 */
export interface DiffLike {
  applicants: {
    kind: string; id: number; name: string; teams: string[]
    before: { day: number; slot: number; room: number } | null
    after: { day: number; slot: number; room: number } | null
  }[]
  interviewers: { name: string; items: DiffLike['applicants'] }[]
}

/** 파일명 — 첫 면접일을 붙인다 */
export const scheduleFilename = (res: Result) => `면접일정_${res.dates[0]?.iso ?? 'schedule'}.csv`
export const blockFilename = (res: Result) => `면접블록_${res.dates[0]?.iso ?? 'blocks'}.csv`
export const noticeFilename = (res: Result, who: '지원자' | '면접관') =>
  `재통보_${who}_${res.dates[0]?.iso ?? 'notice'}.csv`
