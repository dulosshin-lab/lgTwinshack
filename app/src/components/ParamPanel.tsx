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
}

/* 왼쪽 레일은 **번호가 붙은 순서**다 — 1단계 자료 · 2단계 일정 · 3단계 표 크기 · 4단계 제약.
   ① 신청 포털의 「N단계」 카드와 같은 문법(번호 + 제목 + 본문)을 쓴다: 두 화면이 같은 앱으로
   읽히려면 순서를 말하는 방식이 같아야 한다. 여기가 2·3·4단계를 그리고, 1단계(자료)는
   업로더를 품어야 해서 App 이 같은 StepCard 로 그린다.

   행 높이는 32px 로 눌러 둔다 — 카드 넷이 한 레일에 서야 하기 때문이다. */

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  const helpId = `setting-${label.replaceAll(' ', '-')}`
  return (
    <div className="grid min-h-7 grid-cols-[1fr_auto] items-center gap-2">
      <div className="flex min-w-0 items-center">
        <span className="portal-copy text-[11px] font-bold">{label}</span>
        {hint && <HelpTip id={helpId} label={label}>{hint}</HelpTip>}
      </div>
      <div className="w-28 max-w-full justify-self-end">{children}</div>
    </div>
  )
}

/**
 * 「N단계」 카드 — 원형 번호 배지가 순서를 말하고, 카드와 카드 사이를 세로선이 잇는다.
 *
 * 넷이 흰 배경·같은 테두리로만 서 있으면 순서가 아니라 설정 더미로 읽힌다. 번호를 작은 회색
 * 글씨로 얹는 것만으로는 부족했다 — 배지와 연결선이 있어야 "위에서 아래로" 가 보인다.
 *
 * ⚠ 배지는 **순서 표시일 뿐 진행 표시가 아니다.** 2·3·4단계는 기본값이 늘 있으므로 체크 표시를
 *    붙이면 "사용자가 확인했다" 는 거짓말이 된다. 상태가 진짜로 있는 것은 1단계뿐이다 —
 *    자료가 없을 때만 `warn` 으로 주의색을 입혀 "여기부터" 를 말하고, 자료가 잡히면 평소로 돌아간다.
 */
