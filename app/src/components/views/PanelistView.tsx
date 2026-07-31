import { useMemo } from 'react'
import type { Block, Result } from '@/core/schedule'
import { Badge } from '@/components/ui/badge'
import { nameOf } from '@/lib/mask'
import { isPlaceholder, linkOf, type WebexLinks } from '@/lib/webex'

interface Props {
  result: Result
  blocks: Block[]
  links: WebexLinks
  masked: boolean
}

/* 면접위원 1인 기준 일정. 교대(rotateEvery)는 아직 제약이 아니라 표시용이므로
   연속 세션 수를 그대로 보여주고 판단은 사람에게 맡긴다 (A-06 미확정). */
export function PanelistView({ result, blocks, links, masked }: Props) {
  const byPanelist = useMemo(() => {
    const m = new Map<string, { team: string; blocks: Block[]; count: number }>()
    blocks.forEach(b => {
      const ivs = new Set(b.apps.flatMap(p => p.interviewers))
      ivs.forEach(iv => {
        const e = m.get(iv) ?? { team: b.team, blocks: [], count: 0 }
        e.blocks.push(b)
        e.count += b.apps.filter(p => p.interviewers.includes(iv)).length
        m.set(iv, e)
      })
    })
    return [...m.entries()].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
  }, [blocks])

  const longest = Math.max(0, ...blocks.map(b => b.slotTo - b.slotFrom + 1))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-x-4 gap-y-1 border border-line bg-white px-3 py-2 text-[11px]">
        <span>
          <span className="text-muted">면접위원 </span>
          <span className="tnum font-semibold">{byPanelist.length}</span>명
        </span>
        <span>
          <span className="text-muted">최장 연속 </span>
          <span className="tnum">{longest}</span>세션
        </span>
        <span className="text-muted">
          교대 주기 {result.cfg.rotateEvery}세션은 표시용입니다 — 제약으로 강제되지 않습니다 (A-06)
        </span>
      </div>

      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {byPanelist.map(([iv, info]) => (
          <div key={iv} className="border border-line bg-white">
            <div className="flex items-baseline gap-2 border-b border-line px-2.5 py-1.5">
              <span className="text-[12px] font-semibold">{nameOf(iv, masked)}</span>
              <span className="text-[10px] text-muted">{info.team}</span>
              <span className="tnum ml-auto text-[11px]">{info.count}명</span>
            </div>
            <div className="divide-y divide-line">
              {info.blocks.map((b, i) => {
                const n = b.slotTo - b.slotFrom + 1
                return (
                  <div key={i} className="flex items-baseline gap-2 px-2.5 py-1 text-[11px]">
                    <span className="tnum w-16 shrink-0 text-muted">{result.dates[b.day]?.label}</span>
                    <span className="tnum w-7 shrink-0">{b.room + 1}조</span>
                    <span className="tnum shrink-0">
                      {result.times[b.slotFrom]?.label.split('–')[0]}–{result.times[b.slotTo]?.label.split('–')[1]}
                    </span>
                    <span className="tnum shrink-0 text-muted">{n}세션</span>
                    {n > result.cfg.rotateEvery && (
                      <Badge variant="soft" className="shrink-0">
                        교대 권장
                      </Badge>
                    )}
                    <a
                      href={linkOf(links, b.room)}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-auto shrink-0 text-crimson underline underline-offset-2"
                    >
                      입장{isPlaceholder(links, b.room) && ' (샘플)'}
                    </a>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
