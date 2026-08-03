import { useEffect, useState, type ReactNode } from 'react'
import { Check, Copy, ExternalLink, FileQuestion, Save } from 'lucide-react'
import type { Placed, Result } from '@/core/schedule'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { nameOf } from '@/lib/mask'
import { generateMeetingQuestions, loadMeeting, saveMeetingMemo, type Memo, type Questions } from '@/lib/meetingApi'
import { teamAbbr } from '@/lib/teamColor'
import { cn } from '@/lib/utils'
import { DEMO_ACCESS, isPlaceholder, linkOf, type WebexLinks } from '@/lib/webex'

interface MeetingWorkspaceProps {
  readonly placed: Placed
  readonly result: Result
  readonly links: WebexLinks
  readonly masked: boolean
}

const VISIBLE_FIELDS: readonly (readonly [string, string])[] = [
  ['최종학력_학교명', '학교'],
  ['최종학력_주전공', '주전공'],
  ['최종학력_복수/부전공명', '복수·부전공'],
  ['최종학력_졸업구분', '졸업구분'],
  ['최종학력_졸업일', '졸업일'],
  ['1지망_조직', '1지망 조직'],
  ['1지망_직무', '1지망 직무'],
  ['1지망_지역', '1지망 지역'],
  ['R&D/N-R&D', 'R&D 구분'],
  ['1차서류 결과', '1차서류'],
]
const REIDENTIFYING = new Set(['최종학력_학교명', '최종학력_졸업일'])

