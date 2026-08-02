/* 현행(AS-IS) → 이 도구(TO-BE) 개념도.

   말하려는 것은 하나다 — **엑셀이 사람 손을 몇 번 거치는가.**

   AS-IS 는 명단이 HR → 조직 → HR 로 오가고, 그 사이마다 대기·누락·오류가 생긴다.
   TO-BE 는 오갈 것이 없다. 한 화면 안에서 끝난다.

   두 그림이 **같은 4칸 격자**를 쓴다. 그래서 앞의 두 칸이 한 칸으로 합쳐지고
   화살표의 'Excel · Email' 딱지가 사라지는 것이 설명 없이 눈으로 보인다.

   ⚠️ 상세 공정도가 아니라 개념도다. 단계별 세부(컬럼 수·건수·제약 목록)는
      일부러 뺐다 — 그건 각 화면이 직접 보여준다. */

const W = 1160
const M = 10
const GAP = 28
const COL = (W - 2 * M - 3 * GAP) / 4    // 4칸 = 264
const x = (i: number) => M + i * (COL + GAP)
const cx = (i: number) => x(i) + COL / 2

const INK = '#1a1a1a'
const MUTED = '#6b6b6b'
const LINE = '#dddddd'
const SURFACE = '#fafafa'
const CRIMSON = '#a50034'
const CRIMSON_SOFT = '#fff1f5'
const SUCCESS = '#13795b'
const SUCCESS_SOFT = '#eaf7f1'
const ERROR = '#b42318'

const BOX_H = 92

function Markers({ ns }: { ns: string }) {
  return (
    <defs>
      {([['m', MUTED], ['c', CRIMSON], ['s', SUCCESS], ['e', ERROR]] as const).map(([k, color]) => (
        <marker
          key={k} id={`${ns}-${k}`} viewBox="0 0 10 10" refX="9" refY="5"
          markerWidth="6" markerHeight="6" orient="auto-start-reverse"
        >
          <path d="M0,0 L10,5 L0,10 z" fill={color} />
        </marker>
      ))}
    </defs>
  )
}

interface StageProps {
  col: number
  span?: number
  y: number
  /** 요구서의 단계 번호 — 개념 묶음 안에 어느 단계가 들어갔는지 */
  steps: string
  title: string
  sub: string
  fill?: string
  stroke?: string
  strokeWidth?: number
  stepColor?: string
}

function Stage({
  col, span = 1, y, steps, title, sub,
  fill = SURFACE, stroke = LINE, strokeWidth = 1.6, stepColor = MUTED,
}: StageProps) {
  const w = span * COL + (span - 1) * GAP
  const mid = x(col) + w / 2
  return (
    <g>
      <rect x={x(col)} y={y} width={w} height={BOX_H} rx={9} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
      <text x={mid} y={y + 26} fontSize={12} fontWeight={700} fill={stepColor} textAnchor="middle" letterSpacing="0.06em">
        {steps}
      </text>
      <text x={mid} y={y + 52} fontSize={16} fontWeight={700} fill={INK} textAnchor="middle">
        {title}
      </text>
      <text x={mid} y={y + 74} fontSize={12.5} fill={MUTED} textAnchor="middle">
        {sub}
      </text>
    </g>
  )
}

function Arrow({
  from, span = 1, to, y, label, tone = MUTED, marker,
}: { from: number; span?: number; to: number; y: number; label?: string; tone?: string; marker: string }) {
  const startX = x(from) + span * COL + (span - 1) * GAP
  return (
    <g>
      <path d={`M${startX},${y} H${x(to) - 9}`} fill="none" stroke={tone} strokeWidth={2} markerEnd={`url(#${marker})`} />
      {label && (
        <text x={(startX + x(to)) / 2} y={y - 9} fontSize={11.5} fontWeight={700} fill={tone} textAnchor="middle">
          {label}
        </text>
      )}
    </g>
  )
}

