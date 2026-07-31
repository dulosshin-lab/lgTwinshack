import { useMemo, useState } from 'react'
import type { Placed, Result } from '@/core/schedule'
import { MeetingDrawer } from '@/components/MeetingDrawer'
import { cn } from '@/lib/utils'
import { nameOf } from '@/lib/mask'
import { teamAbbr } from '@/lib/teamColor'
import { isPlaceholder, type WebexLinks } from '@/lib/webex'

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

const EDU1: Record<string, string> = { 학사: '학', 석사: '석', 박사: '박' }
/* 학·석·박은 서열이 있다. 무채색 3단으로 밝기 순서를 그대로 쓴다 — 크림슨은 합동 몫이다. */
const EDU_TONE: Record<string, string> = {
  학사: 'border border-line bg-white text-ink',
  석사: 'bg-muted text-white',
  박사: 'bg-ink text-white',
}

/* 면접관 + 소속. iv 가 없는 예전 payload 는 소속을 모르므로 이름만 세운다. */
function ivPairs(p: Placed) {
  return p.app.iv?.length ? p.app.iv : p.interviewers.map(n => ({ t: '', n }))
}

/* 조 × 세션 격자. 어떤 라이브러리도 이걸 주지 않는다 — 손으로 만든다. */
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

  /* 갈 수 있는 칸은 드래그를 시작할 때 한 번만 계산한다 — 칸마다 물으면 60×14×3 번이 된다 */
  const hints = useMemo(() => (drag && hintsFor ? hintsFor(drag) : null), [drag, hintsFor])

  /* 드롭 가능한 칸만 받는다. 자리 교환은 금지(D-11)라 점유된 칸은 애초에 대상이 아니다. */
  const canDrop = (day: number, slot: number, room: number) =>
    !!drag && !!hints?.has(`${day}|${slot}|${room}`)

  return (
    <div className="space-y-4">
      {result.dates.map((date, day) => {
        const dayPlaced = result.placed.filter(p => p.day === day)
        if (!dayPlaced.length) return null
        const edus = [...new Set(dayPlaced.map(p => p.edu))]
        return (
          <section key={day} className="portal-panel overflow-hidden">
            <div className="flex flex-wrap items-baseline gap-2 px-4 py-3">
              <h3 className="text-[15px] font-bold">
                {day + 1}일차 · {date.label}
              </h3>
              <span className="text-[12px] text-muted">
                {dayPlaced.length}명 · {edus.join(' → ')}
              </span>
            </div>
            <div className="portal-scroll border-t border-line">
              <table className="min-w-[900px] w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-surface">
                    <th className="w-[96px] border-b border-r border-line px-2 py-2 text-left font-semibold text-muted">
                      시간
                    </th>
                    {Array.from({ length: R }, (_, r) => (
                      <th
                        key={r}
                        className="border-b border-r border-line px-2 py-2 text-left font-semibold text-muted last:border-r-0"
                      >
                        {r + 1}조
                        {isPlaceholder(links, r) && (
                          <span className="ml-1 font-normal text-[10px]">(샘플 링크)</span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.times.map((t, s) => {
                    const rowEmpty = !dayPlaced.some(p => p.slot === s)
                    const isFirst = s === result.FS.am || s === result.FS.pm
                    return (
                      <tr key={s} className={cn(rowEmpty && 'opacity-45')}>
                        <td
                          className={cn(
                            'tnum border-b border-r border-line px-2 py-2 align-top whitespace-nowrap text-muted',
                            isFirst && 'font-semibold text-ink'
                          )}
                        >
                          {t.label}
                          {isFirst && <span className="ml-1 text-[9px] text-crimson">첫타임</span>}
                        </td>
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
                                  'border-b border-r border-line px-2 py-2 last:border-r-0',
                                  hot && 'bg-crimson-soft outline-1 -outline-offset-1 outline-crimson'
                                )}
                              >
                                <span className={cn('text-[10px]', hot ? 'font-semibold text-crimson' : 'text-line-strong')}>
                                  {hot ? '여기로' : '·'}
                                </span>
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
                              style={{ borderLeftColor: dim ? 'var(--color-line)' : 'var(--color-crimson)' }}
                              className={cn(
                                'cursor-pointer border-b border-r border-l-2 border-line bg-white py-1.5 pl-2 last:border-r-0 hover:bg-surface',
                                highlightTeam && !dim && 'bg-crimson-soft',
                                dim && 'opacity-35',
                                dragging && 'opacity-40 ring-1 ring-crimson'
                              )}
                            >
                              {/* 왼쪽 지원자(전경) · 오른쪽 면접위원(배경). 위원이 2명이면 왼쪽 이름이 그 가운데 선다 */}
                              <div className="flex items-center">
                                <div className="flex flex-none items-center gap-1 pr-2">
                                  <span
                                    className={cn(
                                      'flex size-5 flex-none items-center justify-center rounded-sm text-[10px] font-bold leading-none',
                                      EDU_TONE[p.edu]
                                    )}
                                  >
                                    {EDU1[p.edu]}
                                  </span>
                                  <span className="text-[12px] font-bold tracking-[-0.2px] whitespace-nowrap">
                                    {nameOf(p.app.name, masked)}
                                  </span>
                                </div>
                                <div className="-my-1.5 flex min-w-0 flex-1 items-center gap-1.5 border-l border-line bg-surface/70 px-2 py-1.5">
                                  <div className="flex min-w-0 flex-1 flex-col gap-px">
                                    {ivPairs(p).map((v, i) => (
                                      <div key={`${v.t}|${v.n}|${i}`} className="flex items-center gap-1">
                                        {v.t && (
                                          <span
                                            title={v.t}
                                            className="flex h-5 flex-none items-center rounded-sm border border-line px-1 text-[9px] leading-none text-muted"
                                          >
                                            {teamAbbr(v.t)}
                                          </span>
                                        )}
                                        <span className="text-[11px] whitespace-nowrap text-ink">
                                          {nameOf(v.n, masked)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                  {p.teams.length > 1 && (
                                    <span
                                      title={p.teams.join(' + ')}
                                      className="flex h-5 flex-none items-center rounded-sm bg-crimson-soft px-1.5 text-[9px] font-bold leading-none text-crimson"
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
