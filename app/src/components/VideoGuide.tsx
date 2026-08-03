import { useEffect, useRef } from 'react'
import { ExternalLink, Play, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { embedUrl, watchUrl, type VideoGuideItem } from '@/lib/video'

/* 영상 안내 — 담당자가 촬영한 사용법 영상을 상단 「안내」 옆에서 바로 튼다.

   글 안내(Tour)는 화면을 짚어 주고, 영상은 흐름을 통째로 보여 준다. 둘은 대신하지 못해서
   버튼을 나란히 둔다. 어느 화면에 어떤 영상이 붙는지는 `lib/video.ts` 한 곳에만 적는다.

   ⚠ 이 앱은 "지원자 정보가 브라우저 밖으로 나가지 않는다" 를 약속한다. 영상만은 YouTube 에서
   받아 오므로 **누르기 전에는 아무것도 연결하지 않는다** — iframe 을 열렸을 때만 만든다.
   페이지를 열어 두기만 한 담당자는 YouTube 에 흔적을 남기지 않는다.
   쿠키를 덜 심는 nocookie 도메인을 쓰고, 사내망에서 YouTube 가 막혀 있을 때를 위해
   원본 주소도 함께 띄운다. */

/** 상단 「안내」 옆 버튼 — 생김새를 TourButton 과 맞춘다. 둘이 한 쌍으로 읽혀야 한다 */
export function VideoGuideButton({ onOpen, className }: { onOpen: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-video-guide-open
      aria-label="사용법 영상 보기"
      className={cn(
        'flex min-h-10 items-center gap-1.5 rounded-md border border-line bg-white px-3 text-[11px] font-bold text-muted',
        'transition-colors hover:border-line-strong hover:text-ink',
        className
      )}
    >
      <span aria-hidden="true" className="flex size-4 items-center justify-center rounded-full bg-crimson text-white">
        <Play size={9} fill="currentColor" strokeWidth={0} className="ml-px" />
      </span>
      영상 안내
    </button>
  )
}

export function VideoGuide({ video, onClose }: { video: VideoGuideItem; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current?.focus(), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" data-video-guide>
      <div className="absolute inset-0 bg-ink/45" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="video-guide-title"
        className="portal-panel relative w-full max-w-[880px] overflow-hidden bg-white shadow-xl outline-none"
      >
        <div className="flex items-start gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <div className="text-[11px] font-bold tracking-wider text-crimson uppercase">영상 안내</div>
            <h2 id="video-guide-title" className="mt-1 text-[18px] font-bold tracking-[-0.02em]">
              {video.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-video-guide-close
            aria-label="영상 닫기"
            className="ml-auto flex size-8 shrink-0 items-center justify-center rounded-md border border-line text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            <X aria-hidden="true" size={15} />
          </button>
        </div>

        {/* 16:9 — 어느 창 폭에서도 검은 띠 없이 꽉 찬다 */}
        <div className="aspect-video w-full bg-ink">
          <iframe
            src={embedUrl(video.id)}
            title={`${video.title} 영상`}
            className="size-full"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-5 py-3">
          <span className="portal-copy text-[11px] leading-relaxed text-muted">
            이 영상만 YouTube 에서 불러옵니다. 지원자 정보는 나가지 않습니다.
          </span>
          <span className="ml-auto flex gap-2">
            {/* 버튼이 아니라 링크다 — 사내망에서 embed 가 막히면 이 길로 나간다.
                Button 은 <button> 이라 감쌀 수 없어 생김새만 맞춘다 */}
            <a
              href={watchUrl(video.id)}
              target="_blank"
              rel="noreferrer noopener"
              data-video-guide-external
              className={cn(
                'inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-3 text-[11px] font-bold',
                'border border-line bg-white text-ink transition-colors hover:border-line-strong hover:bg-surface'
              )}
            >
              YouTube 에서 열기
              <ExternalLink aria-hidden="true" size={14} />
            </a>
            <Button size="sm" onClick={onClose}>
              닫기
            </Button>
          </span>
        </div>
      </div>
    </div>
  )
}
