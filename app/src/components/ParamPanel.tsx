import type { Cfg, MinDays } from '@/core/schedule'
import { Input, Select } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { HelpTip } from '@/components/ui/help-tip'
import { cn } from '@/lib/utils'
import { placeholderLink } from '@/lib/webex'

interface Props {
  cfg: Cfg
  set: (patch: Partial<Cfg>) => void
  min: MinDays
  rooms: number
  links: Record<number, string>
  onLink: (room: number, url: string) => void
  onReset: () => void
}

/* 스크롤 없이 한눈에 — 행 높이를 32px 로 줄이고, 자주 안 만지는 것(제약·Webex)은 접는다.
   접힌 요약줄에 현재 값이 보이므로 "지금 어떤 상태인가" 는 펼치지 않아도 안다. */

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  const helpId = `setting-${label.replaceAll(' ', '-')}`
  return (
    <div className="grid min-h-7 grid-cols-[1fr_auto] items-center gap-2">
      <div className="flex min-w-0 items-center">
        <span className="portal-copy text-[11px] font-medium">{label}</span>
        {hint && <HelpTip id={helpId} label={label}>{hint}</HelpTip>}
      </div>
      <div className="w-28 max-w-full justify-self-end">{children}</div>
    </div>
  )
}

function Section({
  title,
  hint,
  action,
  className,
  children,
  ...rest
}: {
  title: string
  hint?: string
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <section {...rest} className={cn('rounded-lg border border-line bg-white p-2.5', className)}>
      <div className="mb-1 flex items-center text-[12px] font-bold text-ink">
        {title}
        {hint && <HelpTip id={`section-${title}`} label={title}>{hint}</HelpTip>}
        {action && <span className="ml-auto">{action}</span>}
      </div>
      {children}
    </section>
  )
}

