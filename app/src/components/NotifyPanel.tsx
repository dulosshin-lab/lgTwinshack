import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { nameOf } from '@/lib/mask'
import { exportNotice } from '@/lib/csv'
import { coordLabel, type Change, type Diff } from '@/core/change'
import type { Placed, Result } from '@/core/schedule'
import type { WebexLinks } from '@/lib/webex'

interface Props {
  readonly result: Result
  readonly diff: Diff
  readonly baselineAt: string
  readonly stuck: readonly Placed[]
  readonly links: WebexLinks
  readonly masked: boolean
  readonly onNotified: () => void
}

const TONE: Record<Change['kind'], string> = {
  이동: 'bg-crimson-soft text-crimson',
  신규: 'bg-crimson text-white',
  취소: 'bg-surface text-muted line-through',
  미배정: 'bg-error-soft text-error',
  면접관: 'bg-surface text-muted',
}

function Row({ c, masked }: { c: Change; masked: boolean }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b border-line py-1.5 last:border-b-0">
      <span className={cn('rounded-sm px-1.5 py-0.5 text-[10px] font-bold', TONE[c.kind])}>{c.kind}</span>
      <span className="text-[11px] font-bold">{nameOf(c.name, masked)}</span>
      <span className="text-[11px] text-muted">{c.teams.join(' · ')}</span>
      <span className="tnum ml-auto text-[11px] text-muted">
        {coordLabel(c.before)}
        <span className="mx-1 text-faint">→</span>
        <span className="font-bold text-ink">{coordLabel(c.after)}</span>
      </span>
    </li>
  )
}

/* A-6 재통보 명단. **변경이 있을 때만 뜬다** — 아무 일도 없으면 화면이 그대로다.
   좁은 사이드바가 아니라 본문에 두는 이유는 이 표가 그대로 메일 문안이 되기 때문이다. */
export function NotifyPanel({ result, diff, baselineAt, stuck, links, masked, onNotified }: Props) {
  const [openIv, setOpenIv] = useState(false)
  const ivCount = diff.interviewers.reduce((n, x) => n + x.items.length, 0)

  return (
    <section className="portal-panel overflow-hidden" data-notify-panel aria-label="재통보 명단">
      <div className="flex flex-wrap items-center gap-2 border-b border-warning bg-warning-soft px-4 py-3">
        <span
          aria-hidden="true"
          className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-warning text-[11px] leading-none font-bold text-white"
        >
          !
        </span>
        <h2 className="text-[13px] font-bold text-warning">
          변경 결과<span className="sr-only">, 확인이 필요합니다</span>
        </h2>
        {/* 이 한 줄이 요구서 KPI "재작업 횟수 — 변경당 재편성 최소화" 다 */}
        <span data-notify-headline className="text-[13px]">
          <b className="tnum text-crimson">{diff.total}명 중 {diff.applicants.length}명만</b>
          <span className="text-muted"> 재통보 · {diff.same}명 그대로</span>
        </span>
        <span className="ml-auto text-[10px] text-muted">기준 {baselineAt.slice(5, 16).replace('T', ' ')} 통보본</span>
      </div>

      {stuck.length > 0 && (
        <div className="border-b border-warning bg-warning-soft px-4 py-2 text-[11px] text-warning">
          <b className="text-ink">불가로 등록했는데 옮길 자리를 못 찾은 면접 {stuck.length}건</b>:{' '}
          {stuck.slice(0, 3).map(p => nameOf(p.app.name, masked)).join(', ')}
          {stuck.length > 3 && ` 외 ${stuck.length - 3}명`}. 면접 일자를 늘리거나 불가 설정을 해제하면 배정할 수 있습니다.
        </div>
      )}

      <div className="px-4 py-3">
        <div className="mb-1 flex items-center gap-2">
          <span className="text-[11px] font-bold">지원자에게 다시 알릴 것 {diff.applicants.length}명</span>
          {diff.applicants.length > 0 && (
            <button
              className="ml-auto text-[10px] text-muted underline decoration-dotted"
              onClick={() => exportNotice('지원자', result, diff, links, masked)}
            >
              CSV
            </button>
          )}
        </div>
        {diff.applicants.length === 0 ? (
          <p className="text-[11px] text-muted">없습니다. 시간이 바뀐 사람이 없으므로 지원자 연락은 필요 없습니다.</p>
        ) : (
          <ul data-notify-applicants className="max-h-56 overflow-y-auto">
            {diff.applicants.map(c => <Row key={c.id} c={c} masked={masked} />)}
          </ul>
        )}
      </div>

      <div className="border-t border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            className="text-[11px] font-bold"
            aria-expanded={openIv}
            onClick={() => setOpenIv(v => !v)}
          >
            면접관에게 알릴 것 {diff.interviewers.length}명 · {ivCount}건 {openIv ? '▲' : '▼'}
          </button>
          {ivCount > 0 && (
            <button
              className="ml-auto text-[10px] text-muted underline decoration-dotted"
              onClick={() => exportNotice('면접관', result, diff, links, masked)}
            >
              CSV
            </button>
          )}
        </div>
        {/* 시간이 그대로면 지원자는 몰라도 된다 — 불필요한 연락을 줄이려고 명단을 나눴다 */}
        <p className="mt-1 text-[10px] text-muted">
          면접관만 바뀌고 시간이 그대로인 건은 지원자 명단에 넣지 않습니다.
        </p>
        {openIv && (
          <ul className="mt-2 max-h-56 space-y-2 overflow-y-auto">
            {diff.interviewers.map(iv => (
              <li key={iv.name}>
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline">{nameOf(iv.name, masked)}</Badge>
                  <span className="text-[10px] text-muted">{iv.items.length}건</span>
                </div>
                <ul className="mt-0.5 pl-1">
                  {iv.items.map(c => <Row key={`${iv.name}-${c.id}`} c={c} masked={masked} />)}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-line bg-surface px-4 py-2">
        <span className="text-[10px] text-muted">
          연락을 마친 뒤 기준을 옮기면 다음 변경부터 다시 셉니다.
        </span>
        <Button size="sm" variant="outline" className="ml-auto" onClick={onNotified}>
          재통보 완료
        </Button>
      </div>
    </section>
  )
}
