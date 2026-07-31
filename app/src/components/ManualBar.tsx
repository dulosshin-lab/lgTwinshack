import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { useManual } from '@/lib/useManual'
import { exportMoves } from '@/lib/csv'

type M = ReturnType<typeof useManual>

/* 수동 이동(FR-19) · 버전 저장(FR-20) 조작대.
   재배정은 전체의 5% 미만이므로 상시 펼쳐두지 않고 접어둔다. */
export function ManualBar({ m, movedNames }: { m: M; movedNames: string[] }) {
  const [openVer, setOpenVer] = useState(false)
  const [label, setLabel] = useState('')

  return (
    <div className="portal-panel overflow-hidden" data-tour="manual">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <span className="text-[12px] font-bold">수동 재배치</span>

        {m.edited ? (
          <span className="ml-auto flex items-center gap-2">
            <span className="rounded-full bg-crimson-soft px-2 py-1 text-[10px] font-bold text-crimson">
              {movedNames.length}명 이동
            </span>
            <Button size="sm" variant="outline" onClick={m.revert}>
              자동 편성으로 되돌리기
            </Button>
          </span>
        ) : (
          <span className="ml-auto text-[11px] text-muted">자동 편성 그대로</span>
        )}

        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setOpenVer(v => !v)
            if (!openVer) void m.loadVersions()
          }}
        >
          버전 {openVer ? '닫기' : `(${m.versions.length || '…'})`}
        </Button>
      </div>

      {movedNames.length > 0 && (
        <div className="portal-copy border-t border-line px-4 py-2 text-[11px]">
          <span className="text-muted">이동: </span>
          {movedNames.join(', ')}
          <span className="ml-1 text-[10px] text-muted">— 통보한 지원자면 재통보가 필요하다</span>
        </div>
      )}

      {m.reject && (
        <div className="border-t border-error bg-error-soft px-4 py-3 text-[11px] text-error">
          <b>이동할 수 없다.</b>
          <ul className="mt-0.5 list-inside list-disc">
            {m.reject.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
          <button className="mt-1 underline decoration-dotted" onClick={m.clearMsg}>
            닫기
          </button>
        </div>
      )}

      {m.warn && (
        <div className="border-t border-warning bg-warning-soft px-4 py-3 text-[11px] text-warning">
          <b className="text-ink">이동했다. 다만</b> {m.warn.join(' · ')}
          <button className="ml-2 underline decoration-dotted" onClick={m.clearMsg}>
            닫기
          </button>
        </div>
      )}

      {openVer && (
        <div className="border-t border-line px-4 py-3">
          <div className="flex items-center gap-1.5">
            <Input
              className="text-[11px]"
              placeholder="버전 이름 (예: 1차 통보본)"
              value={label}
              onChange={e => setLabel(e.target.value)}
            />
            <Button
              size="sm"
              disabled={!label.trim() || m.busy}
              onClick={async () => {
                await m.save(label.trim())
                setLabel('')
              }}
            >
              현재 배치 저장
            </Button>
          </div>

          {/* 이동 로그 — 버전(그때의 배치)과 별개로 "무엇을 건드렸나"를 남긴다 */}
          <div className="mt-2.5 border-t border-line pt-2">
            <div className="mb-1 flex items-center gap-2">
              <span className="text-[10px] font-semibold tracking-wider text-muted uppercase">
                이동 로그 {m.moves.length}건
              </span>
              {m.moves.length > 0 && (
                <span className="ml-auto flex items-center gap-2">
                  <button
                    className="text-[10px] text-muted underline decoration-dotted"
                    onClick={() => exportMoves(m.moves)}
                  >
                    CSV
                  </button>
                  <button
                    className="text-[10px] text-muted underline decoration-dotted"
                    onClick={() => void m.clearMoves()}
                  >
                    비우기
                  </button>
                </span>
              )}
            </div>
            {m.moves.length === 0 ? (
              <p className="text-[10px] text-muted">아직 옮긴 기록이 없다.</p>
            ) : (
              <ul className="max-h-40 space-y-0.5 overflow-y-auto">
                {m.moves.map(x => (
                  <li key={x.id} className="tnum flex items-baseline gap-2 text-[10px]">
                    <span className="text-muted">{x.created_at.slice(5, 16)}</span>
                    <span className="font-semibold">{x.name}</span>
                    <span className="text-muted">
                      {x.from_day + 1}일 {x.from_slot + 1}세션 {x.from_room + 1}조 →{' '}
                      <span className="text-ink">
                        {x.to_day + 1}일 {x.to_slot + 1}세션 {x.to_room + 1}조
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {m.versions.length === 0 ? (
            <p className="mt-2 text-[10px] text-muted">저장된 버전이 없다.</p>
          ) : (
            <ul className="mt-1.5 space-y-1">
              {m.versions.map(v => (
                <li key={v.id} className="flex items-center gap-2 text-[11px]">
                  <span className="font-semibold">{v.label}</span>
                  <span className="tnum text-[10px] text-muted">
                    {v.created_at} · {v.n}명
                  </span>
                  <span className="ml-auto flex gap-1">
                    <Button size="sm" variant="outline" disabled={m.busy} onClick={() => void m.restore(v.id)}>
                      복원
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className={cn('text-muted')}
                      disabled={m.busy}
                      onClick={() => void m.remove(v.id)}
                    >
                      삭제
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
