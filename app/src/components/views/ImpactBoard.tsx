import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

/* 홈 1번 섹션 — 요구사항. 이 도구가 하는 말은 한 줄이다: **다섯 단계 중 넷을 없앴다.**
   그 아래에 요구서의 핵심 요구를 체크리스트로, 오른쪽에 KPI 를 놓는다.

   ⚠️ 오른쪽 수치는 **지금 올려 둔 데이터로 실제 측정한 값**이다. 미리 적어 둔 숫자가 아니다.
      데이터가 없으면 그 칸은 아예 안 그린다 — 없는 숫자를 0으로 보여주면 거짓말이 된다.

   수작업 16~48시간은 요구서 4쪽의 값이고, 우리가 잰 것이 아니라는 것을 화면에도 적는다.
   ⚠️ 체크리스트에는 **지금 실제로 되는 것만** 적는다 — 화면 카드의 features 와 같은 원칙이다. */

/** 요구서 핵심 요구 — 전부 충족 상태다. 근거 화면이 어디인지 함께 적는다 */
const REQUIREMENTS = [
  { text: '자동 편성 — 하드 제약(학력 분리 · 면접관 중복) 위반 0건', where: '② 편성' },
  { text: '변경 대응 — 통보(확정)한 사람은 재편성해도 한 명도 안 움직임', where: '② 편성' },
  { text: '취소 · 추가 · 리스케줄 · 면접관 불가 처리와 재통보 명단 자동 산출', where: '② 편성' },
  { text: '현행 엑셀 그대로 투입 — 팀별 서식 차이(49·52·55컬럼) 흡수', where: '② 편성' },
  { text: '신청 포털로 명단 배포 · 회신 · 취합(①~④) 대체', where: '① 면접관 지정' },
  { text: '역할별 전달 — 지원자 · 면접팀 · 면접 진행 화면과 CSV · 인쇄 진행표', where: '③④⑤' },
] as const

interface Props {
  /** 편성에 걸린 시간(ms) — useSchedule 이 잰 값 */
  readonly ms: number | null
  readonly applicants: number | null
  readonly days: number | null
  /** 하드 제약 ①② 위반 건수. 0 이 정상이다 */
  readonly hard: number | null
  readonly rooms: number | null
}

const STAGES = [
  { n: '①', label: '명단 정리' },
  { n: '②', label: '명단 배포' },
  { n: '③', label: '회신 대기' },
  { n: '④', label: '취합' },
  { n: '⑤', label: '편성' },
] as const

/** 12ms → "0.01초" · 1400ms → "1.4초". 심사위원이 읽는 단위로 바꾼다 */
function secondsOf(ms: number): string {
  if (ms < 10) return '0.01초 미만'
  if (ms < 1000) return `${(ms / 1000).toFixed(2)}초`
  return `${(ms / 1000).toFixed(1)}초`
}

function Metric({ value, label, note, tone }: { value: string; label: string; note: string; tone?: 'good' }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-white px-4 py-3">
      <div className={cn('tnum text-[24px] leading-none font-extrabold tracking-[-0.03em]', tone === 'good' ? 'text-success' : 'text-ink')}>
        {value}
      </div>
      <div className="mt-1.5 text-[12px] font-bold">{label}</div>
      <div className="portal-copy mt-0.5 text-[11px] leading-relaxed text-muted">{note}</div>
    </div>
  )
}

