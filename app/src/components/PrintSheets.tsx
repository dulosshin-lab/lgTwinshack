import { ArrowLeft, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { type Placed, type Result } from '@/core/schedule'
import { nameOf } from '@/lib/mask'
import { isPlaceholder, linkOf, type WebexLinks } from '@/lib/webex'

interface Props {
  result: Result
  links: WebexLinks
  masked: boolean
  onClose: () => void
}

/* 인쇄용 진행표 — 면접 당일 운영 문서를 버튼 하나로 만든다.
   ────────────────────────────────────────────────────────────────────────
   지금은 간사가 편성 결과를 보고 방별 진행표와 위원 개인표를 손으로 다시 만든다.
   여기서는 화면이 곧 문서다: 미리보기로 보이는 그대로 A4 로 나간다.

     · 방별 진행표  — 날짜 × 조. 진행요원이 문 앞에 붙이는 종이
     · 위원 개인표  — 면접위원마다 자기 일정 한 장

   화면 데이터로만 만든다 — 서버도 파일 생성 라이브러리도 없다. window.print() 가 전부다.
   개인정보 마스킹이 켜져 있으면 인쇄물에도 그대로 적용된다. */

const cellCls = 'border border-line-strong px-2 py-1.5 text-left align-top'

/** 지원자 한 명의 팀·면접관 짝 목록 — 카드 칩과 같은 근거(app.iv)를 쓴다 */
function ivLines(p: Placed): string[] {
  const pairs = (p.app.iv ?? []).filter(x => p.teams.includes(x.t))
  if (!pairs.length) return p.teams
  const byTeam = new Map<string, string[]>()
  for (const { t, n } of pairs) byTeam.set(t, [...(byTeam.get(t) ?? []), n])
  return [...byTeam.entries()].map(([t, ns]) => `${t} — ${ns.join(', ')}`)
}

function RoomSheet({ result, day, room, links, masked }: {
  result: Result
  day: number
  room: number
  links: WebexLinks
  masked: boolean
}) {
  const rows = result.placed
    .filter(p => p.day === day && p.room === room)
    .sort((a, b) => a.slot - b.slot)
  if (!rows.length) return null

  return (
    <section className="portal-panel mb-4 break-inside-avoid p-5 print:mb-0 print:break-after-page print:rounded-none print:border-0 print:p-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-ink pb-2">
        <h3 className="text-[17px] font-bold">
          {result.dates[day]?.label ?? `${day + 1}일차`} · {room + 1}조 진행표
        </h3>
        <span className="text-[11px] text-muted">
          {rows.length}건 · Webex {linkOf(links, room)}
          {isPlaceholder(links, room) && ' (샘플)'}
        </span>
      </div>
      <table className="mt-3 w-full border-collapse text-[12px]">
        <thead>
          <tr className="bg-surface text-[11px]">
            <th className={cellCls} style={{ width: '16%' }}>시간</th>
            <th className={cellCls} style={{ width: '22%' }}>지원자</th>
            <th className={cellCls}>참여 팀 · 면접관</th>
            <th className={cellCls} style={{ width: '14%' }}>비고</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(p => (
            <tr key={p.app.id} className="break-inside-avoid">
              <td className={`${cellCls} tabular-nums`}>{result.times[p.slot]?.label ?? `세션 ${p.slot + 1}`}</td>
              <td className={cellCls}>
                <b>{nameOf(p.app.name, masked)}</b>
                <span className="ml-1 text-muted">{p.edu}</span>
              </td>
              <td className={cellCls}>
                {ivLines(p).map(line => (
                  <div key={line}>{line}</div>
                ))}
              </td>
              <td className={cellCls}>{p.teams.length > 1 ? `합동 ${p.teams.length}팀` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function InterviewerSheet({ result, name, rows, masked }: {
  result: Result
  name: string
  rows: Placed[]
  masked: boolean
}) {
  return (
    <section className="portal-panel mb-4 break-inside-avoid p-5 print:mb-4 print:rounded-none">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-ink pb-2">
        <h3 className="text-[15px] font-bold">{nameOf(name, masked)} 위원 일정표</h3>
        <span className="text-[11px] text-muted">면접 {rows.length}건</span>
      </div>
      <table className="mt-3 w-full border-collapse text-[12px]">
        <thead>
          <tr className="bg-surface text-[11px]">
            <th className={cellCls} style={{ width: '24%' }}>날짜</th>
            <th className={cellCls} style={{ width: '18%' }}>시간</th>
            <th className={cellCls} style={{ width: '10%' }}>조</th>
            <th className={cellCls}>지원자</th>
            <th className={cellCls} style={{ width: '24%' }}>팀</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(p => (
            <tr key={`${p.day}-${p.slot}-${p.app.id}`} className="break-inside-avoid">
              <td className={cellCls}>{result.dates[p.day]?.label ?? `${p.day + 1}일차`}</td>
              <td className={`${cellCls} tabular-nums`}>{result.times[p.slot]?.label ?? `세션 ${p.slot + 1}`}</td>
              <td className={`${cellCls} tabular-nums`}>{p.room + 1}조</td>
              <td className={cellCls}>
                {nameOf(p.app.name, masked)} <span className="text-muted">{p.edu}</span>
              </td>
              <td className={cellCls}>{p.teams.join(' · ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export function PrintSheets({ result, links, masked, onClose }: Props) {
  /* 위원별 일정 — placed 의 면접관 명단에서 뒤집어 모은다 (별도 명부 불필요) */
  const byIv = new Map<string, Placed[]>()
  for (const p of result.placed)
    for (const n of p.interviewers) byIv.set(n, [...(byIv.get(n) ?? []), p])
  const interviewers = [...byIv.entries()]
    .map(([n, rows]) => [n, rows.sort((a, b) => a.day - b.day || a.slot - b.slot)] as const)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))

  const roomSheets: { day: number; room: number }[] = []
  for (let day = 0; day < result.totalDays; day++)
    for (let room = 0; room < result.cfg.rooms; room++)
      if (result.placed.some(p => p.day === day && p.room === room)) roomSheets.push({ day, room })

  return (
    <div data-print-sheets>
      <div className="no-print portal-panel mb-4 flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-bold">인쇄용 진행표</div>
          <p className="portal-copy mt-0.5 text-[12px] text-muted">
            방별 진행표 {roomSheets.length}장 · 위원 개인표 {interviewers.length}장 — 보이는 그대로 A4 로 나갑니다.
            {masked ? ' 개인정보 마스킹이 적용된 상태입니다.' : ' 마스킹을 켜면 인쇄물에도 적용됩니다.'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onClose}>
          <ArrowLeft aria-hidden="true" size={14} />
          편성 화면으로
        </Button>
        <Button size="sm" data-print-run onClick={() => window.print()}>
          <Printer aria-hidden="true" size={14} />
          인쇄
        </Button>
      </div>

      <h2 className="portal-section-title mb-2">방별 진행표</h2>
      {roomSheets.map(({ day, room }) => (
        <RoomSheet key={`${day}-${room}`} result={result} day={day} room={room} links={links} masked={masked} />
      ))}

      <h2 className="portal-section-title mb-2 mt-6 print:break-before-page">면접위원 개인표</h2>
      <div className="grid gap-0 md:grid-cols-2 md:gap-3 print:block">
        {interviewers.map(([name, rows]) => (
          <InterviewerSheet key={name} result={result} name={name} rows={rows} masked={masked} />
        ))}
      </div>
    </div>
  )
}