/** 상자 아래 한 줄짜리 꼬리표 — 페인포인트(붉은색) / 좋아진 점(초록) */
function Tag({ col, span = 1, y, text, tone }: { col: number; span?: number; y: number; text: string; tone: string }) {
  const w = span * COL + (span - 1) * GAP
  return (
    <text x={x(col) + w / 2} y={y} fontSize={12.5} fontWeight={700} fill={tone} textAnchor="middle">
      {text}
    </text>
  )
}

/* ────────────────────────── AS-IS ────────────────────────── */

const AS_IS_H = 226

function AsIs() {
  const boxY = 74
  const mid = boxY + BOX_H / 2

  return (
    <svg viewBox={`0 0 ${W} ${AS_IS_H}`} width="100%" role="img" aria-labelledby="asis-t asis-d" className="block">
      <title id="asis-t">현행 프로세스</title>
      <desc id="asis-d">
        명단이 HR 과 각 조직 사이를 엑셀과 메일로 오갑니다. 넘길 때마다 대기와 누락이 생기고,
        마지막 배정은 사람이 수기로 판단합니다. 변동이 생기면 취합 단계로 되돌아갑니다.
      </desc>
      <Markers ns="as" />

      <text x={M} y={22} fontSize={17} fontWeight={700} fill={INK}>
        현행 (AS-IS)
      </text>
      <text x={M + 100} y={22} fontSize={13} fill={MUTED}>
        명단이 손에서 손으로 오갑니다 · 1회 16~48시간
      </text>

      {/* 되돌아가는 거리가 곧 재작업의 크기다 — TO-BE 의 짧은 화살표와 대비된다 */}
      <path
        d={`M${cx(3)},${boxY - 10} V46 H${cx(0)} V${boxY - 6}`}
        fill="none" stroke={ERROR} strokeWidth={1.8} strokeDasharray="5 4" markerEnd="url(#as-e)"
      />
      <text x={(cx(0) + cx(3)) / 2} y={40} fontSize={12} fontWeight={700} fill={ERROR} textAnchor="middle">
        지원자 추가·취소가 생기면 — 처음부터 다시
      </text>

      <Stage col={0} y={boxY} steps="① ②" title="명단을 만들어 돌린다" sub="HR 이 엑셀로 정리해 각 조직에 배포" />
      <Stage col={1} y={boxY} steps="③" title="회신을 기다린다" sub="각 조직이 면접 담당자를 골라 회신" />
      <Stage col={2} y={boxY} steps="④ ⑤" title="사람이 수기로 배정한다" sub="회신을 취합해 조·요일·시간대를 판단" />
      <Stage col={3} y={boxY} steps="결과" title="면접 일정표" sub="요일 × 시간대 × 조" />

      <Arrow from={0} to={1} y={mid} label="Excel · Email" marker="as-m" />
      <Arrow from={1} to={2} y={mid} label="Excel 회신" marker="as-m" />
      <Arrow from={2} to={3} y={mid} label="수기 판단" marker="as-m" />

      <Tag col={1} y={190} text="지연 — 회신 대기" tone={ERROR} />
      <Tag col={2} y={190} text="취합 혼선 · 오류 · 재작업" tone={ERROR} />
      <text x={cx(0)} y={190} fontSize={12.5} fill={MUTED} textAnchor="middle">
        전 과정 수작업 · 담당자 경험에 의존
      </text>

      <line x1={M} y1={206} x2={W - M} y2={206} stroke={LINE} />
      <text x={M} y={222} fontSize={12} fill={MUTED}>
        넘길 때마다 파일이 새로 만들어집니다 — 누락과 버전 혼선이 여기서 납니다.
      </text>
    </svg>
  )
}

/* ────────────────────────── TO-BE ────────────────────────── */

const TO_BE_H = 226

