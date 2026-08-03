import { useState } from 'react'
import type { Applicant, Payload } from '@/core/schedule'
import type { ScheduleState } from '@/lib/useSchedule'
import { cn } from '@/lib/utils'
import { nameOf } from '@/lib/mask'

interface Props {
  meta: Payload['meta'] | null
  state: ScheduleState
  masked: boolean
}

function Banner({
  tone,
  title,
  children,
}: {
  tone: 'stop' | 'warn'
  title: string
  children?: React.ReactNode
}) {
  const [open, setOpen] = useState(true)
  return (
    <div
      className={cn(
        'portal-panel overflow-hidden border-l-4 px-4 py-2',
        tone === 'stop' ? 'border-l-error bg-error-soft' : 'border-l-warning bg-warning-soft'
      )}
    >
      <button className="flex min-h-10 w-full items-center gap-2 text-left" onClick={() => setOpen(!open)}>
        <span className={cn('portal-copy text-[11px] font-bold', tone === 'stop' ? 'text-error' : 'text-warning')}>{title}</span>
        {children && <span className="ml-auto text-[10px] text-muted">{open ? '접기' : '펼치기'}</span>}
      </button>
      {open && children && <div className="portal-copy border-t border-current/10 py-2 text-[11px] leading-relaxed text-muted">{children}</div>}
    </div>
  )
}

export function Warnings({ meta, state, masked }: Props) {
  const items: React.ReactNode[] = []

  if (state.error)
    items.push(
      <Banner key="err" tone="stop" title="편성 중 오류">
        {state.error}
      </Banner>
    )

  if (state.blocked)
    items.push(
      <Banner key="blocked" tone="stop" title={`${state.blocked.need}일 미만으로는 편성할 수 없습니다`}>
        {state.blocked.team} {state.blocked.requests}건 ÷ {state.blocked.sessions}세션 = {state.blocked.need}일
        <br />
        제약 ②(같은 팀은 같은 시간대에 1건) 때문에 조를 늘려도 줄지 않습니다.
      </Banner>
    )

  if (state.shortfall)
    items.push(
      <Banner key="short" tone="warn" title="목표 일수 미달성">
        목표 {state.shortfall.target}일로 지정했으나 결과는 {state.shortfall.actual}일입니다. 목표 일수는 상한이 아니라
        하한이므로 편성 결과가 더 길어질 수 있습니다.
      </Banner>
    )

  const unplaced: Applicant[] = state.result?.unplaced ?? []
  if (unplaced.length)
    items.push(
      <Banner key="unplaced" tone="stop" title={`미배정 ${unplaced.length}명`}>
        {unplaced.map(a => `${nameOf(a.name, masked)}(${a.edu}·${a.teams.join('·')})`).join(', ')}
        <div className="mt-0.5">
          ④ 첫 타임 회피를 hard 로 두면 공석을 허용하므로 미배정이 발생할 수 있습니다. soft 로 낮추거나 조 수를 늘리면 해소됩니다.
        </div>
      </Banner>
    )

  if (meta?.failed_files.length)
    items.push(
      <Banner key="failed" tone="stop" title={`파싱 실패 ${meta.failed_files.length}건`}>
        {meta.failed_files.map(f => (
          <div key={f.file}>
            · {f.file}: {f.error}
          </div>
        ))}
        나머지 파일은 그대로 편성했습니다.
      </Banner>
    )

  const guessed = meta?.warnings.filter(w => w.includes('값 패턴으로 추정')) ?? []
  if (guessed.length)
    items.push(
      <Banner key="guess" tone="warn" title={`면접관 컬럼을 값 패턴으로 추정 ${guessed.length}건 · 확인 필요`}>
        {guessed.map(w => (
          <div key={w}>· {w}</div>
        ))}
        <div className="mt-0.5">
          과거 학과명을 면접관으로 오인한 사례가 있습니다. 해당 팀의 면접관 명단이 맞는지 확인이 필요합니다.
        </div>
      </Banner>
    )

  const rest = meta?.warnings.filter(w => !w.includes('값 패턴으로 추정')) ?? []
  if (rest.length)
    items.push(
      <Banner key="warn" tone="warn" title={`파서 경고 ${rest.length}건`}>
        {rest.map(w => (
          <div key={w}>· {w}</div>
        ))}
      </Banner>
    )

  if (!items.length) return null
  return <div className="space-y-2">{items}</div>
}
