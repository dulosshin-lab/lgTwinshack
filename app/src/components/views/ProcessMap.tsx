/* 현행(AS-IS) → 이 도구(TO-BE) 프로세스 지도.

   두 그림의 **가로 위치를 맞춰** 그린다. ①②③④ 가 놓였던 자리에 포털 한 칸이 들어오고
   상자 사이의 'Excel · Email' 딱지가 사라지는 것이 눈으로 보이게 하려는 것이다.

   슬라이드용 원본(1920×1080)을 화면용으로 줄인 것이다 — 레인·통계·제약 목록은 덜어냈다. */

/* 6칸 격자 — 두 그림이 같은 좌표를 쓴다 */
const W = 1160
const M = 10
const COL = 170
const GAP = 24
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
const ERROR_SOFT = '#fef3f2'

interface BoxProps {
  col: number
  span?: number
  y: number
  h?: number
  title: string
  sub?: string
  note?: string
  fill?: string
  stroke?: string
  strokeWidth?: number
}

function Box({ col, span = 1, y, h = 66, title, sub, note, fill = SURFACE, stroke = LINE, strokeWidth = 1.5 }: BoxProps) {
  const w = span * COL + (span - 1) * GAP
  const mid = x(col) + w / 2
  const hasSub = Boolean(sub)
  return (
    <g>
      <rect x={x(col)} y={y} width={w} height={h} rx={8} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
      <text x={mid} y={y + (hasSub ? 26 : h / 2 + 5)} fontSize={15} fontWeight={700} fill={INK} textAnchor="middle">
        {title}
      </text>
      {sub && (
        <text x={mid} y={y + 46} fontSize={12.5} fill={MUTED} textAnchor="middle">
          {sub}
        </text>
      )}
      {note && (
        <text x={mid} y={y + 62} fontSize={11.5} fill={MUTED} textAnchor="middle" fontStyle="italic">
          {note}
        </text>
      )}
    </g>
  )
}

