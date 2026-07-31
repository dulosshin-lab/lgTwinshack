import { useEffect, useState, type ReactNode } from 'react'
import { ExternalLink, FileQuestion, Save } from 'lucide-react'
import type { Placed, Result } from '@/core/schedule'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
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

function WorkspaceSection({ title, action, children }: { readonly title: string; readonly action?: ReactNode; readonly children: ReactNode }) {
  return (
    <section className="portal-panel min-w-0 p-4">
      <div className="mb-3 flex min-h-10 items-center justify-between gap-3">
        <h3 className="text-[15px] font-bold tracking-[-0.02em]">{title}</h3>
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

  const attrs = p.app.attrs ?? {}
  const rows = VISIBLE_FIELDS.filter(([key]) => attrs[key] !== null && attrs[key] !== undefined && attrs[key] !== '')
  const interviewers = p.app.iv?.length ? p.app.iv : p.interviewers.map(name => ({ t: '', n: name }))
  const date = result.dates[p.day]
  const time = result.times[p.slot]

  return (
    <div className="min-w-0 space-y-4">
      <section className="portal-panel overflow-hidden">
        <div className="flex flex-wrap items-start gap-4 px-4 py-4 sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[22px] font-bold tracking-[-0.035em]">{nameOf(p.app.name, masked)}</h2>
              <Badge variant="muted">{p.edu}</Badge>
              {p.teams.length > 1 && <Badge variant="soft">합동 면접</Badge>}
            </div>
            <p className="tnum portal-copy mt-1 text-[13px] text-muted">
              {date?.label} · {time?.label} · {p.room + 1}조 · {p.teams.join(' + ')}
            </p>
          </div>
          <a
            href={linkOf(links, p.room)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-crimson px-4 text-[13px] font-semibold text-white transition-colors hover:bg-crimson-hover"
          >
            면접방 입장
            <ExternalLink aria-hidden="true" size={15} />
          </a>
        </div>
        {error && (
          <div className="portal-copy border-t border-error bg-error-soft px-4 py-3 text-[12px] text-error" role="alert">
            {error}
          </div>
        )}
      </section>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <WorkspaceSection title={`${p.room + 1}조 접속 정보`}>
            <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[13px]">
              <dt className="text-muted">입장번호</dt>
              <dd className="tnum font-semibold">{DEMO_ACCESS.code}</dd>
              <dt className="text-muted">비밀번호</dt>
              <dd className="font-semibold">{DEMO_ACCESS.pw}</dd>
              <dt className="text-muted">링크 상태</dt>
              <dd>{isPlaceholder(links, p.room) ? '데모 링크 사용 중' : 'HR 등록 링크'}</dd>
            </dl>
          </WorkspaceSection>

          <WorkspaceSection title="지원자 정보">
            <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[13px]">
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
        </div>

        <div className="min-w-0 space-y-4">
          <WorkspaceSection
            title="질문 초안"
            action={
              questions && busy !== 'questions' ? (
                <Button size="sm" variant="outline" onClick={() => generate(true)}>
                  다시 생성
                </Button>
              ) : undefined
            }
          >
            {busy === 'questions' ? (
              <div className="rounded-md bg-surface px-4 py-8 text-center text-[13px] text-muted" role="status">
                지원자 정보로 질문 초안을 만드는 중입니다.
              </div>
            ) : questions ? (
              <>
                <div className="portal-copy whitespace-pre-wrap rounded-md bg-surface p-4 text-[13px] leading-relaxed">
                  {questions.body}
                </div>
                <div className="tnum mt-2 text-[11px] text-muted">
                  {questions.model} · {questions.created_at}
                </div>
              </>
            ) : (
              <div className="rounded-md border border-dashed border-line-strong px-4 py-6 text-center">
                <FileQuestion aria-hidden="true" className="mx-auto text-muted" size={24} strokeWidth={1.7} />
                <p className="portal-copy mt-2 text-[12px] leading-relaxed text-muted">
                  전공, 학력, 지원 직무만 사용해 면접 질문 초안을 만듭니다.
                </p>
                <Button className="mt-3" onClick={() => generate()}>
                  질문 초안 생성
                </Button>
              </div>
            )}
          </WorkspaceSection>

          <WorkspaceSection
            title="면접 노트"
            action={
              <Button size="sm" onClick={save} disabled={busy === 'memo' || !who}>
                <Save aria-hidden="true" size={14} />
                {busy === 'memo' ? '저장 중' : '저장'}
              </Button>
            }
          >
            <label className="text-[12px] font-semibold" htmlFor={`memo-writer-${p.app.id}`}>
              작성 면접관
            </label>
            <Select id={`memo-writer-${p.app.id}`} className="mt-1.5" value={who} onChange={event => setWho(event.target.value)}>
              {p.interviewers.map(name => (
                <option key={name} value={name}>
                  {nameOf(name, masked)}
                </option>
              ))}
            </Select>
            <label className="mt-3 block text-[12px] font-semibold" htmlFor={`memo-body-${p.app.id}`}>
              기록
            </label>
            <textarea
              id={`memo-body-${p.app.id}`}
              value={draft}
              onChange={event => setDraft(event.target.value)}
              rows={7}
              maxLength={4000}
              placeholder="지원자의 답변과 후속 확인 사항을 기록하세요."
              className="mt-1.5 min-h-40 w-full resize-y rounded-md border border-line-strong bg-white px-3 py-2.5 text-[13px] leading-relaxed focus-visible:border-crimson focus-visible:outline-none"
            />
            {memos.length > 0 && (
              <ul className="mt-3 space-y-2 border-t border-line pt-3">
                {memos.map(memo => (
                  <li key={memo.interviewer} className="rounded-md bg-surface px-3 py-2.5">
                    <div className="tnum flex flex-wrap justify-between gap-2 text-[11px] text-muted">
                      <strong className="text-ink">{nameOf(memo.interviewer, masked)}</strong>
                      <span>{memo.updated_at}</span>
                    </div>
                    <p className="portal-copy mt-1 whitespace-pre-wrap text-[12px] leading-relaxed">{memo.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </WorkspaceSection>
        </div>
      </div>
    </div>
  )
}
