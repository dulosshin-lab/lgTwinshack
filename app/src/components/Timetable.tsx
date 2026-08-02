import { Fragment, useMemo, useState } from 'react'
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

interface Props {
  result: Result
  links: WebexLinks
  masked: boolean
  /** 강조할 팀 — 팀 뷰에서 넘긴다. 참여 팀 기준으로 본다(주관팀 아님) */
  highlightTeam?: string | null
  /** 셀 클릭 부가 처리. 미팅 드로어는 이것과 무관하게 항상 열린다 */
  onPick?: (p: Placed) => void
  /** 수동 이동 (FR-19). 넘기지 않으면 드래그가 꺼진다 */
  onMove?: (mover: Placed, to: { day: number; slot: number; room: number }) => void
  /** 이 사람이 갈 수 있는 빈 칸 `day|slot|room` — 드래그를 시작할 때 묻는다 */
  hintsFor?: (mover: Placed) => Set<string>
}

/* 면접관 + 소속. iv 가 없는 예전 payload 는 소속을 모르므로 이름만 세운다. */
function ivPairs(p: Placed) {
  return p.app.iv?.length ? p.app.iv : p.interviewers.map(n => ({ t: '', n }))
}

/* 조 × 세션 격자. 어떤 라이브러리도 이걸 주지 않는다 — 손으로 만든다.
   뼈대(열 폭·머리줄·시간 칸·점심 띠)는 ② 편성과 함께 쓴다 → TimetableGrid. */