/** 화살촉 정의 — 참조가 확실하도록 각 그림 안에 넣는다 */
function Markers({ ns }: { ns: string }) {
  return (
    <defs>
      {[['m', MUTED], ['c', CRIMSON], ['s', SUCCESS]].map(([k, color]) => (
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

/** 상자 사이 화살표 + 그 위에 붙는 도구 딱지 (Excel · Email …) */
function Arrow({
  from, to, y, label, tone = MUTED, marker,
}: { from: number; to: number; y: number; label?: string; tone?: string; marker: string }) {
  return (
    <g>
      <path d={`M${x(from) + COL},${y} H${x(to) - 8}`} fill="none" stroke={tone} strokeWidth={2} markerEnd={`url(#${marker})`} />
      {label && (
        <text x={(x(from) + COL + x(to)) / 2} y={y - 8} fontSize={11.5} fill={tone} textAnchor="middle">
          {label}
        </text>
      )}
    </g>
  )
}

function Pain({ col, y, title, body }: { col: number; y: number; title: string; body: string }) {
  return (
    <g>
      <rect
        x={x(col)} y={y} width={COL} height={50} rx={8}
        fill={ERROR_SOFT} stroke={ERROR} strokeWidth={1.4} strokeDasharray="5 3"
      />
      <text x={cx(col)} y={y + 20} fontSize={12.5} fontWeight={700} fill={ERROR} textAnchor="middle">
        {title}
      </text>
      <text x={cx(col)} y={y + 38} fontSize={11.5} fill={INK} textAnchor="middle">
        {body}
      </text>
    </g>
  )
}

/* ────────────────────────── AS-IS ────────────────────────── */

const AS_IS_H = 372

function AsIs() {
  const laneA = 62      // HR 레인
  const laneB = 182     // 면접 조직 레인
  const boxA = laneA + 30
  const boxB = laneB + 30
  const midA = boxA + 33

  return (
    <svg viewBox={`0 0 ${W} ${AS_IS_H}`} width="100%" role="img" aria-labelledby="asis-t asis-d" className="block">
      <title id="asis-t">현행 면접일정 수립 프로세스</title>
      <desc id="asis-d">
        HR 이 엑셀로 명단을 정리해 각 조직에 메일로 보내고, 조직이 회신한 것을 다시 엑셀로 취합해
        수기로 일정을 배정합니다. 지연·취합 혼선·오류·재작업이 발생합니다.
      </desc>

      <Markers ns="as" />

      <text x={M} y={20} fontSize={16} fontWeight={700} fill={INK}>
        현행 (AS-IS)
      </text>
      <text x={M + 92} y={20} fontSize={12.5} fill={MUTED}>
        전 과정 수작업 · Excel + Email · 1회 16~48시간
      </text>

      {/* 되돌아감 — 변동이 생기면 ④ 로 회귀 */}
      <path
        d={`M${cx(5)},${laneA - 12} V38 H${cx(3)} V${boxA - 6}`}
        fill="none" stroke={MUTED} strokeWidth={1.6} strokeDasharray="5 4" markerEnd="url(#as-m)"
      />
      <text x={(cx(3) + cx(5)) / 2} y={32} fontSize={11.5} fill={MUTED} textAnchor="middle">
        지원자 추가·취소 / 조직 변경이 생기면 되돌아갑니다
      </text>

      {/* 레인 */}
      <rect x={M - 4} y={laneA} width={W - 2 * M + 8} height={112} rx={10} fill="#ffffff" stroke={LINE} />
      <text x={M + 6} y={laneA + 18} fontSize={11.5} fontWeight={700} fill={MUTED}>
        HR 인사 · 채용팀 (간사 1~2명)
      </text>

      <rect x={M - 4} y={laneB} width={W - 2 * M + 8} height={112} rx={10} fill="#ffffff" stroke={LINE} />
      <text x={M + 6} y={laneB + 18} fontSize={11.5} fontWeight={700} fill={MUTED}>
        면접 조직 · 면접위원 담당자
      </text>

      {/* HR 레인 */}
      <Box col={0} y={boxA} title="① 지원자 엑셀 정리" sub="명단 정리·가공" note="467명 · 54컬럼" />
      <Box col={1} y={boxA} title="② 각 조직에 전달" sub="정리된 명단 배포" />
      <Box col={3} y={boxA} title="④ 희망자 취합" sub="회신 엑셀 병합" note="8개 팀 · 109건" />
      <Box col={4} y={boxA} title="⑤ 면접 일정 분배" sub="조·요일·시간대 수기" note="전 과정 사람 판단" />
      <Box col={5} y={boxA} title="면접 일정표 확정" sub="요일 × 시간대 × 조" fill={SURFACE} stroke={LINE} />

      {/* 면접 조직 레인 */}
      <Box col={2} y={boxB} title="③ 면접 담당자 선별" sub="팀별 면접 희망자 회신" />

      {/* 흐름 */}
      <Arrow from={0} to={1} y={midA} label="Excel" marker="as-m" />
      <Arrow from={3} to={4} y={midA} label="Excel" marker="as-m" />
      <Arrow from={4} to={5} y={midA} label="수기 판단" marker="as-m" />

      {/* ② → ③ 로 내려갔다가 ③ → ④ 로 올라온다 */}
      <path
        d={`M${x(1) + COL},${midA} H${cx(2)} V${boxB - 8}`}
        fill="none" stroke={MUTED} strokeWidth={2} markerEnd="url(#as-m)"
      />
      <text x={cx(2) + 8} y={boxB - 22} fontSize={11.5} fill={MUTED}>
        Email · 메신저
      </text>
      <path
        d={`M${x(2) + COL},${boxB + 33} H${cx(3)} V${boxA + 72}`}
        fill="none" stroke={MUTED} strokeWidth={2} markerEnd="url(#as-m)"
      />
      <text x={cx(3) - 8} y={boxB + 20} fontSize={11.5} fill={MUTED} textAnchor="end">
        Email 회신
      </text>

      {/* 페인포인트 — 요구서 4쪽 */}
      <Pain col={2} y={306} title="지연" body="조직 회신 대기" />
      <Pain col={3} y={306} title="취합 혼선 · 속인화" body="누락 · 버전 혼선" />
      <Pain col={4} y={306} title="오류" body="중복 · 충돌 · 편중" />
      <Pain col={5} y={306} title="재작업" body="대부분 다시 편성" />
    </svg>
  )
}

/* ────────────────────────── TO-BE ────────────────────────── */

const TO_BE_H = 232

function ToBe() {
  const lane = 62
  const boxY = lane + 30
  const mid = boxY + 33

  return (
    <svg viewBox={`0 0 ${W} ${TO_BE_H}`} width="100%" role="img" aria-labelledby="tobe-t tobe-d" className="block">
      <title id="tobe-t">이 도구를 쓸 때의 프로세스</title>
      <desc id="tobe-d">
        팀이 포털에서 직접 신청하면 ①~④ 가 사라지고, ⑤ 는 브라우저가 자동으로 편성해
        역할별 화면으로 바로 전달됩니다. 엑셀과 메일 왕복이 없습니다.
      </desc>

      <Markers ns="tb" />

      <text x={M} y={20} fontSize={16} fontWeight={700} fill={CRIMSON}>
        이 도구 (TO-BE)
      </text>
      <text x={M + 118} y={20} fontSize={12.5} fill={MUTED}>
        브라우저에서 · 설치 없음 · 조건을 바꾸면 즉시 다시 편성
      </text>

      {/* 변경 대응 — 되돌아가지 않고 그 자리에서 다시 돈다 */}
      <path
        d={`M${cx(5)},${lane - 12} V38 H${cx(4)} V${boxY - 6}`}
        fill="none" stroke={SUCCESS} strokeWidth={1.6} strokeDasharray="5 4" markerEnd="url(#tb-s)"
      />
      <text x={(cx(4) + cx(5)) / 2} y={32} fontSize={11.5} fill={SUCCESS} textAnchor="middle">
        변동이 생겨도 앞으로 되돌아가지 않습니다
      </text>

      <rect x={M - 4} y={lane} width={W - 2 * M + 8} height={112} rx={10} fill="#ffffff" stroke={LINE} />
      <text x={M + 6} y={lane + 18} fontSize={11.5} fontWeight={700} fill={MUTED}>
        같은 앱 안에서 · 지원자 정보는 담당자 PC 를 벗어나지 않습니다
      </text>

      {/* ①②③④ 가 있던 자리에 포털 한 칸이 들어온다 */}
      <Box
        col={0} span={4} y={boxY}
        title="B. 면접 신청 포털 — 팀이 직접 신청"
        sub="지원자 검색 · 면접관 지정 · 취합까지 한 화면"
        note="① ② ③ ④ 가 사라집니다"
        fill={CRIMSON_SOFT} stroke={CRIMSON} strokeWidth={2}
      />
      <Box
        col={4} y={boxY}
        title="A. 자동 편성"
        sub="제약 ①② 위반 0건"
        note="⑤ 를 초 단위로"
        fill={CRIMSON_SOFT} stroke={CRIMSON} strokeWidth={2}
      />
      <Box
        col={5} y={boxY}
        title="역할별 자동 전달"
        sub="지원자 · 면접팀 · 면접관"
        fill={SUCCESS_SOFT} stroke={SUCCESS} strokeWidth={2}
      />

      <Arrow from={3} to={4} y={mid} tone={CRIMSON} marker="tb-c" />
      <Arrow from={4} to={5} y={mid} tone={SUCCESS} marker="tb-s" />

      {/* 사라진 것 */}
      <g>
        <rect x={M - 4} y={196} width={W - 2 * M + 8} height={30} rx={8} fill={SUCCESS_SOFT} stroke={SUCCESS} strokeWidth={1.4} />
        <text x={M + 14} y={216} fontSize={12.5} fill={INK}>
          <tspan fontWeight={700} fill={SUCCESS}>사라진 것</tspan>
          <tspan dx="8">엑셀 왕복 · 메일 회신 대기 · 수기 판단 · 전체 재편성</tspan>
          <tspan dx="26" fontWeight={700} fill={SUCCESS}>남는 것</tspan>
          <tspan dx="8">담당자가 조건을 정하고 결과를 확인하는 일</tspan>
        </text>
      </g>
    </svg>
  )
}

/* ────────────────────────── 묶음 ────────────────────────── */

export function ProcessMap() {
  return (
    <div className="space-y-3">
      <div className="portal-panel overflow-x-auto px-4 py-4">
        <div className="min-w-[860px]">
          <AsIs />
        </div>
      </div>

      <div className="portal-panel overflow-x-auto border-crimson px-4 py-4">
        <div className="min-w-[860px]">
          <ToBe />
        </div>
      </div>
    </div>
  )
}
