import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import type { Placed, Result } from '@/core/schedule'
import { MeetingWorkspace } from '@/components/MeetingWorkspace'
import { Button } from '@/components/ui/button'
import type { WebexLinks } from '@/lib/webex'

interface MeetingDrawerProps {
  readonly placed: Placed
  readonly result: Result
  readonly links: WebexLinks
  readonly masked: boolean
  readonly onClose: () => void
}

export function MeetingDrawer({ placed, result, links, masked, onClose }: MeetingDrawerProps) {
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    panel.current?.focus()
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-label="면접 상세 닫기"
        className="fixed inset-0 z-40 cursor-default bg-ink/30"
        onClick={onClose}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="meeting-drawer-title"
        tabIndex={-1}
        className="fixed top-0 right-0 z-50 flex h-full w-[680px] max-w-[96vw] flex-col border-l border-line bg-canvas shadow-[-20px_0_50px_rgb(15_23_42_/_0.18)] outline-none"
      >
        <div className="flex min-h-16 items-center justify-between border-b border-line bg-white px-4">
          <div>
            <h2 id="meeting-drawer-title" className="text-[16px] font-bold">
              면접 상세
            </h2>
            <p className="text-[11px] text-muted">지원자 정보, 질문 초안, 면접 노트</p>
          </div>
          <Button variant="ghost" size="sm" aria-label="닫기" onClick={onClose}>
            <X aria-hidden="true" size={18} />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <MeetingWorkspace placed={placed} result={result} links={links} masked={masked} />
        </div>
      </div>
    </>
  )
}
