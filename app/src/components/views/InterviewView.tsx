import { useMemo, useState } from 'react'
import { Clock3, Video } from 'lucide-react'
import type { Result } from '@/core/schedule'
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
        <h2 className="mt-3 text-[17px] font-bold">면접관 일정이 없습니다</h2>
        <p className="portal-copy mt-1 text-[13px] text-muted">편성 결과에서 면접관 배정을 확인해 주세요.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <section data-tour="iv-pick" className="portal-panel flex flex-wrap items-end gap-4 p-4">
        <div className="min-w-[220px] flex-1">
          <label htmlFor="demo-panelist" className="text-[12px] font-semibold">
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

      <div data-tour="iv-work" className="grid min-w-0 gap-4 min-[900px]:grid-cols-[300px_minmax(0,1fr)]">
        {/* 헤더가 sticky 라 그 아래(88px)부터 붙는다 */}
        <aside data-tour="iv-today" className="portal-panel min-w-0 self-start overflow-hidden min-[900px]:sticky min-[900px]:top-[88px]">
          <div className="border-b border-line px-4 py-3">
            <h2 className="text-[16px] font-bold">오늘의 면접</h2>
            <p className="mt-0.5 text-[11px] text-muted">
              {nameOf(panelist, masked)} · {meetings.length}건
            </p>
          </div>
          <div className="divide-y divide-line">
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
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-bold">{nameOf(placed.app.name, masked)}</span>
                    {placed.teams.length > 1 && <Badge variant="soft">합동</Badge>}
                  </div>
                  <div className="tnum mt-1.5 flex items-center gap-1.5 text-[12px] text-muted">
                    <Clock3 aria-hidden="true" size={14} />
                    {result.dates[placed.day]?.label} · {result.times[placed.slot]?.label}
                  </div>
                  <div className="portal-copy mt-1 text-[11px] text-muted">
                    {placed.room + 1}조 · {placed.teams.join(' + ')}
                  </div>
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
