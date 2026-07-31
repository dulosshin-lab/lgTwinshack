import { useState } from 'react'
import { ExternalLink, UsersRound } from 'lucide-react'
import type { Result } from '@/core/schedule'
import { Timetable } from '@/components/Timetable'
import { Button } from '@/components/ui/button'
import { nameOf } from '@/lib/mask'
import type { ScheduleState } from '@/lib/useSchedule'
import { isPlaceholder, linkOf, type WebexLinks } from '@/lib/webex'

interface TeamViewProps {
  readonly state: ScheduleState
  readonly result: Result
  readonly links: WebexLinks
  readonly masked: boolean
}

export function TeamView({ state, result, links, masked }: TeamViewProps) {
  const teams = Object.keys(result.demand).sort((a, b) => result.demand[b] - result.demand[a])
  const [selectedTeam, setSelectedTeam] = useState(teams[0] ?? '')
  const team = teams.includes(selectedTeam) ? selectedTeam : (teams[0] ?? '')
  const meetings = result.placed.filter(placed => placed.teams.includes(team))
  const owned = meetings.filter(placed => placed.team === team).length
  const blocks = state.blocks.filter(block => block.apps.some(placed => placed.teams.includes(team)))
  const interviewers = [...new Set(meetings.flatMap(placed => placed.interviewers))]

  return (
    <div className="space-y-5">
      <section data-tour="team-pick" className="portal-panel p-4">
        <div className="mb-3 flex items-center gap-2">
          <UsersRound aria-hidden="true" size={18} className="text-crimson" />
          <h2 className="text-[15px] font-bold">데모 팀 선택</h2>
          <span className="text-[11px] text-muted">실제 서비스에서는 소속 팀이 자동 선택됩니다.</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {teams.map(item => (
            <Button
              key={item}
              size="sm"
              variant={item === team ? 'default' : 'outline'}
              aria-pressed={item === team}
              onClick={() => setSelectedTeam(item)}
            >
              {item}
              <span className="tnum opacity-75">{result.demand[item]}건</span>
            </Button>
          ))}
        </div>
      </section>

      <section data-tour="team-summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label={`${team} 면접 요약`}>
        <div className="portal-metric">
          <div className="text-[12px] font-semibold text-muted">전체 면접</div>
          <div className="portal-metric-value">{meetings.length}</div>
          <div className="mt-1 text-[11px] text-muted">선택 팀 참여 건수</div>
        </div>
        <div className="portal-metric">
          <div className="text-[12px] font-semibold text-muted">주관 면접</div>
          <div className="portal-metric-value">{owned}</div>
          <div className="mt-1 text-[11px] text-muted">선택 팀 주관</div>
        </div>
        <div className="portal-metric">
          <div className="text-[12px] font-semibold text-muted">합동 참여</div>
          <div className="portal-metric-value">{meetings.length - owned}</div>
          <div className="mt-1 text-[11px] text-muted">다른 팀과 함께</div>
        </div>
        <div className="portal-metric">
          <div className="text-[12px] font-semibold text-muted">입장 블록</div>
          <div className="portal-metric-value">{blocks.length}</div>
          <div className="mt-1 text-[11px] text-muted">연속 Webex 입장</div>
        </div>
      </section>

      <section className="portal-panel px-4 py-3">
        <span className="text-[12px] font-semibold text-muted">참여 면접관</span>
        <span className="portal-copy ml-3 text-[13px] font-semibold">
          {interviewers.map(name => nameOf(name, masked)).join(' · ') || '배정 없음'}
        </span>
      </section>

      <section data-tour="team-block" className="portal-panel overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-[16px] font-bold">입장 블록</h2>
          <p className="portal-copy mt-0.5 text-[11px] text-muted">한 블록 동안 같은 면접방에 계속 머물 수 있습니다.</p>
        </div>
        <div className="divide-y divide-line">
          {blocks.map((block, index) => (
            <div key={`${block.day}|${block.room}|${block.slotFrom}|${index}`} className="grid gap-3 px-4 py-3 sm:grid-cols-[110px_60px_150px_1fr_auto] sm:items-center">
              <span className="tnum text-[13px] font-semibold">{result.dates[block.day]?.label}</span>
              <span className="text-[13px]">{block.room + 1}조</span>
              <span className="tnum text-[13px]">
                {result.times[block.slotFrom]?.label.split('–')[0]}–{result.times[block.slotTo]?.label.split('–')[1]}
              </span>
              <span className="portal-copy min-w-0 text-[12px] text-muted">
                {block.apps.length}명 · {block.apps.map(placed => nameOf(placed.app.name, masked)).join(', ')}
              </span>
              <a
                href={linkOf(links, block.room)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md border border-line bg-white px-3 text-[12px] font-semibold text-crimson hover:border-crimson"
              >
                Webex 입장{isPlaceholder(links, block.room) && ' · 데모'}
                <ExternalLink aria-hidden="true" size={14} />
              </a>
            </div>
          ))}
        </div>
      </section>

      <section data-tour="team-grid">
        <div className="mb-3">
          <h2 className="portal-section-title">{team} 전체 시간표</h2>
          <p className="portal-copy mt-1 text-[12px] text-muted">선택 팀이 참여하지 않는 일정은 흐리게 표시됩니다.</p>
        </div>
        <Timetable result={result} links={links} masked={masked} highlightTeam={team} />
      </section>
    </div>
  )
}