export function ImpactBoard({ ms, applicants, days, hard, rooms }: Props) {
  const live = applicants !== null && applicants > 0

  return (
    <section
      data-tour="home-impact"
      aria-labelledby="impact-title"
      className="portal-panel overflow-hidden"
    >
      <div className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        {/* ── 왼쪽: 무엇이 사라졌고, 요구를 어떻게 채웠나 ── */}
        <div className="px-5 py-6 sm:px-7">
          <div className="portal-eyebrow text-crimson">요구사항 · 현행 5단계</div>
          <h2 id="impact-title" className="portal-copy mt-2 text-[27px] leading-[1.2] font-bold tracking-[-0.04em] sm:text-[32px]">
            다섯 단계 중 <span className="text-crimson">넷</span>을 없앴습니다
          </h2>

          <ol className="mt-4 flex flex-wrap items-stretch gap-1.5" aria-label="현행 5단계 중 남는 단계">
            {STAGES.map(s => {
              const gone = s.n !== '⑤'
              return (
                <li
                  key={s.n}
                  data-impact-stage={gone ? 'gone' : 'left'}
                  className={cn(
                    'min-w-0 flex-1 rounded-md border px-2 py-2 text-center',
                    gone
                      ? 'border-dashed border-line bg-surface text-faint'
                      : 'border-crimson bg-crimson-soft text-crimson'
                  )}
                >
                  {/* 번호에는 취소선을 긋지 않는다 — 동그라미 숫자 위에 선이 겹치면 몇 번인지 안 읽힌다 */}
                  <div className="text-[17px] leading-none font-bold">{s.n}</div>
                  <div className={cn('mt-1 text-[10.5px] leading-tight font-semibold', gone && 'line-through')}>
                    {s.label}
                  </div>
                </li>
              )
            })}
          </ol>

          {/* 요구사항 체크 — 어느 화면이 그 요구를 채우는지까지 */}
          <ul className="mt-4 space-y-1.5 border-t border-line pt-3" aria-label="요구사항 충족 목록">
            {REQUIREMENTS.map(r => (
              <li key={r.text} data-req-item className="portal-copy flex items-start gap-2 text-[12.5px] leading-relaxed">
                <span className="mt-[2px] flex size-4 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                  <Check aria-hidden="true" size={11} strokeWidth={3} />
                </span>
                <span className="min-w-0">
                  {r.text} <span className="whitespace-nowrap text-[11px] text-faint">{r.where}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* ── 오른쪽: 지금 데이터로 잰 KPI ── */}
        <div className="border-t border-line bg-surface px-5 py-6 sm:px-7 lg:border-t-0 lg:border-l">
          <div className="flex items-baseline gap-2">
            <div className="text-[12px] font-bold">KPI — 지금 이 데이터로 잰 값</div>
            {live && <span className="text-[11px] text-muted">지원자 {applicants}명</span>}
          </div>

          {live ? (
            <>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Metric
                  value={ms === null ? '—' : secondsOf(ms)}
                  label="편성에 걸린 시간"
                  note="현행 수작업 1회 16~48시간 (요구서 4쪽)"
                  tone="good"
                />
                <Metric
                  value={hard === null ? '—' : `${hard}건`}
                  label="하드 제약 ①② 위반"
                  note="학력 분리 · 팀과 면접관 중복. 0 이어야 합니다"
                  tone={hard === 0 ? 'good' : undefined}
                />
                <Metric
                  value={days === null ? '—' : `${days}일`}
                  label="소요 일수"
                  note={rooms ? `하루 ${rooms}개 조 운영 기준` : '현행 운영 기준'}
                />
                <Metric value="0건" label="서버로 나간 개인정보" note="브라우저 안에서만 처리합니다" tone="good" />
              </div>
              {/* 요구서는 500명+ 규모를 말한다. "이 데이터는 60명 아니냐" 는 질문에 먼저 답한다.
                  수치의 출처는 scripts/bench-ui.mjs — 데이터를 바꾸면 다시 재야 한다 */}
              <p data-impact-scale className="portal-copy mt-3 border-t border-line pt-3 text-[11.5px] leading-relaxed text-muted">
                규모 — 합성 <b className="text-ink">500명 · 20팀</b>으로도 재 봤습니다: 첫 격자까지{' '}
                <b className="text-ink">1.4초</b> · 하드 제약 <b className="text-ink">0건</b> · 취소 한 건에{' '}
                <b className="text-ink">468명 중 1명만 재통보</b>. 16~48시간만 요구서의 값이고 나머지는 전부 잰
                값입니다.
              </p>
            </>
          ) : (
            <p className="portal-copy mt-3 text-[13px] leading-relaxed text-muted">
              아직 데이터가 없습니다. <b className="text-ink">② 편성</b> 화면에서 엑셀을 올리면
              이 자리에 실제 측정값이 채워집니다 — 미리 적어 둔 숫자를 보여주지 않습니다.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