function ToBe({ showHeader = true }: { showHeader?: boolean }) {
  const boxY = 74
  const mid = boxY + BOX_H / 2

  return (
    <svg viewBox={`0 0 ${W} ${TO_BE_H}`} width="100%" role="img" aria-labelledby="tobe-t tobe-d" className="block">
      <title id="tobe-t">이 도구를 쓸 때의 프로세스</title>
      <desc id="tobe-d">
        팀이 포털에서 직접 신청하면 앞의 네 단계가 사라집니다. 편성은 브라우저가 자동으로 하고
        결과는 역할별 화면으로 바로 전달됩니다. 오갈 파일이 없습니다.
      </desc>
      <Markers ns="tb" />

      {/* 단독으로 쓰일 때는 섹션 제목이 이미 같은 말을 한다 — 그림 안 제목을 접는다 */}
      {showHeader && (
        <>
          <text x={M} y={22} fontSize={17} fontWeight={700} fill={CRIMSON}>
            이 도구 (TO-BE)
          </text>
          <text x={M + 128} y={22} fontSize={13} fill={MUTED}>
            오갈 파일이 없습니다 · 한 화면 안에서 끝납니다
          </text>
        </>
      )}

      {/* 되돌아가는 거리가 한 칸뿐이다 — AS-IS 의 긴 화살표와 대비된다 */}
      <path
        d={`M${cx(3)},${boxY - 10} V46 H${cx(2)} V${boxY - 6}`}
        fill="none" stroke={SUCCESS} strokeWidth={1.8} strokeDasharray="5 4" markerEnd="url(#tb-s)"
      />
      <text x={(cx(2) + cx(3)) / 2} y={40} fontSize={12} fontWeight={700} fill={SUCCESS} textAnchor="middle">
        변동이 생기면 — 여기만 다시
      </text>

      {/* 앞의 두 칸이 한 칸으로 합쳐진다 */}
      <Stage
        col={0} span={2} y={boxY}
        steps="① ② ③ ④ 가 사라집니다"
        title="팀이 직접 신청한다"
        sub="지원자 검색 · 면접관 지정 · 취합까지 한 화면에서"
        fill={CRIMSON_SOFT} stroke={CRIMSON} strokeWidth={2} stepColor={CRIMSON}
      />
      <Stage
        col={2} y={boxY}
        steps="⑤"
        title="자동으로 편성된다"
        sub="제약 ①② 위반 0건 · 초 단위"
        fill={CRIMSON_SOFT} stroke={CRIMSON} strokeWidth={2} stepColor={CRIMSON}
      />
      <Stage
        col={3} y={boxY}
        steps="결과"
        title="역할별로 전달된다"
        sub="지원자 · 면접팀 · 면접관"
        fill={SUCCESS_SOFT} stroke={SUCCESS} strokeWidth={2} stepColor={SUCCESS}
      />

      <Arrow from={0} span={2} to={2} y={mid} marker="tb-c" tone={CRIMSON} />
      <Arrow from={2} to={3} y={mid} marker="tb-s" tone={SUCCESS} />

      <Tag col={0} span={2} y={190} text="회신을 기다릴 일이 없습니다" tone={SUCCESS} />
      <Tag col={2} y={190} text="사람이 판단하지 않습니다" tone={SUCCESS} />
      <Tag col={3} y={190} text="다시 가공하지 않습니다" tone={SUCCESS} />

      <line x1={M} y1={206} x2={W - M} y2={206} stroke={LINE} />
      <text x={M} y={222} fontSize={12} fill={MUTED}>
        같은 앱 안에서 끝납니다 — 지원자 정보가 담당자 PC 를 벗어나지 않습니다.
      </text>
    </svg>
  )
}

export function ProcessMap({ tobeOnly = false }: { tobeOnly?: boolean } = {}) {
  return (
    <div className="space-y-3">
      {/* 홈은 핵심만 — TO-BE 만 보여준다. AS-IS 의 고통은 요구사항 섹션의 16~48시간이 이미 말했다 */}
      {!tobeOnly && (
        <div className="portal-panel overflow-x-auto px-4 py-4">
          <div className="min-w-[820px]">
            <AsIs />
          </div>
        </div>
      )}
      <div className="portal-panel overflow-x-auto border-crimson px-4 py-4">
        <div className="min-w-[820px]">
          <ToBe showHeader={!tobeOnly} />
        </div>
      </div>
    </div>
  )
}
