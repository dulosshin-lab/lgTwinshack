import type { Result } from '@/core/schedule'
import { cn } from '@/lib/utils'

/* ② 편성과 ④ 면접팀은 **같은 격자**다. 표의 뼈대(열 폭·머리줄·시간 칸·점심 띠)를
   여기 한 곳에 둔다 — 같은 것을 두 곳에 그리면 언젠가 한쪽만 고쳐진다.
   눈금(줄 높이 --tt-row-h · 시간 열 폭 --tt-time-col)은 index.css 의 `.tt-grid` 에 있다. */

/** 학·석·박은 서열이 있다. 무채색 3단으로 밝기 순서를 그대로 쓴다 — 크림슨은 강조 몫이다. */
export const EDU_ABBR: Record<string, string> = { 학사: '학', 석사: '석', 박사: '박' }
export const EDU_TONE: Record<string, string> = {
  학사: 'border border-line bg-white text-ink',
  석사: 'bg-muted text-white',
  박사: 'bg-ink text-white',
}

/** 조 열은 남는 폭을 똑같이 나눈다 — 4조든 6조든 눈금이 같아야 격자로 읽힌다 */
export function roomColWidth(rooms: number) {
  return `calc((100% - var(--tt-time-col)) / ${Math.max(1, rooms)})`
}

/* table-layout:fixed 는 첫 줄이 아니라 이 선언을 본다 — 칸 내용이 열 폭을 흔들지 못한다 */
export function GridCols({ rooms }: { readonly rooms: number }) {
  return (
    <colgroup>
      <col style={{ width: 'var(--tt-time-col)' }} />
      {Array.from({ length: rooms }, (_, room) => (
        <col key={room} style={{ width: roomColWidth(rooms) }} />
      ))}
    </colgroup>
  )
}

/* 머리줄은 조 번호만 세운다. 「샘플 링크」 표기는 걷어냈다 —
   링크가 아직 데모용인지는 조 열마다 되뇔 일이 아니라 상세·진행표에서 한 번 말하면 된다
   (MeetingWorkspace · PrintSheets · ③ 지원자 화면이 그대로 안내한다). */
export function GridHead({ rooms }: { readonly rooms: number }) {
  return (
    <thead>
      <tr className="bg-surface">
        <th scope="col" className="border-b border-r border-line px-2 py-2 text-left font-bold text-muted">
          시간
        </th>
        {Array.from({ length: rooms }, (_, room) => (
          <th
            key={room}
            data-tt-col
            scope="col"
            className="border-b border-r border-line px-2 py-2 text-left font-bold whitespace-nowrap text-muted last:border-r-0"
          >
            {room + 1}조
          </th>
        ))}
      </tr>
    </thead>
  )
}

/** 시간 칸 — 「첫 타임」 표시는 아래 줄로 내린다. 옆으로 붙이면 96px 을 넘겨 잘린다 */
export function TimeCell({ label, first }: { readonly label: string; readonly first: boolean }) {
  return (
    <th scope="row" className="tt-cell border-b border-r border-line text-left">
      <div className="tt-box flex flex-col justify-center gap-0.5 px-2">
        <span className={cn('tnum whitespace-nowrap', first ? 'font-bold text-ink' : 'font-normal text-muted')}>
          {label}
        </span>
        {first && <span className="text-[10px] font-bold whitespace-nowrap text-crimson">첫 타임</span>}
      </div>
    </th>
  )
}

/** 점심 띠 한 줄 — 두 표가 같은 모양·같은 문구로 보이도록 여기 하나만 둔다.
    격자를 가로지르되 시끄럽지 않게: 연한 바탕 + 얇은 위아래 선. */
export function LunchRow({
  rooms,
  label,
  admin,
}: {
  readonly rooms: number
  readonly label: string
  readonly admin?: boolean
}) {
  return (
    <tr data-admin-lunch={admin ? '' : undefined} data-team-lunch={admin ? undefined : ''}>
      <th
        scope="row"
        colSpan={rooms + 1}
        className="h-5 border-y border-line bg-canvas px-2 text-left text-[10px] font-bold whitespace-nowrap text-muted"
      >
        {label}
      </th>
    </tr>
  )
}

/** 점심 띠를 그릴 자리와 문구. 점심이 없는 편성이면 null — 빈 줄을 남기지 않는다.
    엔진(sched.js buildTimes)은 오후 첫 세션을 점심 종료 시각부터 시작하고,
    firstSlots 는 오후가 없으면 pm 에 -1 을 준다. 오전이 통째로 없으면 pm 은 0 이라
    "점심을 사이에 두고 나뉜 하루" 가 아니다. 둘 다 띠를 그리지 않는다. */
export function lunchBand(result: Result) {
  const slot = result.FS.pm
  if (slot <= 0 || result.cfg.lunchMin <= 0 || !result.cfg.lunchStart) return null
  const end = result.times[slot]?.label.split('–')[0]
  if (!end) return null
  return { slot, label: `점심 ${result.cfg.lunchStart}–${end}` }
}
