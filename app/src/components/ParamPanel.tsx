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

function Row({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
  const helpId = `setting-${label.replaceAll(' ', '-')}`
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-3 py-2 xl:gap-2">
      <div className="flex min-w-0 items-center">
        <span className="portal-copy text-[12px] font-medium xl:text-[11px]">{label}</span>
        {hint && <HelpTip id={helpId} label={label}>{hint}</HelpTip>}
      </div>
      <div className={cn('w-36 max-w-full justify-self-end xl:w-28', wide && 'xl:w-32')}>{children}</div>
    </div>
  )
}

function Section({
  title,
  hint,
  className,
  children,
}: {
  title: string
  hint?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <section className={cn('rounded-lg border border-line bg-white p-4', className)}>
      <div className="mb-1 flex items-center text-[13px] font-bold text-ink">
        {title}
        {hint && <HelpTip id={`section-${title}`} label={title}>{hint}</HelpTip>}
      </div>
      {children}
    </section>
  )
}

const EDU_ORDER = ['학사', '석사', '박사'] as const
/* 자동 산출이 이 데이터에서 뽑는 값 — 학력별 모드로 들어갈 때의 출발점 */
const EDU_DEFAULT: Record<string, number> = { 학사: 3, 석사: 2, 박사: 1 }

export function ParamPanel({ cfg, set, min, rooms, links, onLink, onReset }: Props) {
  const preset = cfg.sessions === 14 && cfg.amSessions === 7 ? 'full' : cfg.sessions === 8 && cfg.amSessions === 4 ? 'current' : 'custom'
  const perEdu = typeof cfg.rooms === 'object' ? (cfg.rooms as Record<string, number>) : {}
  const roomMode = cfg.rooms === 'auto' ? 'auto' : typeof cfg.rooms === 'object' ? 'edu' : String(cfg.rooms)

  return (
    <div className="grid min-w-0 gap-3">
      <Section title="일정">
        <Row label="시작일" wide>
          <Input className="px-2 text-[10px]" type="date" value={cfg.startDate} onChange={e => set({ startDate: e.target.value })} />
        </Row>
        {/* 이 값은 하한이다 — 실측: 물리적 하한 3일일 때 1·2·3 을 넣어도 전부 3일이 나오고,
            4·5·6 은 그대로 늘어난다. "목표"로 읽히면 줄일 수 있다고 오해한다. */}
        <Row
          label="최소 일수"
          hint={min !== 0 ? `물리적 하한 ${min.days}일 (${min.team} ${min.requests}건 ÷ ${min.sessions}세션)` : undefined}
        >
          <Input
            type="number"
            min={0}
            value={cfg.days}
            onChange={e => set({ days: Math.max(0, Number(e.target.value) || 0) })}
          />
        </Row>
        {/* 예비일(D-12)은 별도 토글을 두지 않는다 — 이 값을 자동 일수보다 1 크게 넣으면 된다.
            컨트롤 둘이 cfg.days 하나를 다투면 서로를 덮어쓴다. */}
        <Row label="0 = 자동" hint="늘리는 것만 된다. 자동 일수 +1 을 넣으면 재배정용 예비일이 생긴다">
          <Button variant="outline" size="sm" className="w-full" onClick={() => set({ days: 0 })}>
            자동
          </Button>
        </Row>
        <Row label="주말 건너뛰기" hint="공휴일은 미처리 (A-10)">
          <label className="flex min-h-10 cursor-pointer items-center justify-end">
            <Switch checked={cfg.skipWeekend} onCheckedChange={v => set({ skipWeekend: v })} />
          </label>
        </Row>
      </Section>

      <Section title="세션">
        <div className="mb-1.5 flex gap-1">
          {([
            ['current', '현행 8', { sessions: 8, amSessions: 4 }],
            ['full', '정원 14', { sessions: 14, amSessions: 7 }],
          ] as const).map(([k, label, patch]) => (
            <Button
              key={k}
              size="sm"
              variant={preset === k ? 'default' : 'outline'}
              className="flex-1"
              onClick={() => set(patch)}
            >
              {label}
            </Button>
          ))}
        </div>
        <Row label="1일 세션 수" hint="08:00~17:00 정원은 14">
          <Input
            type="number"
            min={1}
            value={cfg.sessions}
            onChange={e => set({ sessions: Math.max(1, Number(e.target.value) || 1) })}
          />
        </Row>
        <Row label="오전 세션 수">
          <Input
            type="number"
            min={0}
            max={cfg.sessions}
            value={cfg.amSessions}
            onChange={e => set({ amSessions: Math.min(cfg.sessions, Math.max(0, Number(e.target.value) || 0)) })}
          />
        </Row>
        <Row label="면접 / 휴식 (분)">
          <div className="flex gap-1">
            <Input
              type="number"
              value={cfg.sessionMin}
              onChange={e => set({ sessionMin: Math.max(5, Number(e.target.value) || 30) })}
            />
            <Input
              type="number"
              value={cfg.breakMin}
              onChange={e => set({ breakMin: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
        </Row>
      </Section>

      <Section title="조 편성">
        <Row label="조 수" hint={`현재 피크 ${rooms}조`}>
          <Select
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
                  className="mt-0.5"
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
      </Section>

      <Section title="제약">
        <div>
          <Row label="① 학력 분리" hint="하드 — 시간축에서 학력을 섞지 않는다">
            <label className="flex min-h-10 cursor-pointer items-center justify-end">
              <Switch checked={cfg.separateEdu} onCheckedChange={v => set({ separateEdu: v })} />
            </label>
          </Row>
          <Row label="① 분리 단위" hint="세션=2일 · 날짜=4일 (A-03)">
            <Select
              value={cfg.eduBoundary}
              disabled={!cfg.separateEdu}
              onChange={e => set({ eduBoundary: e.target.value as Cfg['eduBoundary'] })}
            >
              <option value="session">세션</option>
              <option value="day">날짜</option>
            </Select>
          </Row>
          <Row label="② 면접관 중복 검사" hint="하드 — 개인 단위">
            <label className="flex min-h-10 cursor-pointer items-center justify-end">
              <Switch checked={cfg.checkInterviewer} onCheckedChange={v => set({ checkInterviewer: v })} />
            </label>
          </Row>
          <Row label="④ 첫 타임 회피" hint="hard 는 공석을 허용해 미배정이 날 수 있다">
            <Select
              value={cfg.avoidFirstSlot}
              onChange={e => set({ avoidFirstSlot: e.target.value as Cfg['avoidFirstSlot'] })}
            >
              <option value="off">끄기</option>
              <option value="soft">soft (가점)</option>
              <option value="hard">hard (공석 허용)</option>
            </Select>
          </Row>
        </div>
      </Section>

      <Section
        title="Webex 링크"
        hint="조별 상설 링크이며 브라우저에 저장됩니다. 비우면 데모용 샘플 링크를 사용합니다."
      >
        <div className="grid gap-2">
          {Array.from({ length: Math.max(1, rooms) }, (_, r) => (
            <label key={r} className="flex items-center gap-2">
              <span className="w-8 shrink-0 text-[11px] font-semibold text-muted">{r + 1}조</span>
              <Input
                className="text-[11px]"
                placeholder={placeholderLink(r)}
                value={links[r] ?? ''}
                onChange={e => onLink(r, e.target.value)}
              />
            </label>
          ))}
        </div>
      </Section>

      <div>
        <Button variant="outline" size="sm" className="w-full" onClick={onReset}>
          기본값으로 되돌리기
        </Button>
      </div>
    </div>
  )
}