export function Timetable({
  result,
  links,
  masked,
  highlightTeam,
  onPick,
  onMove,
  hintsFor,
}: Props) {
  const R = Math.max(1, result.cfg.rooms)
  const [open, setOpen] = useState<Placed | null>(null)
  const [drag, setDrag] = useState<Placed | null>(null)
  const showMeeting = (placed: Placed) => {
    onPick?.(placed)
    setOpen(placed)
  }
  const lunch = lunchBand(result)

  /* 갈 수 있는 칸은 드래그를 시작할 때 한 번만 계산한다 — 칸마다 물으면 60×14×3 번이 된다 */
  const hints = useMemo(() => (drag && hintsFor ? hintsFor(drag) : null), [drag, hintsFor])

  /* 드롭 가능한 칸만 받는다. 자리 교환은 금지(D-11)라 점유된 칸은 애초에 대상이 아니다. */
  const canDrop = (day: number, slot: number, room: number) =>
    !!drag && !!hints?.has(`${day}|${slot}|${room}`)

  return (
    <div className="space-y-4" data-team-timetable>
      {result.dates.map((date, day) => {
        const dayPlaced = result.placed.filter(p => p.day === day)
        if (!dayPlaced.length) return null
        const edus = [...new Set(dayPlaced.map(p => p.edu))]
        return (
          <section key={day} className="portal-panel overflow-hidden">
            <div className="flex flex-wrap items-baseline gap-2 px-4 py-3">
              <h3 className="text-[13px] font-bold">
                {day + 1}일차 · {date.label}
              </h3>
              <span className="text-[11px] text-muted">
                {dayPlaced.length}명 · {edus.join(' → ')}
              </span>
            </div>
            <div className="portal-scroll border-t border-line">
              <table className="tt-grid min-w-[900px] text-[11px]">
                <GridCols rooms={R} />
                <GridHead rooms={R} />
                <tbody>
                  {result.times.map((t, s) => {
                    const rowEmpty = !dayPlaced.some(p => p.slot === s)
                    const isFirst = s === result.FS.am || s === result.FS.pm
                    return (
                      <Fragment key={t.i}>
                        {lunch?.slot === s && <LunchRow rooms={R} label={lunch.label} />}
                        <tr data-tt-row={s} className={cn(rowEmpty && 'opacity-45')}>
                          <TimeCell label={t.label} first={isFirst} />
                          {Array.from({ length: R }, (_, r) => {
                            const p = result.grid[`${day}|${s}|${r}`]
                            if (!p) {
                              const hot = canDrop(day, s, r)
                              return (
                                <td
                                  key={r}
                                  onDragOver={hot ? e => e.preventDefault() : undefined}
                                  onDrop={
                                    hot
                                      ? e => {
                                          e.preventDefault()
                                          if (drag) onMove?.(drag, { day, slot: s, room: r })
                                          setDrag(null)
                                        }
                                      : undefined
                                  }
                                  className={cn(
                                    'tt-cell border-b border-r border-line last:border-r-0',
                                    hot && 'bg-crimson-soft outline-1 -outline-offset-1 outline-crimson'
                                  )}
                                >
                                  <div className="tt-box flex items-center px-2">
                                    <span
                                      className={cn(
                                        'text-[10px]',
                                        hot ? 'font-bold text-crimson' : 'text-line-strong'
                                      )}
                                    >
                                      {hot ? '여기로' : '·'}
                                    </span>
                                  </div>
                                </td>
                              )
                            }
                            const dim = highlightTeam ? !p.teams.includes(highlightTeam) : false
                            const dragging = drag?.app.id === p.app.id
                            return (
                              <td
                                key={r}
                                role="button"
                                tabIndex={0}
                                aria-label={`${nameOf(p.app.name, masked)} 면접 상세 열기`}
                                draggable={!!onMove}
                                onDragStart={() => setDrag(p)}
                                onDragEnd={() => setDrag(null)}
                                onClick={() => showMeeting(p)}
                                onKeyDown={event => {
                                  if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault()
                                    showMeeting(p)
                                  }
                                }}
                                className={cn(
                                  'tt-cell cursor-pointer border-b border-r border-line bg-white last:border-r-0 hover:bg-surface',
                                  highlightTeam && !dim && 'bg-crimson-soft',
                                  dim && 'opacity-35',
                                  dragging && 'opacity-40 outline-1 -outline-offset-1 outline-crimson'
                                )}
                              >
                                {/* 왼쪽 지원자(전경) · 오른쪽 면접위원(배경). 왼쪽 2px 띠가 "여기 사람이 있다" 를 말한다 */}
                                <div
                                  className={cn(
                                    'tt-box flex items-center border-l-2',
                                    dim ? 'border-line' : 'border-crimson'
                                  )}
                                >
                                  <div className="flex flex-none items-center gap-1 px-2">
                                    <span
                                      className={cn(
                                        'flex size-4 flex-none items-center justify-center rounded-sm text-[10px] font-bold leading-none',
                                        EDU_TONE[p.edu]
                                      )}
                                    >
                                      {EDU_ABBR[p.edu]}
                                    </span>
                                    <span className="text-[11px] font-bold tracking-[-0.2px] whitespace-nowrap">
                                      {nameOf(p.app.name, masked)}
                                    </span>
                                  </div>
                                  <div className="flex h-full min-w-0 flex-1 items-center gap-1.5 overflow-hidden border-l border-line bg-surface/70 px-2">
                                    <div className="flex min-w-0 flex-1 flex-col gap-px">
                                      {ivPairs(p).map((v, i) => (
                                        <div
                                          key={`${v.t}|${v.n}|${i}`}
                                          className="flex min-w-0 items-center gap-1"
                                        >
                                          {v.t && (
                                            <span
                                              title={v.t}
                                              className="flex h-4 flex-none items-center rounded-sm border border-line px-1 text-[10px] leading-none text-muted"
                                            >
                                              {teamAbbr(v.t)}
                                            </span>
                                          )}
                                          <span className="min-w-0 truncate text-[11px] text-ink">
                                            {nameOf(v.n, masked)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                    {p.teams.length > 1 && (
                                      <span
                                        title={p.teams.join(' + ')}
                                        className="flex h-4 flex-none items-center rounded-sm bg-crimson-soft px-1.5 text-[10px] font-bold leading-none text-crimson"
                                      >
                                        합동
                                      </span>
                                    )}
                                  </div>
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