export function StepCard({
  n,
  title,
  note,
  warn,
  className,
  children,
  ...rest
}: {
  /** 1~4 — 배지에 그대로 찍힌다 */
  n: number
  title: string
  /** 제목 옆 현재값 요약 — 접힌 뒤에도 이 값만 보고 "지금 무엇으로 편성되나" 를 안다 */
  note?: React.ReactNode
  /** 주의 상태에서 한 줄. 없으면 평소 상태다 */
  warn?: React.ReactNode
  className?: string
  children: React.ReactNode
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <div className="relative">
      {/* 카드를 잇는 세로선. 카드는 모서리 때문에 overflow-hidden 이라 밖으로 못 그린다 —
          그래서 바깥에서 긋고 카드 위로 덮는다(위치 잡힌 형제라 카드보다 나중에 그려진다).
          왼쪽 22px 은 배지 한가운데(테두리 1 + 여백 12 + 반지름 10)에 2px 을 맞춘 것이고,
          17px 은 앞 카드 아래(-8)에서 이 카드 배지 꼭대기(+9)까지다 — 틈만 이으면 너무 짧아
          선이 있는지도 모른다. */}
      {n > 1 && <span aria-hidden="true" className="absolute -top-2 left-[22px] h-[17px] w-0.5 bg-line-strong" />}
      {/* portal-panel 대신 유틸리티로 그린다 — 주의 상태에서 테두리색만 갈아입혀야 하기 때문이다 */}
      <section
        aria-label={`${n}단계 ${title}`}
        {...rest}
        className={cn('overflow-hidden rounded-lg border bg-white', warn ? 'border-warning' : 'border-line', className)}
      >
        <div className={cn('flex items-center gap-2 border-b px-3 py-2', warn ? 'border-warning' : 'border-line')}>
          <span
            data-step-badge={n}
            aria-hidden="true"
            className={cn(
              'tnum flex size-5 flex-none items-center justify-center rounded-full text-[10px] font-bold text-white',
              warn ? 'bg-warning' : 'bg-crimson',
            )}
          >
            {n}
          </span>
          <h3 className="min-w-0 truncate text-[13px] font-bold">{title}</h3>
          {note && (
            <span className="ml-auto min-w-0 truncate rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold text-ink">
              {note}
            </span>
          )}
        </div>
        {warn && (
          <p
            data-admin-step-warn
            className="portal-copy border-b border-warning bg-warning-soft px-3 py-1.5 text-[10px] leading-relaxed font-bold text-warning"
          >
            {warn}
          </p>
        )}
        <div className="px-3 py-2">{children}</div>
      </section>
    </div>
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
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-2 px-3 text-[11px] font-bold text-ink [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="text-[10px] text-muted transition-transform group-open:rotate-90">▶</span>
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

export function ParamPanel({ cfg, set, min, rooms, links, onLink }: Props) {
  const perEdu = typeof cfg.rooms === 'object' ? (cfg.rooms as Record<string, number>) : {}
  const roomMode = cfg.rooms === 'auto' ? 'auto' : typeof cfg.rooms === 'object' ? 'edu' : String(cfg.rooms)
  const size = SIZES.find(
    s => s.patch.sessions === cfg.sessions && s.patch.amSessions === cfg.amSessions && s.patch.rooms === cfg.rooms,
  )
  const constraintSummary = [
    cfg.separateEdu ? `학력 분리 ${cfg.eduBoundary === 'day' ? '날짜' : '세션'}` : '학력 분리 끔',
    `첫 타임 ${FIRST_SLOT_LABEL[cfg.avoidFirstSlot]}`,
  ].join(' · ')

  return (
    <>
      <StepCard
        data-admin-step="2"
        n={2}
        title="일정"
        note={cfg.days === 0 ? '일수 자동' : `${cfg.days}일 이상`}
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
            '0 은 자동입니다. 늘리는 것만 반영됩니다. 자동 일수 +1 을 넣으면 재배정용 예비일이 생깁니다.'
          }
        >
          <div className="flex gap-1">
            <Input
              className="h-7 px-2 text-[11px]"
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
        <Row label="주말 건너뛰기" hint="공휴일은 처리하지 않습니다 (A-10)">
          <label className="flex min-h-7 cursor-pointer items-center justify-end">
            <Switch checked={cfg.skipWeekend} onCheckedChange={v => set({ skipWeekend: v })} />
          </label>
        </Row>
      </StepCard>

      <StepCard
        data-admin-step="3"
        data-tour="size"
        n={3}
        title="표 크기"
        note={size ? size.label : '직접 지정'}
      >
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
          {size ? `${size.label} · ${size.hint}` : '직접 지정한 크기입니다'}
          {/* 조를 늘려도 이 값 밑으로는 안 내려간다는 것을 여기서 한 번 더 말한다 */}
          {min !== 0 && ` · 소요일 하한 ${min.days}일`}
        </p>
        <Row label="세션 (전체 / 오전)" hint="08:00~17:00 정원은 14세션">
          <div className="flex gap-1">
            <Input
              className="h-7 px-2 text-[11px]"
              type="number"
              min={1}
              aria-label="1일 세션 수"
              value={cfg.sessions}
              onChange={e => set({ sessions: Math.max(1, Number(e.target.value) || 1) })}
            />
            <Input
              className="h-7 px-2 text-[11px]"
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
            className="h-7 px-2 text-[11px]"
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
                  className="mt-0.5 h-7 px-2 text-[11px]"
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
              className="h-7 px-2 text-[11px]"
              type="number"
              aria-label="면접 시간(분)"
              value={cfg.sessionMin}
              onChange={e => set({ sessionMin: Math.max(5, Number(e.target.value) || 30) })}
            />
            <Input
              className="h-7 px-2 text-[11px]"
              type="number"
              aria-label="휴식 시간(분)"
              value={cfg.breakMin}
              onChange={e => set({ breakMin: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
        </Row>
      </StepCard>

      <StepCard data-admin-step="4" data-param-constraints n={4} title="제약" note={constraintSummary}>
        <Row label="① 학력 분리" hint="하드 제약입니다. 시간축에서 학력을 섞지 않습니다">
          <label className="flex min-h-7 cursor-pointer items-center justify-end">
            <Switch checked={cfg.separateEdu} onCheckedChange={v => set({ separateEdu: v })} />
          </label>
        </Row>
        <Row label="① 분리 단위" hint="세션=2일 · 날짜=4일 (A-03)">
          <Select
            className="h-7 px-2 text-[11px]"
            value={cfg.eduBoundary}
            disabled={!cfg.separateEdu}
            onChange={e => set({ eduBoundary: e.target.value as Cfg['eduBoundary'] })}
          >
            <option value="session">세션</option>
            <option value="day">날짜</option>
          </Select>
        </Row>
        <Row label="② 면접관 중복 검사" hint="하드 제약입니다. 개인 단위로 검사합니다">
          <label className="flex min-h-7 cursor-pointer items-center justify-end">
            <Switch checked={cfg.checkInterviewer} onCheckedChange={v => set({ checkInterviewer: v })} />
          </label>
        </Row>
        <Row label="④ 첫 타임 회피" hint="hard 는 공석을 허용하므로 미배정이 발생할 수 있습니다">
          <Select
            className="h-7 px-2 text-[11px]"
            value={cfg.avoidFirstSlot}
            onChange={e => set({ avoidFirstSlot: e.target.value as Cfg['avoidFirstSlot'] })}
          >
            <option value="off">끄기</option>
            <option value="soft">soft (가점)</option>
            <option value="hard">hard (공석 허용)</option>
          </Select>
        </Row>
      </StepCard>

      {/* 단계가 아니다 — 조별 상설 링크를 한 번 붙여 두는 자리라 4단계 아래에 접어 둔다 */}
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
              <span className="w-8 shrink-0 text-[11px] font-bold text-muted">{r + 1}조</span>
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
    </>
  )
}
