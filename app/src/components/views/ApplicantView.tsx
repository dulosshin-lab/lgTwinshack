import { useMemo, useState } from 'react'
import { CalendarDays, CheckCircle2, Clock3, ExternalLink, MapPin, UsersRound, Video } from 'lucide-react'
import type { Block, Result } from '@/core/schedule'
import { Badge } from '@/components/ui/badge'
import { Select } from '@/components/ui/input'
import { nameOf } from '@/lib/mask'
import { isPlaceholder, linkOf, type WebexLinks } from '@/lib/webex'

interface ApplicantViewProps {
  readonly result: Result
  readonly blocks: readonly Block[]
  readonly links: WebexLinks
  readonly masked: boolean
}

export function ApplicantView({ result, blocks, links, masked }: ApplicantViewProps) {
  const placed = useMemo(
    () => [...result.placed].sort((a, b) => a.day - b.day || a.slot - b.slot || a.room - b.room),
    [result]
  )
  const [selectedId, setSelectedId] = useState<number | null>(placed[0]?.app.id ?? null)
  const selected = placed.find(item => item.app.id === selectedId) ?? placed[0]

  if (!selected) {
    return (
      <div className="portal-panel px-5 py-12 text-center">
        <CalendarDays aria-hidden="true" className="mx-auto text-muted" size={28} />
        <h2 className="mt-3 text-[18px] font-bold">배정된 면접 일정이 없습니다</h2>
        <p className="portal-copy mt-1 text-[11px] text-muted">HR 담당자의 일정 확정 안내를 확인해 주시기 바랍니다.</p>
      </div>
    )
  }

  const block = blocks.find(item => item.apps.some(p => p.app.id === selected.app.id))
  const date = result.dates[selected.day]
  const time = result.times[selected.slot]
  const major = selected.app.attrs?.['최종학력_주전공']

  return (
    <div className="mx-auto max-w-[980px] space-y-4">
      <section data-tour="my-pick" className="portal-panel flex flex-wrap items-end gap-4 p-4 sm:p-5">
        <div className="min-w-[220px] flex-1">
          <label htmlFor="demo-applicant" className="text-[11px] font-bold">
            데모 지원자 선택
          </label>
          <p className="portal-copy mt-0.5 text-[11px] text-muted">실제 서비스에서는 로그인한 본인 일정만 표시됩니다.</p>
        </div>
        <Select
          id="demo-applicant"
          className="w-full sm:w-[320px]"
          value={selected.app.id}
          onChange={event => setSelectedId(Number(event.target.value))}
        >
          {placed.map(item => (
            <option key={item.app.id} value={item.app.id}>
              {nameOf(item.app.name, masked)} · {item.app.id} · {item.edu}
            </option>
          ))}
        </Select>
      </section>

      <section data-tour="my-when" className="portal-panel overflow-hidden">
        <div className="border-b border-line bg-crimson-soft px-5 py-4 sm:px-7">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>면접 일정 확정</Badge>
            {selected.teams.length > 1 && <Badge variant="soft">합동 면접</Badge>}
          </div>
          <h2 className="portal-copy mt-4 text-[18px] font-bold tracking-[-0.04em]">
            {nameOf(selected.app.name, masked)}님의
            <br className="sm:hidden" /> 면접 일정입니다
          </h2>
          <p className="portal-copy mt-2 text-[11px] leading-relaxed text-muted">
            면접 시작 10분 전까지 접속해 주시기 바랍니다. 본인 확인이 가능한 신분증도 함께 준비해 주십시오.
          </p>
        </div>

        <div className="grid gap-px bg-line sm:grid-cols-2">
          <div className="bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2 text-[11px] font-bold text-muted">
              <CalendarDays aria-hidden="true" size={17} />
              면접 날짜
            </div>
            <div className="tnum mt-2 text-[18px] font-bold tracking-[-0.03em]">{date?.label}</div>
            <div className="mt-1 text-[11px] text-muted">{selected.day + 1}일차 일정</div>
          </div>
          <div className="bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2 text-[11px] font-bold text-muted">
              <Clock3 aria-hidden="true" size={17} />
              면접 시간
            </div>
            <div className="tnum mt-2 text-[18px] font-bold tracking-[-0.03em]">{time?.label}</div>
            <div className="mt-1 text-[11px] text-muted">
              {block ? `입장 블록 ${block.slotFrom + 1}~${block.slotTo + 1}세션` : '개별 면접 세션'}
            </div>
          </div>
          <div className="bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2 text-[11px] font-bold text-muted">
              <MapPin aria-hidden="true" size={17} />
              면접 조
            </div>
            <div className="mt-2 text-[18px] font-bold tracking-[-0.03em]">{selected.room + 1}조</div>
            <div className="mt-1 text-[11px] text-muted">{selected.edu}{major ? ` · ${String(major)}` : ''}</div>
          </div>
          <div className="bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2 text-[11px] font-bold text-muted">
              <UsersRound aria-hidden="true" size={17} />
              참여 팀
            </div>
            <div className="portal-copy mt-2 text-[18px] font-bold tracking-[-0.025em]">{selected.teams.join(' + ')}</div>
            <div className="mt-1 text-[11px] text-muted">{selected.teams.length > 1 ? '여러 팀이 함께 참여합니다' : '단일 팀 면접입니다'}</div>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-line px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div>
            <div className="flex items-center gap-2 text-[13px] font-bold">
              <Video aria-hidden="true" size={18} />
              온라인 면접방
            </div>
            <p className="portal-copy mt-1 text-[11px] text-muted">
              {isPlaceholder(links, selected.room) ? '현재 데모용 Webex 링크가 연결되어 있습니다.' : 'HR 이 등록한 면접 링크입니다.'}
            </p>
          </div>
          <a
            href={linkOf(links, selected.room)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-crimson px-5 text-[13px] font-bold text-white transition-colors hover:bg-crimson-hover"
          >
            면접방 입장
            <ExternalLink aria-hidden="true" size={16} />
          </a>
        </div>
      </section>

      <section data-tour="my-check" className="portal-panel p-5 sm:p-6">
        <h2 className="text-[18px] font-bold">면접 전 확인</h2>
        <ul className="portal-copy mt-3 grid gap-3 text-[11px] text-muted sm:grid-cols-3">
          {[
            '카메라와 마이크를 미리 확인해 주십시오.',
            '조용하고 밝은 장소에서 접속해 주십시오.',
            '면접 시작 10분 전까지 입장해 주십시오.',
          ].map(item => (
            <li key={item} className="flex gap-2">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 shrink-0 text-muted" size={16} />
              {item}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