/** 접히는 묶음 — 요약줄에 현재 상태를 보여준다 */
function Fold({
  title,
  summary,
  children,
  ...rest
}: { title: string; summary: string; children: React.ReactNode } & React.HTMLAttributes<HTMLDetailsElement>) {
  return (
    <details {...rest} className="group rounded-lg border border-line bg-white">
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-2 px-3 text-[12px] font-bold text-ink [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="text-[9px] text-muted transition-transform group-open:rotate-90">▶</span>
        {title}
        <span className="ml-auto min-w-0 truncate text-[10px] font-normal text-muted">{summary}</span>
      </summary>
      <div className="border-t border-line px-3 pb-2 pt-1">{children}</div>
    </details>
  )
}

const EDU_ORDER = ['학사', '석사', '박사'] as const
/* 자동 산출이 이 데이터에서 뽑는 값 — 학력별 모드로 들어갈 때의 출발점 */
const EDU_DEFAULT: Record<string, number> = { 학사: 3, 석사: 2, 박사: 1 }

/* 표 크기 — 하루에 몇 세션 × 몇 조로 운영하는가. 간사가 제일 먼저 정하는 값이고
   세션과 조를 따로 만지면 중간 상태(예: 1세션)를 거치므로 한 번에 바꾸는 프리셋을 둔다. */
const SIZES = [
  { key: 'current', label: '8×4', hint: '현행 운영', patch: { sessions: 8, amSessions: 4, rooms: 4 } },
  { key: 'wide', label: '10×6', hint: '조를 늘려 하루 소화량 확대', patch: { sessions: 10, amSessions: 5, rooms: 6 } },
  { key: 'full', label: '14×6', hint: '08:00~17:00 정원', patch: { sessions: 14, amSessions: 7, rooms: 6 } },
] as const satisfies readonly { key: string; label: string; hint: string; patch: Partial<Cfg> }[]

const FIRST_SLOT_LABEL: Record<Cfg['avoidFirstSlot'], string> = {
  off: '끄기',
  soft: 'soft',
  hard: 'hard',
}

export function ParamPanel({ cfg, set, min, rooms, links, onLink, onReset }: Props) {
  const perEdu = typeof cfg.rooms === 'object' ? (cfg.rooms as Record<string, number>) : {}
  const roomMode = cfg.rooms === 'auto' ? 'auto' : typeof cfg.rooms === 'object' ? 'edu' : String(cfg.rooms)
  const size = SIZES.find(
    s => s.patch.sessions === cfg.sessions && s.patch.amSessions === cfg.amSessions && s.patch.rooms === cfg.rooms,
  )
  const constraintSummary = [
    cfg.separateEdu ? `학력 분리(${cfg.eduBoundary === 'day' ? '날짜' : '세션'})` : '학력 분리 끔',
    cfg.checkInterviewer ? '중복 검사' : '중복 검사 끔',
    `첫 타임 ${FIRST_SLOT_LABEL[cfg.avoidFirstSlot]}`,
  ].join(' · ')

  return (
    <div className="grid min-w-0 gap-2">
      {/* 매일 만지는 것(일정·표 크기)은 카드 하나에 다 보인다 — 스크롤 없이 */}
      <Section
        title="일정"
        action={
          <button
            type="button"
            className="text-[10px] font-medium text-muted underline-offset-2 hover:text-crimson hover:underline"
            onClick={onReset}
          >
            기본값
          </button>
        }
      >
        <Row label="시작일">
          <Input className="h-7 px-2 text-[11px]" type="date" value={cfg.startDate} onChange={e => set({ startDate: e.target.value })} />
        </Row>
        {/* 이 값은 하한이다 — 실측: 물리적 하한 3일일 때 1·2·3 을 넣어도 전부 3일이 나오고,
            4·5·6 은 그대로 늘어난다. 자동 일수 +1 을 넣으면 재배정용 예비일이 생긴다. */}
        <Row
          label="최소 일수"
          hint={
            (min !== 0 ? `물리적 하한 ${min.days}일 (${min.team} ${min.requests}건 ÷ ${min.sessions}세션). ` : '') +
            '0 = 자동. 늘리는 것만 됩니다 — 자동 일수 +1 을 넣으면 재배정용 예비일이 생깁니다.'
          }
        >
          <div className="flex gap-1">
            <Input
              className="h-7 px-2 text-[12px]"
              type="number"
              min={0}
              value={cfg.days}
              onChange={e => set({ days: Math.max(0, Number(e.target.value) || 0) })}
            />
            <Button variant="outline" size="sm" className="h-7 min-h-0 shrink-0 px-2 text-[11px]" onClick={() => set({ days: 0 })}>
              자동
            </Button>
          </div>
        </Row>
        <Row label="주말 건너뛰기" hint="공휴일은 미처리 (A-10)">
          <label className="flex min-h-7 cursor-pointer items-center justify-end">
            <Switch checked={cfg.skipWeekend} onCheckedChange={v => set({ skipWeekend: v })} />
          </label>
        </Row>

        <div
          data-tour="size"
          className="-mx-2.5 mt-2 border-t border-line px-2.5 pt-2"
        >
          <div className="mb-1 flex items-center text-[12px] font-bold text-ink">
            표 크기
            <HelpTip id="section-표-크기" label="표 크기">
              하루에 몇 세션 × 몇 조로 운영하는가. 바꾼 뒤 「편성하기」를 누르면 반영됩니다.
            </HelpTip>
          </div>
          <div className="mb-1 flex gap-1">
            {SIZES.map(s => (
              <Button
                key={s.key}
                size="sm"
                title={s.hint}
                variant={size?.key === s.key ? 'default' : 'outline'}
                className="h-7 min-h-0 flex-1"
                data-param-size={s.key}
                onClick={() => set(s.patch)}
              >
                {s.label}
              </Button>
            ))}
          </div>
          <p className="portal-copy mb-1 truncate text-[10px] leading-relaxed text-muted">
            {size ? `${size.label} — ${size.hint}` : '직접 지정한 크기입니다'}
            {/* 조를 늘려도 이 값 밑으로는 안 내려간다는 것을 여기서 한 번 더 말한다 */}
            {min !== 0 && ` · 소요일 하한 ${min.days}일`}
          </p>
          <Row label="세션 (전체 / 오전)" hint="08:00~17:00 정원은 14세션">
            <div className="flex gap-1">
              <Input
                className="h-7 px-2 text-[12px]"
                type="number"
                min={1}
                aria-label="1일 세션 수"
                value={cfg.sessions}
                onChange={e => set({ sessions: Math.max(1, Number(e.target.value) || 1) })}
              />
              <Input
                className="h-7 px-2 text-[12px]"
                type="number"
                min={0}
                max={cfg.sessions}
                aria-label="오전 세션 수"
                value={cfg.amSessions}
                onChange={e => set({ amSessions: Math.min(cfg.sessions, Math.max(0, Number(e.target.value) || 0)) })}
              />
            </div>
          </Row>
          <Row label="조 수" hint={`현재 피크 ${rooms}조`}>
            <Select
              className="h-7 px-2 text-[12px]"
              value={roomMode}
              onChange={e => {
                const v = e.target.value
                if (v === 'auto') set({ rooms: 'auto' })
                else if (v === 'edu') set({ rooms: { ...EDU_DEFAULT, ...perEdu } })
                else set({ rooms: Number(v) })
              }}
            >
              <option value="auto">자동 산출</option>
              <option value="edu">학력별 지정</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
                <option key={n} value={n}>
                  {n}조 고정
                </option>
              ))}
            </Select>
          </Row>
          {/* 엔진은 원래 rooms 를 학력별 맵으로 받는다 — 자동 산출이 쓰는 형태와 같다.
              "박사만 2조로 늘려 하루 당기기" 같은 조정이 이제 손으로 된다. */}
          {roomMode === 'edu' && (
            <div className="mt-1 grid grid-cols-3 gap-1.5">
              {EDU_ORDER.map(e => (
                <label key={e} className="text-[10px] text-muted">
                  {e}
                  <Input
                    type="number"
                    min={1}
                    max={8}
                    className="mt-0.5 h-7 px-2 text-[12px]"
                    value={perEdu[e] ?? EDU_DEFAULT[e]}
                    onChange={ev =>
                      set({
                        rooms: {
                          ...EDU_DEFAULT,
                          ...perEdu,
                          [e]: Math.min(8, Math.max(1, Number(ev.target.value) || 1)),
                        },
                      })
                    }
                  />
                </label>
              ))}
            </div>
          )}
          <Row label="면접 / 휴식 (분)">
            <div className="flex gap-1">
              <Input
                className="h-7 px-2 text-[12px]"
                type="number"
                aria-label="면접 시간(분)"
                value={cfg.sessionMin}
                onChange={e => set({ sessionMin: Math.max(5, Number(e.target.value) || 30) })}
              />
              <Input
                className="h-7 px-2 text-[12px]"
                type="number"
                aria-label="휴식 시간(분)"
                value={cfg.breakMin}
                onChange={e => set({ breakMin: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
          </Row>
        </div>
      </Section>

      {/* 제약은 한 번 정하면 거의 안 바꾼다 — 접어 두되 요약줄에 현재 상태를 보인다 */}
      <Fold data-param-constraints title="제약" summary={constraintSummary}>
        <Row label="① 학력 분리" hint="하드 — 시간축에서 학력을 섞지 않는다">
          <label className="flex min-h-8 cursor-pointer items-center justify-end">
            <Switch checked={cfg.separateEdu} onCheckedChange={v => set({ separateEdu: v })} />
          </label>
        </Row>
        <Row label="① 분리 단위" hint="세션=2일 · 날짜=4일 (A-03)">
          <Select
            className="h-8 px-2 text-[12px]"
            value={cfg.eduBoundary}
            disabled={!cfg.separateEdu}
            onChange={e => set({ eduBoundary: e.target.value as Cfg['eduBoundary'] })}
          >
            <option value="session">세션</option>
            <option value="day">날짜</option>
          </Select>
        </Row>
        <Row label="② 면접관 중복 검사" hint="하드 — 개인 단위">
          <label className="flex min-h-8 cursor-pointer items-center justify-end">
            <Switch checked={cfg.checkInterviewer} onCheckedChange={v => set({ checkInterviewer: v })} />
          </label>
        </Row>
        <Row label="④ 첫 타임 회피" hint="hard 는 공석을 허용해 미배정이 날 수 있다">
          <Select
            className="h-8 px-2 text-[12px]"
            value={cfg.avoidFirstSlot}
            onChange={e => set({ avoidFirstSlot: e.target.value as Cfg['avoidFirstSlot'] })}
          >
            <option value="off">끄기</option>
            <option value="soft">soft (가점)</option>
            <option value="hard">hard (공석 허용)</option>
          </Select>
        </Row>
      </Fold>

      <Fold
        data-param-webex
        title="Webex 링크"
        summary={`${Array.from({ length: Math.max(1, rooms) }, (_, r) => links[r]).filter(Boolean).length}/${Math.max(1, rooms)}조 입력됨`}
      >
        <p className="portal-copy mb-2 text-[10px] leading-relaxed text-muted">
          조별 상설 링크이며 브라우저에 저장됩니다. 비우면 데모용 샘플 링크를 사용합니다.
        </p>
        <div className="grid gap-1.5">
          {Array.from({ length: Math.max(1, rooms) }, (_, r) => (
            <label key={r} className="flex items-center gap-2">
              <span className="w-8 shrink-0 text-[11px] font-semibold text-muted">{r + 1}조</span>
              <Input
                className="h-8 px-2 text-[11px]"
                placeholder={placeholderLink(r)}
                value={links[r] ?? ''}
                onChange={e => onLink(r, e.target.value)}
              />
            </label>
          ))}
        </div>
      </Fold>
    </div>
  )
}