/** "2026-08-03T08:00:12" → "8월 3일 08:00". 담당자가 읽는 자리에 ISO 를 그대로 두지 않는다 */
function draftedAt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso            // 못 읽으면 원문 — 지어내지 않는다
  const p2 = (n: number) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${p2(d.getHours())}:${p2(d.getMinutes())}`
}

/* 카드 한 장. 세로 flex 로 두는 이유 — 두 단으로 설 때 단끼리 아래끝을 맞추려면
   카드 안에 늘어나는 자리(질문 초안의 빈 상태 · 노트의 입력칸)가 있어야 한다. */
function WorkspaceSection({
  title,
  action,
  className,
  children,
}: {
  readonly title: string
  readonly action?: ReactNode
  readonly className?: string
  readonly children: ReactNode
}) {
  return (
    <section className={cn('portal-panel flex min-w-0 flex-col p-4', className)}>
      <div className="mb-3 flex min-h-10 items-center justify-between gap-3">
        <h3 className="text-[13px] font-bold tracking-[-0.02em]">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

export function MeetingWorkspace({ placed: p, result, links, masked }: MeetingWorkspaceProps) {
  const [memos, setMemos] = useState<readonly Memo[]>([])
  const [questions, setQuestions] = useState<Questions | null>(null)
  const [who, setWho] = useState(p.interviewers[0] ?? '')
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState<'questions' | 'memo' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    setError(null)
    setQuestions(null)
    setMemos([])
    setWho(p.interviewers[0] ?? '')
    setBusy(null)
    void loadMeeting(p.app.id)
      .then(data => {
        if (!active) return
        setMemos(data.memos)
        setQuestions(data.questions)
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : String(reason))
      })
    return () => {
      active = false
    }
  }, [p.app.id])

  useEffect(() => {
    setDraft(memos.find(memo => memo.interviewer === who)?.body ?? '')
  }, [who, memos])

  /* 「복사됨」은 잠깐만 남는다 — 다음 지원자로 넘어가면 흔적도 지운다 */
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1600)
    return () => window.clearTimeout(timer)
  }, [copied])
  useEffect(() => setCopied(false), [p.app.id])

  const generate = (force = false) => {
    setBusy('questions')
    setError(null)
    void generateMeetingQuestions(p.app.id, force)
      .then(setQuestions)
      .catch(reason => setError(reason instanceof Error ? reason.message : String(reason)))
      .finally(() => setBusy(null))
  }

  const save = () => {
    setBusy('memo')
    setError(null)
    void saveMeetingMemo({ id: p.app.id, interviewer: who, body: draft })
      .then(setMemos)
      .catch(reason => setError(reason instanceof Error ? reason.message : String(reason)))
      .finally(() => setBusy(null))
  }

  /* Webex 참가창은 링크·번호·비밀번호를 따로 묻는다 — 네 줄을 한 번에 집어 준다.
     클립보드를 못 쓰는 환경(비보안 컨텍스트)에서는 단추를 아예 내지 않는다.
     되지 않는 단추를 보여 주는 것이 없는 것보다 나쁘다. */
  const canCopy = typeof navigator !== 'undefined' && !!navigator.clipboard
  const copyAccess = () => {
    const text = [
      `${p.room + 1}조 면접방`,
      linkOf(links, p.room),
      `입장번호 ${DEMO_ACCESS.code}`,
      `비밀번호 ${DEMO_ACCESS.pw}`,
    ].join('\n')
    void navigator.clipboard.writeText(text).then(
      () => setCopied(true),
      () => setError('클립보드에 복사하지 못했습니다. 화면의 번호를 직접 선택해 복사하시면 됩니다.')
    )
  }

  const attrs = p.app.attrs ?? {}
  const rows = VISIBLE_FIELDS.filter(([key]) => attrs[key] !== null && attrs[key] !== undefined && attrs[key] !== '')
  const interviewers = p.app.iv?.length ? p.app.iv : p.interviewers.map(name => ({ t: '', n: name }))
  const date = result.dates[p.day]
  const time = result.times[p.slot]

  /* 단을 나누는 기준은 화면 폭이 아니라 **이 워크스페이스 자신의 폭**이다(@container).
     같은 컴포넌트가 ⑤ 면접 진행에서는 1000px 남짓, ② 편성 슬롯 드로어에서는 650px 안에
     들어간다. 화면 폭으로 나누면 넓은 모니터에서 드로어까지 두 단이 되어 글자가 접혔다. */
  return (
    <div className="@container min-w-0 space-y-4">
      <section className="portal-panel overflow-hidden">
        <div className="flex flex-wrap items-start gap-x-4 gap-y-3 px-4 py-4 @min-[520px]:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[18px] font-bold tracking-[-0.035em]">{nameOf(p.app.name, masked)}</h2>
              <Badge variant="muted">{p.edu}</Badge>
              {p.teams.length > 1 && <Badge variant="soft">합동 면접</Badge>}
            </div>
            <p className="tnum portal-copy mt-1 text-[11px] text-muted">
              {date?.label} · {time?.label} · {p.room + 1}조 · {p.teams.join(' + ')}
            </p>
          </div>
          <a
            href={linkOf(links, p.room)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-crimson px-4 text-[13px] font-bold text-white transition-colors hover:bg-crimson-hover"
          >
            면접방 입장
            <ExternalLink aria-hidden="true" size={15} />
          </a>
        </div>
        {/* 접속 띠 — 면접은 Webex 로 진행한다. 방 번호와 비밀번호는 들어갈 때 한 번 쓰고 마는
            정보라, 예전처럼 지원자 정보·질문·노트와 같은 크기의 카드로 세울 자리가 아니다.
            머리에 한 줄로 붙여 두면 필요할 때 늘 그 자리에 있고 본문 세 칸은 온전히 남는다. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-surface px-4 py-2.5 @min-[520px]:px-5">
          <dl className="tnum flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
            <div className="flex items-center gap-1.5">
              <dt className="text-muted">입장번호</dt>
              <dd className="font-bold">{DEMO_ACCESS.code}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="text-muted">비밀번호</dt>
              <dd className="font-bold">{DEMO_ACCESS.pw}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="text-muted">링크</dt>
              <dd className="text-muted">{isPlaceholder(links, p.room) ? '데모 링크 사용 중' : 'HR 등록 링크'}</dd>
            </div>
          </dl>
          {canCopy && (
            <Button variant="outline" size="sm" className="ml-auto min-h-8 shrink-0" onClick={copyAccess}>
              {copied ? <Check aria-hidden="true" size={13} /> : <Copy aria-hidden="true" size={13} />}
              {copied ? '복사됨' : '접속 정보 복사'}
            </Button>
          )}
        </div>
        {error && (
          <div className="portal-copy border-t border-error bg-error-soft px-4 py-3 text-[11px] text-error" role="alert">
            {error}
          </div>
        )}
      </section>

      {/* 왼쪽은 **읽는 것**(지원자 정보 · 질문 초안), 오른쪽은 **쓰는 것**(면접 노트).
          두 단은 아래끝이 맞는다 — 왼쪽은 질문 초안이, 오른쪽은 입력칸이 남는 높이를 먹는다.
          카드 넷이 제각각 끝나던 예전 배치는 같은 화면인데 눈금이 넷으로 읽혔다. */}
      <div className="grid min-w-0 items-stretch gap-4 @min-[700px]:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <WorkspaceSection title="지원자 정보">
            <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[11px]">
              {rows.map(([key, label]) => (
                <div key={key} className="col-span-2 grid grid-cols-subgrid">
                  <dt className="text-muted">{label}</dt>
                  <dd className={cn('portal-copy', masked && REIDENTIFYING.has(key) && 'text-muted')}>
                    {masked && REIDENTIFYING.has(key) ? '마스킹됨' : String(attrs[key])}
                  </dd>
                </div>
              ))}
              <div className="col-span-2 grid grid-cols-subgrid">
                <dt className="text-muted">면접관</dt>
                <dd className="flex flex-wrap gap-2">
                  {interviewers.map((interviewer, index) => (
                    <span key={`${interviewer.t}|${interviewer.n}|${index}`}>
                      {interviewer.t && <span className="mr-1 text-[11px] text-muted">{teamAbbr(interviewer.t)}</span>}
                      {nameOf(interviewer.n, masked)}
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
            <p className="portal-copy mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
              생년월일, 성별, 국적, 병역, 학점과 어학 정보는 이 면접 화면에 표시하지 않습니다.
            </p>
          </WorkspaceSection>

          <WorkspaceSection
            title="질문 초안"
            className="flex-1"
            action={
              questions && busy !== 'questions' ? (
                <Button size="sm" variant="outline" onClick={() => generate(true)}>
                  다시 생성
                </Button>
              ) : undefined
            }
          >
            {busy === 'questions' ? (
              <div
                className="flex flex-1 items-center justify-center gap-2.5 rounded-md bg-surface px-4 py-8 text-[11px] text-muted"
                role="status"
              >
                <Spinner />
                지원자 정보로 질문 초안을 만드는 중입니다.
              </div>
            ) : questions ? (
              <>
                <div className="portal-copy flex-1 whitespace-pre-wrap rounded-md bg-surface p-4 text-[11px] leading-relaxed">
                  {questions.body}
                </div>
                {/* 쓰는 모델 이름은 적지 않는다 — 담당자에게 필요한 것은 "언제 만든 초안인가"
                    뿐이고, 내부 구현(모델·제공사)을 화면에 밝히지 않는 것은 도움말 챗봇과 같은 규칙이다 */}
                <div className="tnum mt-2 text-[11px] text-muted">{draftedAt(questions.created_at)} 생성</div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center rounded-md border border-dashed border-line-strong px-4 py-6 text-center">
                <FileQuestion aria-hidden="true" className="text-muted" size={24} strokeWidth={1.7} />
                <p className="portal-copy mt-2 text-[11px] leading-relaxed text-muted">
                  전공, 학력, 지원 직무만 사용해 면접 질문 초안을 만듭니다.
                </p>
                <Button className="mt-3" onClick={() => generate()}>
                  질문 초안 생성
                </Button>
              </div>
            )}
          </WorkspaceSection>
        </div>

        <WorkspaceSection
          title="면접 노트"
          action={
            <Button size="sm" onClick={save} disabled={busy === 'memo' || !who}>
              {busy === 'memo' ? <Spinner className="size-3" /> : <Save aria-hidden="true" size={14} />}
              {busy === 'memo' ? '저장 중' : '저장'}
            </Button>
          }
        >
          <label className="text-[11px] font-bold" htmlFor={`memo-writer-${p.app.id}`}>
            작성 면접관
          </label>
          <Select id={`memo-writer-${p.app.id}`} className="mt-1.5" value={who} onChange={event => setWho(event.target.value)}>
            {p.interviewers.map(name => (
              <option key={name} value={name}>
                {nameOf(name, masked)}
              </option>
            ))}
          </Select>
          <label className="mt-3 block text-[11px] font-bold" htmlFor={`memo-body-${p.app.id}`}>
            기록
          </label>
          {/* 듣는 동안 치는 칸이라 남는 높이는 여기로 준다 — 단이 하나일 때도 최소 160px.
              위끝을 560px 에서 멈추는 이유: 질문 초안이 길게 생성되면 왼쪽 단이 길어지는데,
              그만큼 입력칸을 늘리면 한 화면에 안 들어오는 상자가 된다. */}
          <textarea
            id={`memo-body-${p.app.id}`}
            value={draft}
            onChange={event => setDraft(event.target.value)}
            rows={7}
            maxLength={4000}
            placeholder="지원자의 답변과 후속 확인 사항을 기록합니다."
            className="mt-1.5 max-h-[560px] min-h-40 w-full flex-1 resize-y rounded-md border border-line-strong bg-white px-3 py-2.5 text-[11px] leading-relaxed focus-visible:border-crimson focus-visible:outline-none"
          />
          {memos.length > 0 && (
            <ul className="mt-3 space-y-2 border-t border-line pt-3">
              {memos.map(memo => (
                <li key={memo.interviewer} className="rounded-md bg-surface px-3 py-2.5">
                  <div className="tnum flex flex-wrap justify-between gap-2 text-[11px] text-muted">
                    <strong className="text-ink">{nameOf(memo.interviewer, masked)}</strong>
                    <span>{memo.updated_at}</span>
                  </div>
                  <p className="portal-copy mt-1 whitespace-pre-wrap text-[11px] leading-relaxed">{memo.body}</p>
                </li>
              ))}
            </ul>
          )}
        </WorkspaceSection>
      </div>
    </div>
  )
}
