import type { Placed, Result } from '@/core/schedule'
import { AdminScheduleBoard } from '@/components/AdminScheduleBoard'
import { Badge } from '@/components/ui/badge'
import type { WebexLinks } from '@/lib/webex'

interface AdminViewProps {
  readonly result: Result
  readonly links: WebexLinks
  readonly masked: boolean
  /** 확정 통보분 — 자물쇠를 그리고 드래그를 막는다 (A-1) */
  readonly locked?: ReadonlySet<number>
  readonly onMove?: (mover: Placed, to: { day: number; slot: number; room: number }) => void
  readonly hintsFor?: (mover: Placed) => Set<string>
}

export function AdminView({ result, links, masked, locked, onMove, hintsFor }: AdminViewProps) {
  return (
    <div className="min-w-0">
      <section>
        <div className="mb-0 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="portal-section-title">전체 면접 일정</h2>
          </div>
          <Badge variant="outline">카드 선택 · 드래그 이동</Badge>
        </div>
        <AdminScheduleBoard
          result={result}
          links={links}
          masked={masked}
          locked={locked}
          onMove={onMove}
          hintsFor={hintsFor}
        />
      </section>
    </div>
  )
}
