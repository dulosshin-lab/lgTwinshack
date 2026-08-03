import { useMemo, useState } from 'react'
import { Clock3, Video } from 'lucide-react'
import type { Placed, Result } from '@/core/schedule'
import { MeetingWorkspace } from '@/components/MeetingWorkspace'
import { Badge } from '@/components/ui/badge'
import { Select } from '@/components/ui/input'
import { nameOf } from '@/lib/mask'
import { cn } from '@/lib/utils'
import type { WebexLinks } from '@/lib/webex'

interface InterviewViewProps {
  readonly result: Result
  readonly links: WebexLinks
  readonly masked: boolean
}

/* 목록 한 칸의 속. 세로 목록과 가로 띠가 같은 것을 말해야 해서 한 곳에서 그린다 */
function MeetingLine({ placed, result, masked }: { readonly placed: Placed; readonly result: Result; readonly masked: boolean }) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-bold">{nameOf(placed.app.name, masked)}</span>
        {placed.teams.length > 1 && <Badge variant="soft">합동</Badge>}
      </div>
      <div className="tnum mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
        <Clock3 aria-hidden="true" size={14} />
        {result.dates[placed.day]?.label} · {result.times[placed.slot]?.label}
      </div>
      <div className="portal-copy mt-1 text-[11px] text-muted">
        {placed.room + 1}조 · {placed.teams.join(' + ')}
      </div>
    </>
  )
}

export function InterviewView({ result, links, masked }: InterviewViewProps) {
  const panelists = useMemo(
    () => [...new Set(result.placed.flatMap(placed => placed.interviewers))].sort((a, b) => a.localeCompare(b)),
    [result]
  )
  const [selectedPanelist, setSelectedPanelist] = useState(panelists[0] ?? '')
  const panelist = panelists.includes(selectedPanelist) ? selectedPanelist : (panelists[0] ?? '')
  const meetings = useMemo(
    () =>
      result.placed
        .filter(placed => placed.interviewers.includes(panelist))
        .sort((a, b) => a.day - b.day || a.slot - b.slot || a.room - b.room),
    [result, panelist]
  )
  const [selectedApplicantId, setSelectedApplicantId] = useState<number | null>(meetings[0]?.app.id ?? null)
  const active = meetings.find(placed => placed.app.id === selectedApplicantId) ?? meetings[0]

  if (!active) {
    return (
      <div className="portal-panel px-5 py-12 text-center">
        <Video aria-hidden="true" className="mx-auto text-muted" size={28} />
        <h2 className="mt-3 text-[18px] font-bold">면접관 일정이 없습니다</h2>
        <p className="portal-copy mt-1 text-[11px] text-muted">편성 결과에서 면접관 배정을 확인해 주시기 바랍니다.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <section data-tour="iv-pick" className="portal-panel flex flex-wrap items-end gap-4 p-4">
        <div className="min-w-[220px] flex-1">
          <label htmlFor="demo-panelist" className="text-[11px] font-bold">
            데모 면접관 선택
          </label>
          <p className="portal-copy mt-0.5 text-[11px] text-muted">실제 서비스에서는 로그인한 면접관이 자동 선택됩니다.</p>
        </div>
        <Select
          id="demo-panelist"
          className="w-full sm:w-[320px]"
          value={panelist}
          onChange={event => setSelectedPanelist(event.target.value)}
        >
          {panelists.map(name => (
            <option key={name} value={name}>
              {nameOf(name, masked)}
            </option>
          ))}
        </Select>
      </section>

      {/* 목록을 옆에 세우는 것은 워크스페이스가 두 단으로 설 만큼 남을 때뿐이다(1200px).
          면접관은 Webex 창과 이 화면을 반반씩 놓고 진행한다 — 그 폭(≈960px)에서 목록이
          옆을 300px 먹으면 워크스페이스가 한 단으로 접혀 화면이 세로로 길어진다.
          그럴 때는 목록을 위쪽 가로 띠로 눕히고 폭을 워크스페이스에 몰아준다. */}
      <div data-tour="iv-work" className="grid min-w-0 gap-4 min-[1200px]:grid-cols-[300px_minmax(0,1fr)]">
        {/* 헤더가 sticky 라 그 아래(88px)부터 붙는다 */}
        <aside data-tour="iv-today" className="portal-panel min-w-0 self-start overflow-hidden min-[1200px]:sticky min-[1200px]:top-[88px]">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-3">
            <h2 className="text-[18px] font-bold">오늘의 면접</h2>
            <p className="text-[11px] text-muted">
              {nameOf(panelist, masked)} · {meetings.length}건
            </p>
          </div>

          {/* 좁을 때 — 가로로 눕힌 띠. 건수가 많으면 옆으로 밀어 본다 */}
          <div className="portal-scroll flex gap-2 p-3 min-[1200px]:hidden">
            {meetings.map(placed => {
              const selected = placed.app.id === active.app.id
              return (
                <button
                  key={placed.app.id}
                  type="button"
                  aria-pressed={selected}
                  className={cn(
                    /* 건수가 적으면 폭을 나눠 갖고, 많으면 200px 로 서서 옆으로 밀린다 */
                    'min-w-[200px] max-w-[320px] flex-1 rounded-md border px-3 py-2.5 text-left transition-colors',
                    selected ? 'border-crimson bg-crimson-soft' : 'border-line bg-white hover:bg-surface'
                  )}
                  onClick={() => setSelectedApplicantId(placed.app.id)}
                >
                  <MeetingLine placed={placed} result={result} masked={masked} />
                </button>
              )
            })}
          </div>

          {/* 넓을 때 — 세로 목록 */}
          <div className="hidden divide-y divide-line min-[1200px]:block">
            {meetings.map(placed => {
              const selected = placed.app.id === active.app.id
              return (
                <button
                  key={placed.app.id}
                  type="button"
                  aria-pressed={selected}
                  className={cn(
                    'w-full border-l-4 px-4 py-3 text-left transition-colors',
                    selected ? 'border-l-crimson bg-crimson-soft' : 'border-l-transparent bg-white hover:bg-surface'
                  )}
                  onClick={() => setSelectedApplicantId(placed.app.id)}
                >
                  <MeetingLine placed={placed} result={result} masked={masked} />
                </button>
              )
            })}
          </div>
        </aside>

        <MeetingWorkspace placed={active} result={result} links={links} masked={masked} />
      </div>
    </div>
  )
}
