import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { RouteKey } from '@/lib/route'
import { TOURS, markSeen, resetSeen, seen, type TourStep } from '@/lib/tour'

/* 화면 안내.

     idle  아무것도 안 뜬다
     intro 진입 안내 — 이 화면이 무엇인가 (한 화면당 한 번, 「안내」로 다시 부름)
     steps 순서 안내 — 실제 UI 를 하나씩 가리킨다

   대상을 못 찾으면 그 단계를 건너뛴다. 데이터가 없을 때만 나타나는 영역(재통보 명단 등)이
   있어서, 없는 것을 가리키며 멈추면 안내가 아니라 고장이 된다. */
type Mode = 'idle' | 'intro' | 'steps'

const BUBBLE_W = 340
const PAD = 12
/* 말풍선 높이는 글 길이에 따라 다르다 — 재기 전 첫 렌더에만 쓰는 어림값이다.
   예전에는 이 값(220)을 어림한 채로 자리를 정하고 **끝냈다**. 그래서 긴 안내문이나
   화면만큼 긴 대상(포털 3단계 현황 패널) 앞에서 말풍선 아래가 창 밖으로 잘렸다. */
const EST_H = 240

export function useTour(route: RouteKey) {
  const [mode, setMode] = useState<Mode>('idle')
  const [i, setI] = useState(0)
  const page = TOURS[route]

  /* 화면을 바꾸면 그 화면의 안내를 아직 안 봤을 때만 띄운다.
     라우트가 바뀌자마자 띄우면 이전 화면이 남은 채로 겹쳐 보여서 한 박자 늦춘다. */
  useEffect(() => {
    setMode('idle')
    setI(0)
    if (seen(route)) return
    const t = setTimeout(() => setMode('intro'), 450)
    return () => clearTimeout(t)
  }, [route])

  const close = useCallback(() => {
    markSeen(route)
    setMode('idle')
    setI(0)
  }, [route])

  const open = useCallback(() => {
    resetSeen(route)
    setI(0)
    setMode('intro')
  }, [route])

  const startSteps = useCallback(() => {
    markSeen(route)
    setI(0)
    setMode(page.steps.length ? 'steps' : 'idle')
  }, [page.steps.length, route])

  const next = useCallback(() => {
    setI(v => {
      if (v + 1 >= page.steps.length) {
        setMode('idle')
        return 0
      }
      return v + 1
    })
  }, [page.steps.length])

  const prev = useCallback(() => setI(v => Math.max(0, v - 1)), [])

  return { route, page, mode, i, open, close, startSteps, next, prev }
}

export type TourCtl = ReturnType<typeof useTour>

// ---------- 진입 안내 ----------

