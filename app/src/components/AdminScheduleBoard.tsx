import { Fragment, useMemo, useState } from 'react'
import { Lock } from 'lucide-react'
import type { Placed, Result } from '@/core/schedule'
import { MeetingDrawer } from '@/components/MeetingDrawer'
import {
  EDU_ABBR,
  EDU_TONE,
  GridCols,
  GridHead,
  LunchRow,
  TimeCell,
  lunchBand,
} from '@/components/TimetableGrid'
import { cn } from '@/lib/utils'
import { nameOf } from '@/lib/mask'
import { teamAbbr } from '@/lib/teamColor'
import type { WebexLinks } from '@/lib/webex'

interface AdminScheduleBoardProps {
  readonly result: Result
  readonly links: WebexLinks
  readonly masked: boolean
  /** 확정 통보분 — 자물쇠를 그리고 드래그를 막는다 (A-1) */
  readonly locked?: ReadonlySet<number>
  readonly onMove?: (mover: Placed, to: { day: number; slot: number; room: number }) => void
  readonly hintsFor?: (mover: Placed) => Set<string>
}

function interviewersOf(placed: Placed) {
  return placed.app.iv?.length ? placed.app.iv : placed.interviewers.map(name => ({ t: placed.team, n: name }))
}

/* ④ 면접팀 안내와 **같은 격자**다 — 맞물린 1px 선, 칸 사이 간격 없음, 칸 자체가 내용을 담는다.
   떠 있는 카드였을 때는 내용에 따라 줄이 들쭉날쭉해 시간 축이 읽히지 않았다. */
