import { useState } from 'react'
import type { Validation } from '@/core/schedule'
import { HelpTip } from '@/components/ui/help-tip'
import { cn } from '@/lib/utils'

const RULES = [
  { key: 'r1', rank: '①', name: '학력 분리', kind: '하드', why: '시간축에서 학사·석사·박사를 섞지 않습니다' },
  { key: 'r2', rank: '②', name: '면접관 중복', kind: '하드', why: '같은 팀·같은 면접관은 같은 시간대에 둘 이상 배정되지 않습니다' },
  { key: 'r3', rank: '③', name: '동일 팀 연속', kind: '소프트', why: 'Webex 입·퇴장 횟수를 줄입니다 (비용 30)' },
  { key: 'r4', rank: '④', name: '첫 타임 회피', kind: '소프트', why: '오전·오후 첫 타임은 수요가 적은 조부터 채웁니다 (비용 22)' },
] as const

/* 표를 스크롤해도 네 장이 따라온다.
   드래그로 한 사람을 옮기는 순간 ③ 동일 팀 연속과 ④ 첫 타임 회피의 숫자가 바뀌는데,
   그 숫자가 화면 밖에 있으면 담당자는 무엇을 대가로 옮겼는지 모른 채 옮기게 된다.
   헤더가 sticky top-0(실측 75px)이므로 그 바로 아래에 자리를 잡고,
   바탕을 캔버스 색으로 깔아 카드 사이 틈으로 표가 비쳐 보이지 않게 한다. */
export function ConstraintCards({ validation }: { validation: Validation }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <section data-tour="constraints"
      data-admin-conditions
      aria-label="편성 조건 검증"
      className="sticky top-[76px] z-30 grid grid-cols-2 gap-2 bg-canvas py-2 xl:grid-cols-4"
    >
      {RULES.map(r => {
        const list = validation[r.key]
        const hard = r.kind === '하드'
        const bad = list.length > 0
        const isOpen = open === r.key
        return (
          <article key={r.key} className={cn('portal-panel overflow-hidden', bad && hard && 'border-error')}>
            <div className="flex min-h-20 flex-col justify-center gap-0 px-3 py-1 sm:min-h-14 sm:flex-row sm:items-center sm:gap-2">
              <div className="w-full min-w-0 flex-1">
                <span className="flex items-center text-[11px] font-bold text-muted">
                  {r.rank} {r.name}
                  <HelpTip id={`rule-${r.key}`} label={`${r.rank} ${r.name}`}>{r.why}</HelpTip>
                </span>
              </div>
              <div className="flex w-full items-center justify-between sm:w-auto sm:justify-start sm:gap-2">
                <div className="flex items-end gap-1">
                  <span
                    className={cn(
                      'tnum text-[18px] leading-none font-bold',
                      bad && hard ? 'text-error' : 'text-ink'
                    )}
                  >
                    {list.length}
                  </span>
                  <span className="text-[11px] text-muted">건</span>
                </div>
                {bad && (
                  <button
                    type="button"
                    className="min-h-10 shrink-0 rounded-md px-2 text-[11px] font-bold text-crimson hover:bg-crimson-soft"
                    onClick={() => setOpen(isOpen ? null : r.key)}
                    aria-expanded={isOpen}
                  >
                    {isOpen ? '접기' : '상세'}
                  </button>
                )}
              </div>
            </div>
            {isOpen && (
              <ul className="max-h-40 overflow-y-auto border-t border-line bg-surface px-4 py-2 text-[10px] leading-relaxed text-muted">
                {list.map((v, i) => (
                  <li key={i}>· {v.detail}</li>
                ))}
              </ul>
            )}
          </article>
        )
      })}
    </section>
  )
}