function Intro({ ctl }: { ctl: TourCtl }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current?.focus(), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') ctl.close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ctl])

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" data-tour-intro>
      <div className="absolute inset-0 bg-ink/45" onClick={ctl.close} aria-hidden="true" />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-intro-title"
        className="portal-panel relative w-full max-w-[520px] overflow-hidden bg-white shadow-xl outline-none"
      >
        <div className="border-b border-line px-5 py-4">
          <div className="text-[11px] font-bold tracking-wider text-crimson uppercase">화면 안내</div>
          <h2 id="tour-intro-title" className="mt-1 text-[18px] font-bold tracking-[-0.02em]">
            {ctl.page.title}
          </h2>
        </div>
        <div className="px-5 py-4">
          <p className="portal-copy text-[11px] leading-relaxed text-muted">{ctl.page.lead}</p>
          <ul className="mt-3 space-y-1.5 border-t border-line pt-3">
            {ctl.page.points.map(p => (
              <li key={p} className="portal-copy flex gap-2 text-[11px] leading-relaxed">
                <span className="mt-[3px] shrink-0 text-crimson">✓</span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-5 py-3">
          <span className="text-[11px] text-muted">
            {ctl.page.steps.length}단계를 순서대로 짚어 드립니다 · 상단 「안내」로 다시 볼 수 있습니다
          </span>
          <span className="ml-auto flex gap-2">
            <Button size="sm" variant="outline" onClick={ctl.close} data-tour-skip>
              닫기
            </Button>
            <Button size="sm" onClick={ctl.startSteps} data-tour-start>
              둘러보기
              <ArrowRight aria-hidden="true" size={15} />
            </Button>
          </span>
        </div>
      </div>
    </div>
  )
}

// ---------- 순서 안내 (화살표 말풍선) ----------

interface Box { top: number; left: number; width: number; height: number }

function boxOf(el: Element): Box {
  const r = el.getBoundingClientRect()
  return { top: r.top, left: r.left, width: r.width, height: r.height }
}

type Place = 'top' | 'bottom' | 'left' | 'right'

/** 말풍선을 대상의 어느 쪽에 둘까 — 요청한 쪽 → 반대쪽 → 옆 순으로 **실제 높이로** 따진다 */
function placeOf(step: TourStep, b: Box, h: number): Place {
  const want: Place = step.place ?? 'bottom'
  const vw = window.innerWidth
  const vh = window.innerHeight
  const fits: Record<Place, boolean> = {
    right: b.left + b.width + BUBBLE_W + PAD * 2 <= vw,
    left: b.left - BUBBLE_W - PAD * 2 >= 0,
    bottom: b.top + b.height + h + PAD * 2 <= vh,
    top: b.top - h - PAD * 2 >= 0,
  }
  if (fits[want]) return want
  const opposite: Record<Place, Place> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }
  if (fits[opposite[want]]) return opposite[want]
  /* 위아래가 다 모자라면 옆으로 돌린다 — 대상이 화면만큼 긴 패널일 때가 이 경우다.
     넷 다 안 되면(대상이 화면을 꽉 채우면) 요청한 쪽에 두고 아래 clamp 가 창 안으로 끌어당긴다.
     겹치더라도 **잘려서 안 보이는 것보다 낫다**. */
  const sideways: readonly Place[] = want === 'top' || want === 'bottom' ? ['right', 'left'] : ['bottom', 'top']
  return sideways.find(p => fits[p]) ?? want
}

/** 창 안으로 끌어당긴 최종 좌표. 어떤 경우에도 네 변이 창 밖으로 나가지 않는다 */
function bubbleAt(place: Place, b: Box, h: number) {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const clampX = (x: number) => Math.max(PAD, Math.min(x, vw - BUBBLE_W - PAD))
  const clampY = (y: number) => Math.max(PAD, Math.min(y, vh - h - PAD))
  const midX = clampX(b.left + b.width / 2 - BUBBLE_W / 2)
  const midY = clampY(b.top + b.height / 2 - h / 2)
  switch (place) {
    case 'top':
      return { top: clampY(b.top - h - PAD), left: midX }
    case 'left':
      return { top: midY, left: clampX(b.left - BUBBLE_W - PAD) }
    case 'right':
      return { top: midY, left: clampX(b.left + b.width + PAD) }
    default:
      return { top: clampY(b.top + b.height + PAD), left: midX }
  }
}

/** 말풍선에서 대상을 가리키는 삼각형. 끌어당겨진 뒤 대상이 말풍선 변 밖으로 벗어났으면
 *  아예 그리지 않는다 — 엉뚱한 곳을 가리키는 화살표는 없느니만 못하다. */
function arrowStyle(place: Place, b: Box, at: { top: number; left: number }, h: number): React.CSSProperties | null {
  const size = 10
  const base: React.CSSProperties = {
    position: 'absolute',
    width: size,
    height: size,
    background: '#fff',
    borderLeft: '1px solid var(--color-line)',
    borderTop: '1px solid var(--color-line)',
  }
  const inside = (v: number, span: number) => v >= 18 && v <= span - 18
  if (place === 'top' || place === 'bottom') {
    const x = b.left + b.width / 2 - at.left
    if (!inside(x, BUBBLE_W)) return null
    return place === 'top'
      ? { ...base, bottom: -size / 2, left: x - size / 2, transform: 'rotate(225deg)' }
      : { ...base, top: -size / 2, left: x - size / 2, transform: 'rotate(45deg)' }
  }
  const y = b.top + b.height / 2 - at.top
  if (!inside(y, h)) return null
  return place === 'left'
    ? { ...base, right: -size / 2, top: y - size / 2, transform: 'rotate(135deg)' }
    : { ...base, left: -size / 2, top: y - size / 2, transform: 'rotate(-45deg)' }
}

function Steps({ ctl }: { ctl: TourCtl }) {
  const steps = ctl.page.steps
  const step = steps[ctl.i]
  const [box, setBox] = useState<Box | null>(null)
  const [h, setH] = useState(EST_H)
  const ref = useRef<HTMLDivElement>(null)

  /* 대상을 찾아 위치를 잰다. 스크롤이 끝난 뒤 한 번 더 재야 자리가 맞는다 */
  useLayoutEffect(() => {
    if (!step) return
    const el = document.querySelector(step.target)
    if (!el) { ctl.next(); return }

    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    const measure = () => setBox(boxOf(el))
    measure()
    const t1 = setTimeout(measure, 220)
    const t2 = setTimeout(measure, 520)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctl.i, step?.target])

  /* 말풍선의 **실제 높이**를 잰다. 글이 길어지면(포털 3단계처럼) 어림값과 60px 넘게 벌어지고,
     그 차이가 그대로 창 밖으로 밀려나는 양이 된다. 내용이 바뀌면 ResizeObserver 가 다시 잰다. */
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setH(prev => (prev === el.offsetHeight ? prev : el.offsetHeight))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ctl.i, box !== null])

  useEffect(() => ref.current?.focus(), [ctl.i, box !== null])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') ctl.close()
      else if (e.key === 'ArrowRight' || e.key === 'Enter') ctl.next()
      else if (e.key === 'ArrowLeft') ctl.prev()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ctl])

  if (!step || !box) return null
  const place = placeOf(step, box, h)
  const at = bubbleAt(place, box, h)
  const arrow = arrowStyle(place, box, at, h)
  const last = ctl.i === steps.length - 1

  return (
    <div className="fixed inset-0 z-[70]" data-tour-steps>
      {/* 바깥을 눌러도 닫힌다. 구멍 자체는 pointer-events 를 비워 뒤 화면이 그대로 보이게 둔다 */}
      <div className="absolute inset-0" onClick={ctl.close} aria-hidden="true" />
      <div
        aria-hidden="true"
        data-tour-ring
        className="pointer-events-none absolute rounded-lg transition-[top,left,width,height] duration-200"
        style={{
          top: box.top - 4,
          left: box.left - 4,
          width: box.width + 8,
          height: box.height + 8,
          /* 테두리는 outline 으로 그린다 — ring-* 은 box-shadow 라서 아래 암전과 서로 덮어쓴다 */
          outline: '2px solid var(--color-crimson)',
          boxShadow: '0 0 0 9999px rgba(26,26,26,0.55)',
        }}
      />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-step-title"
        data-tour-bubble
        className="portal-panel absolute flex flex-col bg-white shadow-xl outline-none"
        /* maxHeight — 창이 아주 낮을 때(노트북 세로 분할) 말풍선이 스스로 줄고 본문만 안에서 넘긴다.
           넘김은 본문(p)이 진다 — 말풍선에 걸면 밖으로 내민 화살표가 함께 잘린다 */
        style={{ ...at, width: BUBBLE_W, maxHeight: `calc(100dvh - ${PAD * 2}px)` }}
      >
        {arrow && <span aria-hidden="true" style={arrow} />}
        <div className="flex shrink-0 items-start gap-2 px-4 pt-3">
          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-crimson text-[11px] font-bold text-white">
            {ctl.i + 1}
          </span>
          <h2 id="tour-step-title" className="min-w-0 flex-1 text-[13px] font-bold tracking-[-0.01em]">
            {step.title}
          </h2>
          <button
            onClick={ctl.close}
            aria-label="안내 닫기"
            className="-mt-1 -mr-1 flex size-7 shrink-0 items-center justify-center rounded-sm text-muted hover:bg-surface hover:text-ink"
          >
            <X aria-hidden="true" size={15} />
          </button>
        </div>
        <p className="portal-copy min-h-0 overflow-y-auto px-4 pt-2 pb-3 text-[11px] leading-relaxed text-muted">
          {step.body}
        </p>
        <div className="flex shrink-0 items-center gap-2 border-t border-line bg-surface px-4 py-2">
          <span className="tnum text-[11px] font-bold text-muted">
            {ctl.i + 1} / {steps.length}
          </span>
          <span className="ml-auto flex gap-1.5">
            <Button size="sm" variant="outline" onClick={ctl.prev} disabled={ctl.i === 0}>
              이전
            </Button>
            <Button size="sm" onClick={ctl.next} data-tour-next>
              {last ? '마침' : '다음'}
            </Button>
          </span>
        </div>
      </div>
    </div>
  )
}

export function Tour({ ctl }: { ctl: TourCtl }) {
  if (ctl.mode === 'intro') return <Intro ctl={ctl} />
  if (ctl.mode === 'steps') return <Steps ctl={ctl} />
  return null
}

/** 상단의 「안내」 버튼 — 한 번 닫아도 다시 볼 수 있어야 한다 */
export function TourButton({ ctl, className }: { ctl: TourCtl; className?: string }) {
  return (
    <button
      onClick={ctl.open}
      data-tour-open
      aria-label="이 화면 사용법 안내"
      className={cn(
        'flex min-h-10 items-center gap-1.5 rounded-md border border-line bg-white px-3 text-[11px] font-bold text-muted',
        'transition-colors hover:border-line-strong hover:text-ink',
        className
      )}
    >
      <span aria-hidden="true" className="flex size-4 items-center justify-center rounded-full bg-crimson text-[10px] font-bold text-white">
        ?
      </span>
      안내
    </button>
  )
}