export function AdminScheduleBoard({
  result,
  links,
  masked,
  locked,
  onMove,
  hintsFor,
}: AdminScheduleBoardProps) {
  const rooms = Math.max(1, result.cfg.rooms)
  const [open, setOpen] = useState<Placed | null>(null)
  const [drag, setDrag] = useState<Placed | null>(null)
  const [picked, setPicked] = useState<Placed | null>(null)
  const mover = drag ?? picked
  const hints = useMemo(() => (mover && hintsFor ? hintsFor(mover) : null), [mover, hintsFor])
  const lunch = lunchBand(result)
  const canDrop = (day: number, slot: number, room: number) =>
    Boolean(mover && hints?.has(`${day}|${slot}|${room}`))
  const moveTo = (day: number, slot: number, room: number) => {
    if (mover) onMove?.(mover, { day, slot, room })
    setDrag(null)
    setPicked(null)
  }

  return (
    <div className="space-y-3" data-admin-schedule-board data-admin-compact-board>
      {picked && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 rounded-lg border border-focus bg-crimson-soft px-3 py-2 text-[11px] text-crimson"
        >
          <strong>{nameOf(picked.app.name, masked)}</strong>
          <span>이동 위치 선택 중 · 강조된 빈 슬롯을 선택하세요.</span>
          <button
            type="button"
            className="ml-auto min-h-10 rounded-md px-3 font-bold hover:bg-white"
            onClick={() => setPicked(null)}
          >
            취소
          </button>
        </div>
      )}
      {result.dates.map((date, day) => {
        const meetings = result.placed.filter(placed => placed.day === day)
        if (meetings.length === 0) return null
        return (
          <section key={date.iso} data-admin-day={date.iso} className="portal-panel overflow-hidden">
            <div className="flex min-h-7 items-center justify-between gap-3 border-b border-line px-3 py-1">
              <h3 className="text-[13px] font-bold">{day + 1}일차 · {date.label}</h3>
              <span className="tnum text-[11px] text-muted">{meetings.length}명 · {rooms}개 조</span>
            </div>
            <div className="portal-scroll">
              <table className="tt-grid min-w-[900px] text-[11px]">
                <GridCols rooms={rooms} />
                <GridHead rooms={rooms} />
                <tbody>
                  {result.times.map((time, slot) => {
                    const first = slot === result.FS.am || slot === result.FS.pm
                    return (
                      <Fragment key={time.i}>
                        {lunch?.slot === slot && <LunchRow rooms={rooms} label={lunch.label} admin />}
                        <tr data-tt-row={slot}>
                          <TimeCell label={time.label} first={first} />
                          {Array.from({ length: rooms }, (_, room) => {
                            const placed = result.grid[`${day}|${slot}|${room}`]
                            if (!placed) {
                              const hot = canDrop(day, slot, room)
                              /* 빈 칸은 격자의 빈 칸으로 둔다 — 점선 버튼이 칸마다 서면
                                 사람이 앉은 칸보다 빈 칸이 더 시끄러워진다.
                                 끌어올 수 있을 때만 「여기로」 로 켠다. */
                              return (
                                <td
                                  key={room}
                                  className={cn(
                                    'tt-cell border-b border-r border-line last:border-r-0',
                                    hot && 'bg-crimson-soft outline-1 -outline-offset-1 outline-crimson'
                                  )}
                                >
                                  <button
                                    type="button"
                                    disabled={!hot}
                                    data-admin-empty-slot
                                    data-admin-drop-zone={`${day}|${slot}|${room}`}
                                    aria-label={`${time.label} ${room + 1}조 ${hot ? '이동 가능' : '빈 슬롯'}`}
                                    onDragOver={hot ? event => event.preventDefault() : undefined}
                                    onDrop={
                                      hot
                                        ? event => {
                                            event.preventDefault()
                                            moveTo(day, slot, room)
                                          }
                                        : undefined
                                    }
                                    onClick={picked && hot ? () => moveTo(day, slot, room) : undefined}
                                    className={cn(
                                      'tt-box flex w-full items-center px-2 text-[10px] disabled:cursor-default',
                                      hot ? 'font-bold text-crimson' : 'text-line-strong'
                                    )}
                                  >
                                    {hot ? '여기로' : '·'}
                                  </button>
                                </td>
                              )
                            }
                            const active = mover?.app.id === placed.app.id
                            /* 확정 통보분은 드래그도 막는다 — 재편성만 막고 손으로는 옮겨지면
                               "확정" 이 지켜주는 것이 무엇인지 화면이 거짓말을 하게 된다 */
                            const pinned = Boolean(locked?.has(placed.app.id))
                            return (
                              <td
                                key={room}
                                data-admin-slot-card={placed.app.id}
                                data-admin-locked={pinned ? '1' : undefined}
                                draggable={Boolean(onMove) && !pinned}
                                onDragStart={() => {
                                  setPicked(null)
                                  setDrag(placed)
                                }}
                                onDragEnd={() => setDrag(null)}
                                className={cn(
                                  /* group/slot — 「이동」 손잡이는 이 칸에 손이 올라왔을 때만 나온다.
                                     hover 배경은 ② 에만 준다: 여기는 손대는 화면이라 "지금 이 줄"
                                     이 어디인지 보여야 하고, ④ 는 읽는 화면이라 조용해야 한다. */
                                  'group/slot tt-cell border-b border-r border-line bg-white last:border-r-0 hover:bg-surface',
                                  Boolean(onMove) && !pinned && 'cursor-grab active:cursor-grabbing',
                                  pinned && 'bg-surface',
                                  active && 'outline-1 -outline-offset-1 outline-crimson',
                                  drag?.app.id === placed.app.id && 'opacity-45'
                                )}
                              >
                                {/* 왼쪽 2px 띠 — 크림슨이면 옮길 수 있는 칸, 회색이면 확정 통보분 */}
                                <div
                                  className={cn(
                                    'tt-box flex items-center border-l-2',
                                    pinned ? 'border-line-strong' : 'border-crimson'
                                  )}
                                >
                                  {onMove && pinned && (
                                    <span
                                      aria-label="확정 통보분 — 재편성에서 움직이지 않습니다"
                                      title="확정 통보분 — 재편성에서 움직이지 않습니다"
                                      className="flex h-full w-10 flex-none items-center justify-center border-r border-line text-muted"
                                    >
                                      <Lock aria-hidden="true" size={13} />
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    aria-label={`${nameOf(placed.app.name, masked)} 면접 상세 열기`}
                                    onClick={() => setOpen(placed)}
                                    className="flex h-full min-w-0 flex-1 cursor-pointer items-center text-left"
                                  >
                                    <span className="flex flex-none items-center gap-1 px-2">
                                      <span
                                        className={cn(
                                          'flex size-4 flex-none items-center justify-center rounded-sm text-[10px] font-bold leading-none',
                                          EDU_TONE[placed.edu]
                                        )}
                                      >
                                        {EDU_ABBR[placed.edu]}
                                      </span>
                                      <span className="text-[11px] font-bold whitespace-nowrap">
                                        {nameOf(placed.app.name, masked)}
                                      </span>
                                    </span>
                                    <span className="flex h-full min-w-0 flex-1 items-center gap-1.5 overflow-hidden border-l border-line bg-surface/70 px-2">
                                      <span className="flex min-w-0 flex-1 flex-col gap-px">
                                        {interviewersOf(placed).map((interviewer, index) => {
                                          const affiliation = interviewer.t || placed.team
                                          return (
                                            <span
                                              key={`${affiliation}-${interviewer.n}-${index}`}
                                              className="flex min-w-0 items-center gap-1"
                                              title={`${affiliation} ${nameOf(interviewer.n, masked)}`}
                                            >
                                              {/* 팀 색은 뺐다 — 한 화면에 여덟 색이 깔리면 정작 봐야 할
                                                  지원자 이름과 「합동」이 묻힌다. ④ 와 같은 테두리 칩이다 */}
                                              <span
                                                data-admin-affiliation-chip
                                                className="flex h-4 flex-none items-center rounded-sm border border-line px-1 text-[10px] leading-none text-muted"
                                              >
                                                {teamAbbr(affiliation)}
                                              </span>
                                              <span className="min-w-0 truncate text-[11px] font-normal text-ink">
                                                {nameOf(interviewer.n, masked)}
                                              </span>
                                            </span>
                                          )
                                        })}
                                      </span>
                                      {/* 합동은 편성에서 더 무거운 사실이다 — 한 자리가 두 팀을 묶고 있다 */}
                                      {placed.teams.length > 1 && (
                                        <span
                                          title={placed.teams.join(' + ')}
                                          className="flex h-4 flex-none items-center rounded-sm bg-crimson-soft px-1.5 text-[10px] font-bold leading-none text-crimson"
                                        >
                                          합동
                                        </span>
                                      )}
                                    </span>
                                  </button>
                                  {/* 「이동」 — 드래그를 못 쓰는 손의 유일한 입구라 지운 적이 없다.
                                      다만 칸마다 서 있을 이유도 없어서, 손이 올라오거나 키보드
                                      포커스가 닿을 때만 폭이 생긴다(평상시 w-0 이라 자리도 안 먹는다).
                                      골라 둔 카드만은 계속 보인다 — 지금 무엇이 골라져 있는지가 사라지면
                                      "빈 칸을 누르세요" 라는 말이 허공에 뜬다. */}
                                  {onMove && !pinned && (
                                    <button
                                      type="button"
                                      data-admin-move-handle
                                      aria-pressed={picked?.app.id === placed.app.id}
                                      aria-label={`${nameOf(placed.app.name, masked)} 이동 위치 선택`}
                                      onClick={() =>
                                        setPicked(current => current?.app.id === placed.app.id ? null : placed)
                                      }
                                      title={picked?.app.id === placed.app.id ? '이동 취소' : '이동'}
                                      className={cn(
                                        'flex h-full w-0 min-w-0 flex-none items-center justify-center overflow-hidden border-line text-[10px] whitespace-nowrap text-muted opacity-0',
                                        'group-hover/slot:w-9 group-hover/slot:border-l group-hover/slot:opacity-100',
                                        'focus-visible:w-9 focus-visible:border-l focus-visible:opacity-100',
                                        'hover:bg-crimson-soft hover:text-crimson',
                                        picked?.app.id === placed.app.id &&
                                          'w-9 border-l bg-crimson-soft text-crimson opacity-100'
                                      )}
                                    >
                                      이동
                                    </button>
                                  )}
                                </div>
                              </td>
                            )
                          })}
                        </tr>
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )
      })}
      {open && (
        <MeetingDrawer
          placed={open}
          result={result}
          links={links}
          masked={masked}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}
