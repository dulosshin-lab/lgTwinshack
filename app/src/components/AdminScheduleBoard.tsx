import { Fragment, useMemo, useState } from 'react'
import { GripVertical, Lock } from 'lucide-react'
import type { Placed, Result } from '@/core/schedule'
import { MeetingDrawer } from '@/components/MeetingDrawer'
import { cn } from '@/lib/utils'
import { nameOf } from '@/lib/mask'
import { teamAbbr, teamTone } from '@/lib/teamColor'
import { isPlaceholder, type WebexLinks } from '@/lib/webex'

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
  const toneFor = useMemo(
    () => teamTone(result.placed.flatMap(placed =>
      interviewersOf(placed).map(interviewer => interviewer.t || placed.team)
    )),
    [result.placed],
  )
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
          className="flex flex-wrap items-center gap-2 rounded-lg border border-focus bg-crimson-soft px-3 py-2 text-[12px] text-crimson"
        >
          <strong>{nameOf(picked.app.name, masked)}</strong>
          <span>이동 위치 선택 중 · 강조된 빈 슬롯을 선택하세요.</span>
          <button
            type="button"
            className="ml-auto min-h-10 rounded-md px-3 font-semibold hover:bg-white"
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
              <h3 className="text-[14px] font-bold">{day + 1}일차 · {date.label}</h3>
              <span className="tnum text-[11px] text-muted">{meetings.length}명 · {rooms}개 조</span>
            </div>
            <div className="portal-scroll bg-surface/70 p-1">
              <table className="w-full min-w-[760px] border-separate border-spacing-x-2 border-spacing-y-0 text-[11px]">
                <thead>
                  <tr>
                    <th className="w-[96px] px-1 text-left font-semibold text-muted">시간</th>
                    {Array.from({ length: rooms }, (_, room) => (
                      <th key={room} className="min-w-[220px] px-2 text-left">
                        <span className="flex items-center gap-1.5 whitespace-nowrap">
                          <span className="font-bold text-ink">{room + 1}조</span>
                          {isPlaceholder(links, room) && (
                            <span className="text-[11px] font-normal text-faint">샘플 링크</span>
                          )}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.times.map((time, slot) => {
                    const first = slot === result.FS.am || slot === result.FS.pm
                    return (
                      <Fragment key={time.i}>
                        {slot === result.FS.pm && (
                          <tr data-admin-lunch>
                            <th className="sticky left-0 z-10 h-4 border-y border-line bg-crimson-soft px-1 text-left text-[11px] leading-none font-semibold text-crimson whitespace-nowrap">
                              점심 {result.cfg.lunchStart}–{time.label.split('–')[0]}
                            </th>
                            <td aria-hidden="true" colSpan={rooms} className="h-4 border-y border-line bg-crimson-soft" />
                          </tr>
                        )}
                        <tr>
                          <th className="tnum px-1 py-1 align-middle text-left font-medium whitespace-nowrap text-muted">
                            {time.label}
                            {first && (
                              <span className="ml-1 rounded-sm bg-crimson-soft px-1 py-0.5 text-[11px] leading-none font-bold text-crimson">
                                첫 타임
                              </span>
                            )}
                          </th>
                          {Array.from({ length: rooms }, (_, room) => {
                            const placed = result.grid[`${day}|${slot}|${room}`]
                            if (!placed) {
                              const hot = canDrop(day, slot, room)
                              return (
                                <td key={room} className="align-top">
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
                                      'flex min-h-10 w-full items-center justify-center rounded-md border-2 border-dashed border-line-strong bg-surface text-[11px] font-semibold text-muted transition-colors disabled:cursor-default disabled:opacity-100',
                                      hot && 'border-crimson bg-crimson-soft font-bold text-crimson ring-2 ring-focus'
                                    )}
                                  >
                                    {hot ? (picked ? '선택하여 이동' : '여기로 이동') : '빈 슬롯'}
                                  </button>
                                </td>
                              )
                            }
                            const active = mover?.app.id === placed.app.id
                            /* 확정 통보분은 드래그도 막는다 — 재편성만 막고 손으로는 옮겨지면
                               "확정" 이 지켜주는 것이 무엇인지 화면이 거짓말을 하게 된다 */
                            const pinned = Boolean(locked?.has(placed.app.id))
                            return (
                              <td key={room} className="align-top">
                                <article
                                  draggable={Boolean(onMove) && !pinned}
                                  data-admin-slot-card={placed.app.id}
                                  data-admin-locked={pinned ? '1' : undefined}
                                  onDragStart={() => {
                                    setPicked(null)
                                    setDrag(placed)
                                  }}
                                  onDragEnd={() => setDrag(null)}
                                  className={cn(
                                    'grid min-h-10 w-full cursor-grab overflow-hidden rounded-md border border-line bg-white text-left transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:border-crimson hover:shadow-sm active:cursor-grabbing',
                                    onMove ? 'grid-cols-[40px_minmax(0,1fr)]' : 'grid-cols-1',
                                    active && 'border-crimson ring-2 ring-focus',
                                    pinned && 'cursor-default border-line-strong bg-surface hover:translate-y-0 hover:border-line-strong hover:shadow-none',
                                    drag?.app.id === placed.app.id && 'opacity-45'
                                  )}
                                >
                                  {onMove && pinned && (
                                    <span
                                      aria-label="확정 통보분 — 재편성에서 움직이지 않습니다"
                                      title="확정 통보분 — 재편성에서 움직이지 않습니다"
                                      className="flex min-h-10 min-w-10 items-center justify-center border-r border-line text-muted"
                                    >
                                      <Lock aria-hidden="true" size={13} />
                                    </span>
                                  )}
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
                                        'flex min-h-10 min-w-10 items-center justify-center border-r border-line text-muted hover:bg-crimson-soft hover:text-crimson',
                                        active && 'bg-crimson-soft text-crimson'
                                      )}
                                    >
                                      <GripVertical aria-hidden="true" size={14} />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    aria-label={`${nameOf(placed.app.name, masked)} 면접 상세 열기`}
                                    onClick={() => setOpen(placed)}
                                    className="grid min-w-0 cursor-pointer grid-cols-[minmax(96px,0.8fr)_minmax(0,1.2fr)] items-stretch text-left"
                                  >
                                    <span className="flex min-w-0 items-center gap-1.5 px-2">
                                      <span className="shrink-0 text-[11px] font-bold text-muted">
                                        {placed.edu}
                                      </span>
                                      <strong className="min-w-0 truncate text-[11px]">{nameOf(placed.app.name, masked)}</strong>
                                    </span>
                                    <span className="flex min-w-0 items-center overflow-hidden border-l border-line px-2">
                                      <span className="flex max-h-9 min-w-0 flex-col items-start justify-center gap-0.5 overflow-hidden">
                                        {interviewersOf(placed).map((interviewer, index) => {
                                          const affiliation = interviewer.t || placed.team
                                          const tone = toneFor(affiliation)
                                          return (
                                            <span
                                              key={`${affiliation}-${interviewer.n}-${index}`}
                                              className="flex min-w-0 max-w-full items-center gap-1"
                                              title={`${affiliation} ${nameOf(interviewer.n, masked)}`}
                                            >
                                              <span
                                                data-admin-affiliation-chip
                                                className="shrink-0 rounded-sm px-1 py-0.5 text-[11px] leading-none font-bold"
                                                style={{ backgroundColor: tone.bg, color: tone.bar }}
                                              >
                                                {teamAbbr(affiliation).slice(0, 2)}
                                              </span>
                                              <span className="min-w-0 truncate text-[11px] text-ink">
                                                {nameOf(interviewer.n, masked)}
                                              </span>
                                            </span>
                                          )
                                        })}
                                      </span>
                                    </span>
                                  </button>
                                </article>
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
