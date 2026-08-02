import {
  useEffect, useRef, useState,
  type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode,
} from 'react'
import { UsersRound } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import type { RouteKey } from '@/lib/route'
import { TEAMS, usePortal } from '@/lib/usePortal'
import {
  buildSchedulerExport, excelDate, type PortalCandidate, type PortalRequest,
} from '@/lib/portalCore'
import {
  attrOf, gpaOf, langOf, readColWidths, saveColWidths,
  DEFAULT_COL_WIDTH, MIN_COL_WIDTH,
  type PortalColumnKey, type PortalSort, type PortalSortKey,
} from '@/lib/portalColumns'

/* ① 신청 포털 화면 — 업무 순서가 곧 화면 구성이다.
   ────────────────────────────────────────────────────────────────────────
   「HR 화면」이 기본이다. ① 명단 엑셀 업로드 → ② 「각 조직에 전달」 → ③ 현황 → ④ 취합 마감,
   이 네 단계가 위에서 아래로 보인다. 전달하기 전에는 「팀 화면」이 목록을 감춘다 —
   아직 정리 중인 명단이 각 팀에 새어 나가지 않게 하려는 것이자,
   "HR 이 먼저, 팀이 나중" 이라는 순서를 화면이 스스로 말하게 하려는 것이다.

   팀은 희망자를 고른 뒤 「희망자 선택 완료」로 자기 팀을 잠그고, 필요하면 스스로 다시 연다.
   HR 은 마지막에 「희망자 취합 마감」으로 전 팀을 한 번에 잠그고 ② 편성으로 넘어간다.
   잠금도 마감도 협업 신호일 뿐이라 ② 편성은 둘과 무관하게 모든 신청을 읽는다.

   데이터·저장은 전부 usePortal 이 맡는다. 여기는 그리기와 폼만 한다. */

interface PortalViewProps {
  /** HR 화면 / 팀 화면 — 상단 제목(PortalShell)도 이걸 따라 바뀌므로 App 이 들고 있다 */
  readonly role: 'team' | 'hr'
  readonly onRoleChange: (role: 'team' | 'hr') => void
  /** 4단계 「② 일정 편성으로 이동」 — 라우트 이동은 App 의 navigate 가 한다 (window.location 을 직접 건드리지 않는다) */
  readonly onNavigate: (route: RouteKey) => void
}

const nf = (n: number) => n.toLocaleString('ko-KR')

/** 업로드 결과 카드에 남길 것 — 무엇을 몇 명 읽었고, 무엇을 정리했는가 */
interface UploadResult {
  file: string
  count: number
  warnings: number
  dropped: number
}

/* 지원자 속성을 꺼내는 길(attrOf·gpaOf·langOf)은 lib/portalColumns 에 있다 —
   표가 그리는 값과 표를 세우는 값이 어긋나면 순서가 곧 거짓말이 되기 때문이다. */

/**
 * 상세의 항목 목록 — 명부에 있는 것만 편다.
 * 샘플 명단은 5~6칸, 취합파일 명부는 인적·지원·학력·어학까지 20여 칸이 나온다.
 */
function detailGroups(candidate: PortalCandidate): [string, [string, unknown][]][] {
  const a = (name: string) => attrOf(candidate, name)
  const date = (v: unknown) => (v === null ? null : String(excelDate(v)))
  const lang = (n: number) => {
    const parts = [a(`공인어학성적${n}_언어`), a(`공인어학성적${n}_시험명`), a(`공인어학성적${n}_점수/등급`)].filter(Boolean)
    const got = date(a(`공인어학성적${n}_취득일자`))
    return parts.length ? parts.join(' ') + (got ? ` (${got})` : '') : null
  }
  const groups: [string, [string, unknown][]][] = [
    ['기본 정보', [
      ['지원자 번호', candidate.id],
      ['생년월일', date(a('생년월일'))],
      ['나이', a('나이')],
      ['성별', a('성별')],
      ['국적', a('국적')],
      ['병역', a('병역구분') ? [a('병역구분'), a('계급')].filter(Boolean).join(' · ') : null],
      ['복무 종료일', date(a('복무 종료일'))],
    ]],
    ['지원 정보', [
      ['1지망 조직', a('1지망_조직')],
      ['지원 분야', candidate.appliedRole],
      ['희망 지역', a('1지망_지역')],
      ['R&D 구분', a('R&D/N-R&D')],
      ['직무 코드', a('직무')],
      ['1차 서류', a('1차서류 결과')],
      ['이전 지원 횟수', a('이전 지원 전체 횟수')],
      ['연구 분야', a('연구분야')],
    ]],
    ['학력', [
      ['최종 학력', candidate.educationLevel],
      ['학교', candidate.school],
      ['전공', candidate.major],
      ['복수/부전공', a('최종학력_복수/부전공명')],
      ['졸업 구분', a('최종학력_졸업구분')],
      ['졸업일', date(a('최종학력_졸업일'))],
      ['환산 학점', a('최종학력_환산학점')],
      ['전공 학점', a('최종학력_전공환산학점')],
      ['지도교수', a('지도교수')],
    ]],
    ['어학·자격·수상', [
      ['어학 1', lang(1)],
      ['어학 2', lang(2)],
      ['수상·자격증', candidate.awards.length ? candidate.awards.join(', ') : null],
    ]],
    ['기타', [
      ['타겟랩', a('타겟랩여부')],
      ['LG Aimers', a('LG Aimers')],
      ['러브지니', a('러브지니')],
      ['보훈청 추천', a('보훈청 추천')],
    ]],
  ]
  return groups
    .map(([title, items]): [string, [string, unknown][]] => [
      title,
      items.filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== ''),
    ])
    .filter(([, items]) => items.length > 0)
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** "8월 2일 14:30" — 전달·완료 시각. 24시간제로 굳혀 오전/오후를 되짚는 수고를 없앤다 */
function formatWhen(value: string): string {
  const d = new Date(value)
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** "14:30" — 팀별 표의 상태 열은 좁아서 시각만 붙인다 */
function formatClock(value: string): string {
  const d = new Date(value)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function Avatar({ id, large }: { id: string; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-crimson-soft font-bold text-crimson',
        large ? 'size-10 text-[11px]' : 'size-7 text-[10px]',
      )}
    >
      {id.slice(-2)}
    </span>
  )
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-[11px] font-bold">{label}</label>
      {children}
    </div>
  )
}

export function PortalView({ role, onRoleChange, onNavigate }: PortalViewProps) {
  const p = usePortal()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [ivText, setIvText] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  /* 업로드 결과는 토스트가 아니라 카드로 남긴다 — 몇 명을 읽었고 무엇을 정리했는지가
     다음 단계(「각 조직에 전달」)를 누를지 판단하는 근거이기 때문이다 */
  const [upload, setUpload] = useState<UploadResult | null>(null)
  const [toast, setToast] = useState<{ msg: string; error: boolean } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const fileRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  const showToast = (msg: string, error = false) => {
    clearTimeout(toastTimer.current)
    setToast({ msg, error })
    toastTimer.current = setTimeout(() => setToast(null), 3200)
  }
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  const locked = p.lockedAt !== null
  const selected = selectedId ? p.candidates.find(c => c.id === selectedId) ?? null : null
  const myRequest = (candidateId: string): PortalRequest | undefined =>
    p.requests.find(r => r.candidateId === candidateId && r.teamId === p.team.id)

  const openCandidate = (candidate: PortalCandidate) => {
    setSelectedId(candidate.id)
    setIvText(myRequest(candidate.id)?.interviewers.join(', ') ?? '')
    setFormError(null)
  }
  const closeDialog = () => { setSelectedId(null); setFormError(null) }

  useEffect(() => {
    if (selectedId) dialogRef.current?.focus()
  }, [selectedId])

  const onSave = async (event: FormEvent) => {
    event.preventDefault()
    if (!selected) return
    setSaving(true)
    try {
      await p.saveRequest(selected, ivText)
      closeDialog()
      showToast(`${selected.name}을(를) ${p.team.name} 면접 대상으로 저장했습니다.`)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '신청을 저장하지 못했습니다. 다시 시도해 주세요.')
    } finally {
      setSaving(false)
    }
  }

  const onCancel = async () => {
    if (!selected || !myRequest(selected.id)) return
    try {
      await p.cancelRequest(selected.id)
      closeDialog()
      showToast(`${selected.name}의 ${p.team.name} 신청을 취소했습니다.`)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '신청을 취소하지 못했습니다. 다시 시도해 주세요.')
    }
  }

  const onImport = async (file: File) => {
    try {
      const { count, warnings, dropped } = await p.importRoster(file)
      setUpload({ file: file.name, count, warnings: warnings.length, dropped })
    } catch (error) {
      setUpload(null)
      showToast(error instanceof Error ? error.message : '엑셀을 읽지 못했습니다.', true)
    }
  }

  const onLoadSample = async () => {
    try {
      const { count, dropped } = await p.loadSample()
      setUpload({ file: '샘플 명단', count, warnings: 0, dropped })
    } catch (error) {
      showToast(error instanceof Error ? error.message : '샘플 명단을 불러오지 못했습니다.', true)
    }
  }

  const onPublish = async () => {
    try {
      await p.publish()
      showToast(`지원자 ${nf(p.candidates.length)}명을 각 조직에 전달했습니다.`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '전달하지 못했습니다.', true)
    }
  }

  const onFinish = async () => {
    try {
      await p.finishTeam()
      showToast(`${p.team.name}의 희망자 선택을 마쳤습니다.`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '선택 완료를 기록하지 못했습니다.', true)
    }
  }

  const onReopen = async () => {
    try {
      await p.reopenTeam()
      showToast(`${p.team.name}의 선택을 다시 열었습니다.`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '선택을 다시 열지 못했습니다.', true)
    }
  }

  /* 마감은 되돌릴 수 있지만, 아직 고르는 중인 팀의 손을 멈추게 하는 일이다 —
     남은 팀 수를 밝히고 한 번 되묻는다. 취소하면 아무 일도 일어나지 않는다 */
  const onClose = async () => {
    const pending = TEAMS.filter(({ id }) => !p.flow.locked[id]).length
    if (
      pending > 0 &&
      !confirm(
        `아직 「선택 중」인 팀이 ${pending}팀 있습니다.\n` +
        '마감하면 그 팀은 더 이상 희망자를 고를 수 없습니다.\n\n마감할까요?',
      )
    ) return

    try {
      await p.closeCollection()
      showToast('희망자 취합을 마감했습니다 — 이제 ② 일정 편성으로 넘어갑니다.')
    } catch (error) {
      showToast(error instanceof Error ? error.message : '마감하지 못했습니다.', true)
    }
  }

  const onReopenCollection = async () => {
    try {
      await p.reopenCollection()
      showToast('마감을 해제했습니다 — 고칠 팀은 「선택 다시 열기」를 눌러 주세요.')
    } catch (error) {
      showToast(error instanceof Error ? error.message : '마감을 해제하지 못했습니다.', true)
    }
  }

  if (p.loadError) {
    return (
      <div className="portal-panel px-5 py-12 text-center" role="alert">
        <div className="text-[13px] font-bold text-error">데모를 시작하지 못했습니다</div>
        <p className="portal-copy mt-2 text-[11px] text-muted">{p.loadError}</p>
      </div>
    )
  }

  return (
    <div>
      {/* HR/팀 전환 + 팀 선택 — 원래 포털 헤더에 있던 것을 페이지 안으로 옮겼다.
          상단 이동줄은 업무 순서 전용이라 여기에 섞지 않는다 */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div
          data-tour="portal-roles"
          role="tablist"
          aria-label="사용자 화면 전환"
          className="flex items-center gap-1 rounded-md border border-line bg-surface p-1"
        >
          {([['hr', 'HR 화면'], ['team', '팀 화면']] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={role === id}
              data-portal-role={id}
              onClick={() => onRoleChange(id)}
              className={cn(
                'min-h-10 rounded-sm px-4 text-[11px] font-bold transition-colors',
                role === id ? 'bg-crimson text-white' : 'text-muted hover:bg-white hover:text-ink',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {role === 'team' && (
          <label className="flex items-center gap-1.5">
            <UsersRound aria-hidden="true" size={15} className="text-crimson" />
            <span className="sr-only">현재 팀</span>
            <Select
              data-tour="portal-team"
              data-portal-team
              value={p.teamId}
              onChange={e => p.setTeamId(e.target.value)}
              className="w-auto min-w-[160px]"
            >
              {TEAMS.map(({ id, name }) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </Select>
          </label>
        )}
      </div>
      {/* 파일 입력은 화면 밖에 숨긴다 — 버튼이 대신 누른다 */}
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx"
        className="hidden"
        onChange={e => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void onImport(file)
        }}
      />

      {!p.ready ? (
        <div className="portal-panel flex items-center justify-center gap-2.5 px-5 py-12 text-[11px] text-muted" role="status">
          <Spinner />
          지원자 데이터를 불러오는 중입니다.
        </div>
      ) : role === 'hr' ? (
        <HrScreen
          p={p}
          upload={upload}
          onPickFile={() => fileRef.current?.click()}
          onLoadSample={() => void onLoadSample()}
          onPublish={() => void onPublish()}
          onClose={() => void onClose()}
          onReopenCollection={() => void onReopenCollection()}
          onGoAdmin={() => onNavigate('admin')}
        />
      ) : (
        <TeamScreen
          p={p}
          locked={locked}
          onOpen={openCandidate}
          myRequest={myRequest}
          onFinish={() => void onFinish()}
          onReopen={() => void onReopen()}
        />
      )}

      {/* 지원자 상세 + 신청 폼 */}
      {selected && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center p-4" data-portal-dialog>
          <div className="absolute inset-0 bg-ink/45" onClick={closeDialog} aria-hidden="true" />
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="portal-dialog-title"
            className="portal-panel relative flex max-h-[88dvh] w-full max-w-[720px] flex-col overflow-hidden bg-white shadow-xl outline-none"
            onKeyDown={e => { if (e.key === 'Escape') closeDialog() }}
          >
            <form className="flex min-h-0 flex-col" onSubmit={e => void onSave(e)}>
              <div className="flex items-center justify-between border-b border-line px-5 py-3">
                <h2 id="portal-dialog-title" className="text-[13px] font-bold">
                  {locked ? '지원자 상세' : '지원자 상세 및 면접 신청'}
                </h2>
                <button
                  type="button"
                  onClick={closeDialog}
                  aria-label="상세 닫기"
                  className="flex size-7 items-center justify-center rounded-sm text-muted hover:bg-surface hover:text-ink"
                >
                  ×
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                <div className="flex items-center gap-3">
                  <Avatar id={selected.id} large />
                  <div>
                    <h3 className="text-[13px] font-bold">{selected.name}</h3>
                    <p className="text-[11px] text-muted">{selected.id} · {selected.school}</p>
                  </div>
                </div>

                <div data-portal-detail>
                  {detailGroups(selected).map(([title, items]) => (
                    <div key={title} className="mt-4" data-portal-detail-section>
                      <h4 className="border-b border-line pb-1.5 text-[11px] font-bold text-muted">{title}</h4>
                      <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                        {items.map(([label, value]) => (
                          <div key={label} className="min-w-0">
                            <dt className="text-[10px] text-faint">{label}</dt>
                            <dd className="portal-copy text-[11px]">{String(value)}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>

                {/* 선택을 마친 팀은 읽기 전용이다 — 고치려면 팀이 스스로 다시 열어야 한다 */}
                {locked ? (
                  <div className="mt-5 rounded-md border border-line bg-surface p-4" data-portal-readonly>
                    <strong className="text-[11px] font-bold">{p.team.name} · 선택 완료</strong>
                    <div className="mt-0.5 text-[11px] text-muted">
                      {myRequest(selected.id)
                        ? `면접관 ${myRequest(selected.id)!.interviewers.join(', ')}`
                        : '이 지원자는 우리 팀 희망자가 아닙니다.'}
                    </div>
                    <div className="mt-2 text-[11px] text-muted">
                      {/* 마감된 뒤에 「선택 다시 열기」를 가리키면 없는 문을 가리키는 셈이다 */}
                      {p.closed
                        ? 'HR 이 희망자 취합을 마감했습니다 — 마감이 풀리면 다시 고칠 수 있습니다.'
                        : '고칠 것이 있으면 목록 위 「선택 다시 열기」를 누르세요.'}
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 rounded-md border border-line bg-surface p-4">
                    <strong className="text-[11px] font-bold">{p.team.name} 면접 신청</strong>
                    <div className="mt-0.5 text-[11px] text-muted">선택한 팀의 신청만 저장·수정됩니다.</div>
                    <div className="mt-3">
                      <Field label="면접관" htmlFor="interviewers">
                        <Input
                          id="interviewers"
                          name="interviewers"
                          autoComplete="off"
                          placeholder="예: 김면접, 이면접"
                          value={ivText}
                          aria-invalid={formError ? true : undefined}
                          onChange={e => setIvText(e.target.value)}
                        />
                      </Field>
                      <div className="mt-1 text-[11px] text-muted">여러 명이면 쉼표로 구분해 주세요.</div>
                      {formError && (
                        <div className="mt-1 text-[11px] font-bold text-error" data-portal-form-error role="alert">
                          {formError}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-5 py-3">
                {!locked && myRequest(selected.id) && (
                  <Button type="button" variant="outline" className="text-error" data-portal-cancel onClick={() => void onCancel()}>
                    신청 취소
                  </Button>
                )}
                <span className="ml-auto flex gap-2">
                  <Button type="button" variant="outline" data-portal-dismiss onClick={closeDialog}>
                    닫기
                  </Button>
                  {!locked && (
                    <Button type="submit" disabled={saving} data-portal-save>
                      {saving ? '저장 중…' : myRequest(selected.id) ? '신청 내용 수정' : '면접 신청 저장'}
                    </Button>
                  )}
                </span>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          data-portal-toast
          className={cn(
            'fixed bottom-6 left-1/2 z-[80] -translate-x-1/2 rounded-md px-4 py-2.5 text-[11px] font-bold text-white shadow-lg',
            toast.error ? 'bg-error' : 'bg-ink',
          )}
        >
          {toast.msg}
        </div>
      )}
    </div>
  )
}

// ---------- 팀 화면 ----------

type Ctl = ReturnType<typeof usePortal>

function TeamScreen({ p, locked, onOpen, myRequest, onFinish, onReopen }: {
  p: Ctl
  locked: boolean
  onOpen: (candidate: PortalCandidate) => void
  myRequest: (candidateId: string) => PortalRequest | undefined
  onFinish: () => void
  onReopen: () => void
}) {
  /* 학점·어학은 엑셀 명부에만 있다 — 없는 명부에서는 빈 열을 늘어놓지 않고 접는다 */
  const extras = {
    gpa: p.candidates.some(c => gpaOf(c) !== null),
    lang: p.candidates.some(c => langOf(c, 1) !== null),
  }
  const mine = p.requests.filter(({ teamId }) => teamId === p.team.id).length

  /* 열 목록 — 머리(colgroup·thead)와 몸(CandidateRow)이 같은 순서를 따른다.
     「작업」만 정렬도 손잡이도 없다: 값이 아니라 단추가 들어 있는 칸이기 때문이다 */
  const columns: { key: PortalColumnKey; label: string }[] = [
    { key: 'name', label: '지원자' },
    { key: 'education', label: '학력·전공' },
    { key: 'role', label: '지원 분야' },
    ...(extras.gpa ? [{ key: 'gpa' as const, label: '학점' }] : []),
    ...(extras.lang ? [{ key: 'lang' as const, label: '어학' }] : []),
    { key: 'awards', label: '수상·자격증' },
    { key: 'status', label: '신청 상태' },
    { key: 'action', label: '작업' },
  ]

  /* 조절한 너비는 새로고침해도 남는다 — 담당자가 매번 다시 끌게 하면 조절할 이유가 없다.
     잠긴(읽기 전용) 팀에서도 그대로 된다: 읽기를 막을 이유가 없다 */
  const [widths, setWidths] = useState(readColWidths)
  const tableRef = useRef<HTMLTableElement>(null)

  /* 손대지 않은 열은 **칸 폭에 맞춰 나눠 갖는다** — 고정 px 로 두면 넓은 모니터에서
     오른쪽이 휑하게 남았다. DEFAULT_COL_WIDTH 는 이제 절대값이 아니라 **비중**으로 쓴다.
     끈 열만 px 로 굳고(그래야 손을 정확히 따라온다), 나머지가 남은 폭을 다시 나눈다. */
  const scrollRef = useRef<HTMLDivElement>(null)
  const [boxWidth, setBoxWidth] = useState(0)
  useEffect(() => {
    const el = scrollRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => setBoxWidth(Math.round(entry.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const shareOf = (key: PortalColumnKey) => {
    if (!boxWidth) return DEFAULT_COL_WIDTH[key]        // 아직 재기 전 — 기본값으로 그린다
    const fixed = columns.filter(c => widths[c.key] !== undefined)
    const takenPx = fixed.reduce((sum, c) => sum + widths[c.key]!, 0)
    const restWeight = columns.filter(c => widths[c.key] === undefined)
      .reduce((sum, c) => sum + DEFAULT_COL_WIDTH[c.key], 0)
    if (!restWeight) return DEFAULT_COL_WIDTH[key]
    const rest = Math.max(0, boxWidth - takenPx)
    return Math.max(MIN_COL_WIDTH, Math.round((DEFAULT_COL_WIDTH[key] / restWeight) * rest))
  }
  const widthOf = (key: PortalColumnKey) => widths[key] ?? shareOf(key)
  const totalWidth = columns.reduce((sum, { key }) => sum + widthOf(key), 0)

  /* 끄는 동안에는 DOM 을 직접 칠한다 — 100줄짜리 표를 포인터가 움직일 때마다
     다시 그리면 손이 화면보다 앞서간다. 손을 떼는 순간에만 상태로 굳힌다 */
  const paint = (key: PortalColumnKey, px: number) => {
    const table = tableRef.current
    if (!table) return
    table.querySelector<HTMLElement>(`col[data-col="${key}"]`)?.style.setProperty('width', `${px}px`)
    /* 폭은 100% 로 두고 하한만 옮긴다 — 표 폭을 직접 정하면 마지막 열이 남는 폭을
       흡수하지 못해 다시 비례 배분으로 돌아간다 */
    table.style.minWidth = `${columns.reduce((sum, c) => sum + (c.key === key ? px : widthOf(c.key)), 0)}px`
  }

  const startResize = (key: PortalColumnKey, event: ReactPointerEvent<HTMLElement>) => {
    /* 손잡이를 잡은 것이 머리를 누른 것으로 새면 끌 때마다 순서가 뒤집힌다 */
    event.stopPropagation()
    event.preventDefault()
    const startX = event.clientX
    const from = widthOf(key)
    let next = from
    /* 창(window)에 붙인다 — 포인터가 표 밖으로 나가도 끌기가 이어져야 한다 */
    const onMove = (e: PointerEvent) => {
      next = Math.max(MIN_COL_WIDTH, Math.round(from + e.clientX - startX))
      paint(key, next)
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.body.style.userSelect = ''
      setWidths(w => saveColWidths({ ...w, [key]: next }))
    }
    document.body.style.userSelect = 'none'      // 끌다가 표 글씨가 통째로 선택되면 어수선하다
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  /** 손잡이를 두 번 누르면 그 열만 기본 너비로 — 어긋난 한 열 때문에 전부 다시 잡을 일은 없다 */
  const resetWidth = (key: PortalColumnKey) =>
    setWidths(w => {
      const next = { ...w }
      delete next[key]
      return saveColWidths(next)
    })

  /* 전달 전에는 목록 자체를 감춘다 — 아직 정리 중인 명단이 각 팀에 새어 나가면 안 되고,
     팀 입장에서도 "지금 골라도 되는가" 를 화면이 분명히 말해 주어야 한다 */
  if (!p.published) {
    return (
      <div className="portal-panel px-5 py-12 text-center" data-portal-wait role="status">
        <div className="text-[13px] font-bold">HR 이 아직 명단을 전달하지 않았습니다</div>
        <p className="portal-copy mx-auto mt-2 max-w-[520px] text-[11px] leading-relaxed text-muted">
          HR 담당자가 지원자 명단을 올리고 「각 조직에 전달」을 누르면 여기에 지원자 목록이 나타납니다.
          그때부터 우리 팀이 면접할 희망자를 고를 수 있습니다.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <section
        data-tour="portal-finish"
        aria-labelledby="team-work-title"
        className="portal-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3"
      >
        <div className="min-w-0">
          <h2 id="team-work-title" className="text-[13px] font-bold">{p.team.name} 희망자 선택</h2>
          <p className="portal-copy mt-1 text-[11px] leading-relaxed text-muted" data-portal-team-note>
            {/* 마감이면 왜 다시 열 수 없는지부터 말한다 — 잠긴 이유를 모른 채 버튼만 죽어 있으면 고장으로 읽힌다 */}
            {p.closed
              ? 'HR 이 희망자 취합을 마감했습니다 — 목록은 읽기 전용이고, 마감이 풀릴 때까지 다시 열 수 없습니다.'
              : locked
                ? '선택을 마쳤습니다 — 목록은 읽기 전용입니다. 고칠 것이 있으면 「선택 다시 열기」를 누르세요.'
                : `HR 이 전달한 지원자 ${nf(p.published.count)}명 중 면접할 희망자를 고르고 면접관을 지정합니다.`}
          </p>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          <Badge variant={mine ? 'soft' : 'outline'} data-portal-mine>내 팀 신청 {mine}건</Badge>
          {locked ? (
            <>
              <Badge variant="default" data-portal-locked>선택 완료 · {formatWhen(p.lockedAt!)}</Badge>
              {/* 마감 중에는 자리만 지키고 눌리지 않는다 — 버튼을 통째로 지우면 무엇이 사라졌는지도 모른다 */}
              <Button variant="outline" data-portal-unlock disabled={p.closed !== null} onClick={onReopen}>
                선택 다시 열기
              </Button>
            </>
          ) : (
            <Button data-portal-lock disabled={!mine} onClick={onFinish}>희망자 선택 완료</Button>
          )}
        </span>
      </section>

      <div className="grid gap-4 xl:grid-cols-[250px_minmax(0,1fr)] xl:items-start">
        <aside data-tour="portal-filters" aria-labelledby="filter-title" className="portal-panel space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h2 id="filter-title" className="text-[13px] font-bold">필터</h2>
            <span className="text-[11px] text-muted" data-portal-filter-count>{nf(p.filtered.length)}명</span>
          </div>
          <Field label="검색" htmlFor="candidate-search">
            <Input
              id="candidate-search"
              placeholder="이름, 전공, 학교, 수상"
              value={p.filters.query}
              onChange={e => p.setFilter({ query: e.target.value })}
            />
          </Field>
          <Field label="최종 학력" htmlFor="education-filter">
            <Select
              id="education-filter"
              data-portal-filter="education"
              value={p.filters.education}
              onChange={e => p.setFilter({ education: e.target.value })}
            >
              <option value="">전체 학력</option>
              {uniqueValues(p.candidates, 'educationLevel').map(v => <option key={v} value={v}>{v}</option>)}
            </Select>
          </Field>
          <Field label="지원 분야" htmlFor="role-filter">
            <Select
              id="role-filter"
              data-portal-filter="role"
              value={p.filters.role}
              onChange={e => p.setFilter({ role: e.target.value })}
            >
              <option value="">전체 지원 분야</option>
              {uniqueValues(p.candidates, 'appliedRole').map(v => <option key={v} value={v}>{v}</option>)}
            </Select>
          </Field>
          <Field label="전공" htmlFor="major-filter">
            <Select
              id="major-filter"
              data-portal-filter="major"
              value={p.filters.major}
              onChange={e => p.setFilter({ major: e.target.value })}
            >
              <option value="">전체 전공</option>
              {uniqueValues(p.candidates, 'major').map(v => <option key={v} value={v}>{v}</option>)}
            </Select>
          </Field>
          <Field label="수상 여부" htmlFor="award-filter">
            <Select
              id="award-filter"
              data-portal-filter="awardStatus"
              value={p.filters.awardStatus}
              onChange={e => p.setFilter({ awardStatus: e.target.value as 'all' | 'awarded' | 'none' })}
            >
              <option value="all">전체</option>
              <option value="awarded">수상 경력 있음</option>
              <option value="none">수상 경력 없음</option>
            </Select>
          </Field>
          <Field label="내 팀 신청 상태" htmlFor="status-filter">
            <Select
              id="status-filter"
              data-portal-filter="status"
              value={p.filters.status}
              onChange={e => p.setFilter({ status: e.target.value as 'all' | 'requested' | 'unrequested' })}
            >
              <option value="all">전체</option>
              <option value="requested">신청 완료</option>
              <option value="unrequested">미신청</option>
            </Select>
          </Field>
          <Button variant="outline" size="sm" className="w-full" data-portal-reset-filters onClick={p.resetFilters}>
            필터 초기화
          </Button>
        </aside>

        <section className="portal-panel min-w-0 overflow-hidden" aria-labelledby="candidate-list-title" data-tour="portal-table">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div>
              <h2 id="candidate-list-title" className="text-[13px] font-bold">지원자 목록</h2>
              <div className="mt-0.5 text-[11px] text-muted">
                {nf(p.filtered.length)}명 중 {nf(p.visible.length)}명 표시
              </div>
            </div>
            {locked && <Badge variant="muted">읽기 전용</Badge>}
          </div>

          {p.visible.length ? (
            <>
              <div className="portal-scroll" ref={scrollRef}>
                {/* 너비를 열마다 px 로 쥐려면 table-layout: fixed 여야 한다.
                    ⚠ 예전에는 `min-w-full` 로 표를 칸 폭까지 늘렸는데, fixed 배치에서 그러면
                    남는 폭이 **모든 열에 비례로** 나뉜다 — 190px 로 적어도 화면에는 240px 로
                    그려져 손잡이가 커서를 못 따라왔다. 지금은 마지막 열(작업)만 너비를 비워
                    **남는 폭을 그 열이 혼자 흡수**한다. 나머지 열은 적은 px 그대로 그려진다. */}
                <table
                  ref={tableRef}
                  className="border-collapse text-[11px]"
                  style={{ tableLayout: 'fixed', width: '100%', minWidth: totalWidth }}
                  data-portal-table
                >
                  <caption className="sr-only">검색 및 필터 결과 지원자 목록</caption>
                  <colgroup>
                    {columns.map(({ key }) => (
                      <col
                        key={key}
                        data-col={key}
                        style={key === 'action' ? undefined : { width: widthOf(key) }}
                      />
                    ))}
                  </colgroup>
                  <thead>
                    <tr className="border-b border-line bg-surface text-left">
                      {columns.map(({ key, label }) => (
                        <Th
                          key={key}
                          col={key}
                          label={label}
                          sort={p.sort}
                          onSort={p.toggleSort}
                          onResizeStart={startResize}
                          onResizeReset={resetWidth}
                        />
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {p.visible.map(candidate => (
                      <CandidateRow
                        key={candidate.id}
                        candidate={candidate}
                        p={p}
                        extras={extras}
                        locked={locked}
                        request={myRequest(candidate.id)}
                        onOpen={() => onOpen(candidate)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-[11px] text-muted">
                <span className="tnum">{p.start + 1}–{p.start + p.visible.length} / {nf(p.filtered.length)}</span>
                <span className="flex items-center gap-2">
                  <Button variant="outline" size="sm" disabled={p.page === 1} data-portal-prev onClick={() => p.setPage(p.page - 1)}>
                    이전
                  </Button>
                  <span className="tnum">{p.page} / {p.totalPages}</span>
                  <Button variant="outline" size="sm" disabled={p.page === p.totalPages} data-portal-next onClick={() => p.setPage(p.page + 1)}>
                    다음
                  </Button>
                </span>
              </div>
            </>
          ) : (
            <div className="px-5 py-12 text-center">
              <div className="text-[13px] font-bold">조건에 맞는 지원자가 없습니다</div>
              <p className="mt-1 text-[11px] text-muted">필터를 줄이거나 검색어를 바꿔 보세요.</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={p.resetFilters}>필터 초기화</Button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function uniqueValues(candidates: PortalCandidate[], key: 'educationLevel' | 'appliedRole' | 'major'): string[] {
  return [...new Set(candidates.map(c => c[key]))].sort((a, b) => a.localeCompare(b, 'ko'))
}

/** aria-sort 는 화살표(▲▼)의 말뜻이다 — 눈으로 못 보는 사람에게도 지금 어느 열로 세웠는지 알린다 */
const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const

/**
 * 표 머리 한 칸. 두 가지 손잡이가 한 칸에 산다 —
 * 가운데(단추)를 누르면 그 열로 정렬하고, 오른쪽 경계의 `<>` 를 끌면 그 열이 넓어진다.
 * 정렬은 키보드로도 되어야 해서 `<button>` 이고, 손잡이는 읽을 것이 없어 aria-hidden 이다.
 */
function Th({ col, label, sort, onSort, onResizeStart, onResizeReset }: {
  col: PortalColumnKey
  label: string
  sort: PortalSort | null
  onSort: (key: PortalSortKey) => void
  onResizeStart: (key: PortalColumnKey, event: ReactPointerEvent<HTMLElement>) => void
  onResizeReset: (key: PortalColumnKey) => void
}) {
  /* 「작업」은 값이 아니라 단추가 든 칸이다 — 세울 것도, 넓힐 이유도 없는 마지막 열이다 */
  const sortable = col !== 'action'
  const dir = sortable && sort?.key === col ? sort.dir : null

  return (
    <th
      data-portal-col={col}
      aria-sort={sortable ? (dir ? ARIA_SORT[dir] : 'none') : undefined}
      className="relative overflow-hidden px-2 py-1.5 text-[10px] font-bold text-muted first:pl-4 last:pr-4"
    >
      {sortable ? (
        <button
          type="button"
          data-portal-sort={col}
          title={`${label} 기준으로 정렬 (다시 누르면 역순, 한 번 더 누르면 해제)`}
          onClick={() => onSort(col)}
          className="flex w-full items-center gap-1 text-left text-[10px] font-bold text-muted hover:text-ink"
        >
          <span className="truncate">{label}</span>
          {dir && <span aria-hidden="true" className="text-crimson">{dir === 'asc' ? '▲' : '▼'}</span>}
        </button>
      ) : (
        <span className="block truncate text-right">{label}</span>
      )}
      {sortable && (
        /* 손잡이는 열 경계의 **가는 선**이다 — 「<>」 같은 글자를 세우면 머리글이 시끄럽고
           열 이름과 경쟁한다. 잡는 자리는 넉넉히(12px) 두되 보이는 것은 1px 선뿐이고,
           손을 올리면 크림슨으로 길어져 "여기를 끌 수 있다" 만 말한다 */
        <span
          aria-hidden="true"
          data-portal-resizer={col}
          title="끌어서 열 너비 조절 · 두 번 누르면 기본 너비"
          onPointerDown={event => onResizeStart(col, event)}
          onDoubleClick={() => onResizeReset(col)}
          className="group absolute inset-y-0 right-0 flex w-3 cursor-col-resize touch-none items-center justify-center select-none"
        >
          <span className="h-3 w-px bg-line-strong transition-all group-hover:h-full group-hover:bg-crimson" />
        </span>
      )}
    </th>
  )
}

function Td({ children, className }: { children: ReactNode; className?: string }) {
  /* 여백을 좁힌다 — 100줄이 한 화면에 최대한 들어오는 것이 이 표의 목적이다.
     첫·마지막 열만 카드 가장자리(px-4)에 맞춘다 */
  return <td className={cn('overflow-hidden px-2 py-1.5 align-top first:pl-4 last:pr-4', className)}>{children}</td>
}

function CandidateRow({ candidate, p, extras, locked, request, onOpen }: {
  candidate: PortalCandidate
  p: Ctl
  extras: { gpa: boolean; lang: boolean }
  locked: boolean
  request: PortalRequest | undefined
  onOpen: () => void
}) {
  const otherTeams = new Set(
    p.requests
      .filter(r => r.candidateId === candidate.id && r.teamId !== p.team.id)
      .map(({ teamId }) => teamId),
  ).size
  const gpa = gpaOf(candidate)
  const lang1 = langOf(candidate, 1)
  const lang2 = langOf(candidate, 2)

  return (
    <tr className={cn('border-b border-line last:border-b-0', request && 'bg-crimson-soft/40')}>
      <Td>
        <span className="flex items-center gap-2.5">
          <Avatar id={candidate.id} />
          <span className="min-w-0">
            <span className="block font-bold">{candidate.name}</span>
            <span className="block text-[10px] text-muted">{candidate.id} · {candidate.school}</span>
          </span>
        </span>
      </Td>
      <Td>
        <span className="font-bold">{candidate.educationLevel}</span>
        <span className="block text-[10px] text-muted">{candidate.major}</span>
      </Td>
      <Td>{candidate.appliedRole}</Td>
      {extras.gpa && (
        <Td>
          {gpa ? (
            <>
              <span className="tnum font-bold">{gpa.total}</span>
              {gpa.major && <span className="tnum block text-[10px] text-muted">전공 {gpa.major}</span>}
            </>
          ) : (
            <span className="text-faint">—</span>
          )}
        </Td>
      )}
      {extras.lang && (
        <Td>
          {lang1 ? (
            <>
              {lang1}
              {lang2 && <span className="block text-[10px] text-muted">{lang2}</span>}
            </>
          ) : (
            <span className="text-faint">—</span>
          )}
        </Td>
      )}
      <Td>
        {candidate.awards.length ? (
          <>
            <span className="font-bold">{candidate.awards[0]}</span>
            {candidate.awards.length > 1 && (
              <span className="block text-[10px] text-muted">외 {candidate.awards.length - 1}건</span>
            )}
          </>
        ) : (
          <span className="text-faint">없음</span>
        )}
      </Td>
      <Td>
        {request ? (
          <Badge variant="soft">신청 완료</Badge>
        ) : otherTeams ? (
          <Badge variant="outline">다른 팀 {otherTeams}곳</Badge>
        ) : (
          <Badge variant="muted">미신청</Badge>
        )}
      </Td>
      {/* 마지막 열이 남는 폭을 흡수하므로 단추는 오른쪽에 붙여 카드 가장자리와 줄을 맞춘다.
          이 표에서 실제로 누르는 것은 이 단추뿐이라 행에서 가장 크게 세운다 */}
      <Td className="text-right">
        <Button
          className="px-5 text-[13px]"
          variant={request || locked ? 'outline' : 'default'}
          data-portal-open
          data-candidate-id={candidate.id}
          aria-label={`${candidate.name} 상세${locked ? '' : ' 및 면접 신청'}`}
          onClick={onOpen}
        >
          {locked || request ? '보기' : '신청'}
        </Button>
      </Td>
    </tr>
  )
}

// ---------- HR 화면 ----------

function HrScreen({ p, upload, onPickFile, onLoadSample, onPublish, onClose, onReopenCollection, onGoAdmin }: {
  p: Ctl
  upload: UploadResult | null
  onPickFile: () => void
  onLoadSample: () => void
  onPublish: () => void
  onClose: () => void
  onReopenCollection: () => void
  onGoAdmin: () => void
}) {
  const payload = buildSchedulerExport(p.candidates, p.requests, new Date().toISOString())
  const joint = payload.apps.filter(({ teams }) => teams.length > 1)
  const teamCounts = TEAMS.map(team => ({
    ...team,
    requests: p.requests.filter(({ teamId }) => teamId === team.id),
    lockedAt: p.flow.locked[team.id] ?? null,
  }))
  const doneTeams = teamCounts.filter(({ lockedAt }) => lockedAt !== null).length
  /** 아직 명단이 없다 — 1단계 전이라는 뜻이고, 화면 곳곳이 그 사실을 정직하게 말한다 */
  const empty = p.candidates.length === 0

  const rosterBadge = empty
    ? '명단 없음 · 0명'
    : `${p.roster?.file ?? '지원자 명단'} · ${nf(p.candidates.length)}명`

  const downloadJson = () => {
    if (!p.requests.length) return
    const fresh = buildSchedulerExport(p.candidates, p.requests, new Date().toISOString())
    const blob = new Blob([`${JSON.stringify(fresh, null, 2)}\n`], {
      type: 'application/json;charset=utf-8',
    })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'scheduler-input.json'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return (
    <div className="space-y-4">
      {/* ① 명단 — 엑셀을 브라우저 안에서 읽는다. 서버로는 아무것도 보내지 않는다 */}
      <section className="portal-panel overflow-hidden" data-tour="portal-roster" aria-labelledby="roster-title">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <div className="portal-eyebrow">1단계</div>
            <h2 id="roster-title" className="mt-1 text-[13px] font-bold">지원자 명단 올리기</h2>
          </div>
          {/* 두 버튼을 나란히 둔다. 색이 곧 안내다 — 실제 업무의 길(엑셀)만 주 버튼(LG 레드)이고,
              샘플은 둘러보기용이라 보조 색으로 한 걸음 물러선다 */}
          <span className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" data-portal-roster-badge>{rosterBadge}</Badge>
            <Button size="sm" data-roster-upload disabled={p.importing} onClick={onPickFile}>
              {p.importing ? <><Spinner className="size-3" />읽는 중…</> : '명단 엑셀 업로드'}
            </Button>
            <Button variant="outline" size="sm" data-roster-sample disabled={p.importing} onClick={onLoadSample}>
              샘플 명단 업로드
            </Button>
          </span>
        </div>
        <div className="px-4 py-3">
          {/* 빈 상태에서는 "무엇을 올리면 되는가" 를 한 줄로 먼저 말한다 */}
          {empty && (
            <div className="text-[13px] font-bold" data-portal-roster-empty>
              아직 명단이 없습니다 — 취합파일.xlsx 를 올려 주세요
            </div>
          )}
          <p className={cn('portal-copy text-[11px] leading-relaxed text-muted', empty && 'mt-1.5')}>
            취합파일.xlsx 를 그대로 올리면 지원자 명단이 됩니다. 파일은 이 브라우저 안에서만 읽고
            서버로는 아무것도 보내지 않습니다. 새 명단을 올리면 전달 상태가 처음으로 돌아갑니다.
            {empty && ' 먼저 둘러보시려면 「샘플 명단 업로드」를 누르세요 — 익명 지원자 명단이 올라갑니다.'}
          </p>
          {upload && (
            <div className="mt-3 rounded-md border border-line bg-surface p-3" data-portal-upload-result>
              <div className="text-[13px] font-bold">
                {upload.file} — 지원자 {nf(upload.count)}명을 읽었습니다
              </div>
              <ul className="mt-1.5 space-y-1">
                {upload.warnings > 0 && (
                  <li className="text-[11px] text-warning">
                    경고 {nf(upload.warnings)}건 — 중복된 지원자 번호는 먼저 나온 행을 씁니다
                  </li>
                )}
                {upload.dropped > 0 && (
                  <li className="text-[11px] text-muted">
                    이전 신청 {nf(upload.dropped)}건을 정리했습니다 — 새 명단에 없는 지원자입니다
                  </li>
                )}
                <li className="text-[11px] text-muted">
                  아래 「각 조직에 전달」을 눌러야 각 팀 화면에 목록이 나타납니다.
                </li>
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* ② 전달 — 이 버튼 하나가 팀 화면의 문을 연다 */}
      <section
        className="portal-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3"
        data-tour="portal-publish"
        aria-labelledby="publish-title"
      >
        <div className="min-w-0">
          <div className="portal-eyebrow">2단계</div>
          <h2 id="publish-title" className="mt-1 text-[13px] font-bold">각 조직에 전달</h2>
          <p className="portal-copy mt-1 text-[11px] leading-relaxed text-muted">
            {p.published
              ? '각 팀이 우리 팀 희망자를 고르고 있습니다. 아래 현황이 실시간으로 갱신됩니다.'
              : empty
                ? '전달할 명단이 없습니다 — 1단계에서 명단을 먼저 올려 주세요.'
                : '전달하기 전에는 팀 화면에 지원자 목록이 보이지 않습니다.'}
          </p>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          {p.published && (
            <Badge variant="soft" data-portal-published>
              {nf(p.published.count)}명 · {formatWhen(p.published.at)} 전달됨
            </Badge>
          )}
          <Button
            data-portal-publish
            disabled={p.published !== null || p.candidates.length === 0}
            onClick={onPublish}
          >
            {p.published ? '전달 완료' : '각 조직에 전달'}
          </Button>
        </span>
      </section>

      {/* ③ 현황 — 팀별 신청과 선택 완료 여부. 다른 탭에서 신청해도 여기가 따라 움직인다.
          1·2단계와 **같은 카드**로 감싼다 — 세 단계가 같은 문법으로 읽혀야 순서로 보인다 */}
      <section
        className="portal-panel overflow-hidden"
        data-tour="portal-status"
        aria-labelledby="status-title"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <div className="portal-eyebrow">3단계</div>
            <h2 id="status-title" className="mt-1 text-[13px] font-bold">희망자 취합 현황</h2>
          </div>
          {/* JSON 미리보기 판은 걷어냈다(화면만 차지했다). 다만 이 버튼은 남는다 —
              팀 PC 가 다를 때 ② 편성 업로더(.xlsx,.json)로 건너가는 유일한 길이다 */}
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted">팀 PC 가 다를 때 이 파일을 ② 일정 편성에 넣습니다</span>
            <Button
              variant="outline"
              size="sm"
              data-portal-download
              disabled={!p.requests.length}
              onClick={downloadJson}
            >
              scheduler-input.json 다운로드
            </Button>
          </span>
        </div>

        <div className="space-y-4 px-4 py-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Metric label="희망 지원자" value={payload.meta.candidateCount} note="중복을 합친 고유 지원자" />
            <Metric label="면접 신청" value={payload.meta.requestCount} note="팀-지원자 신청 건수" />
            <Metric label="복수 팀 지원자" value={joint.length} note="2개 이상 팀이 선택" />
            <Metric
              tag="done"
              label="선택 완료 팀"
              value={doneTeams}
              note={`신청한 ${payload.meta.teamCount}팀 · 전체 ${TEAMS.length}팀`}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
            {/* 막대는 걷어냈다 — 길수록 잘한 팀처럼 읽혀, HR 이 실제로 봐야 하는 **완료 여부**를 가렸다.
                이 표는 상태를 말하고, 전체 진척은 위 「선택 완료 팀」 지표가 말한다 */}
            <section className="portal-panel overflow-hidden" aria-labelledby="team-status-title">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <h2 id="team-status-title" className="text-[13px] font-bold">팀별 신청 현황</h2>
                <Badge variant="outline">{payload.meta.requestCount}건</Badge>
              </div>
              <div className="divide-y divide-line">
                {teamCounts.map(({ id, name, requests, lockedAt }) => {
                  const latest = requests.map(({ updatedAt }) => updatedAt).sort().at(-1)
                  return (
                    <div
                      key={id}
                      data-portal-team-row={id}
                      className={cn(
                        'grid items-center gap-3 px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_52px_104px_112px]',
                        /* 끝낸 팀에 옅은 바탕을 깐다 — 목록 표의 「신청 완료」 행과 같은 관습이다 */
                        lockedAt && 'bg-crimson-soft/40',
                      )}
                    >
                      <span className="min-w-0 truncate text-[11px] font-bold">{name}</span>
                      <span className="tnum text-[11px] font-bold" data-portal-team-count={id}>{requests.length}건</span>
                      <span className="tnum text-[10px] text-muted">{latest ? formatDate(latest) : '아직 신청 없음'}</span>
                      <span data-portal-team-status={id}>
                        {/* 팀 화면의 「선택 완료」 배지와 같은 색이다 — 두 화면이 같은 사실을 같은 모양으로 말한다 */}
                        {lockedAt ? (
                          <Badge variant="default">선택 완료 · {formatClock(lockedAt)}</Badge>
                        ) : (
                          <Badge variant="muted">선택 중</Badge>
                        )}
                      </span>
                    </div>
                  )
                })}
              </div>
            </section>

            <section className="portal-panel overflow-hidden" aria-labelledby="joint-title">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <h2 id="joint-title" className="text-[13px] font-bold">복수 팀 신청</h2>
                <Badge variant="soft">{joint.length}명</Badge>
              </div>
              {joint.length ? (
                <div className="divide-y divide-line">
                  {joint.map(candidate => (
                    <div key={candidate.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div className="min-w-0">
                        <span className="text-[11px] font-bold">{candidate.name}</span>
                        <div className="text-[10px] text-muted">{candidate.id} · {candidate.teams.join(', ')}</div>
                      </div>
                      <Badge variant="soft">{candidate.teams.length}개 팀</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-5 py-10 text-center">
                  <div className="text-[13px] font-bold">아직 복수 팀 신청이 없습니다</div>
                  <p className="mt-1 text-[11px] text-muted">같은 지원자를 두 팀 이상이 신청하면 여기에 표시됩니다.</p>
                </div>
              )}
            </section>
          </div>
        </div>
      </section>

      {/* ④ 마감 — 1·2·3단계와 같은 카드 문법이다.
          ⚠ 데이터를 넘기는 단추가 아니다. ② 편성은 같은 브라우저의 IndexedDB 를 실시간으로 읽으므로
             마감 전에도 신청은 이미 편성에 가 있다. 이 단추가 하는 일은 둘이다 —
             "이제 그만 고르셔도 됩니다" 를 전 팀에 한 번에 알리고, HR 자신이 다음 단계로 넘어간다.
             그래서 마감하지 않아도 ② 편성은 지금처럼 돌아간다. */}
      <section
        className="portal-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3"
        aria-labelledby="close-title"
      >
        <div className="min-w-0">
          <div className="portal-eyebrow">4단계</div>
          <h2 id="close-title" className="mt-1 text-[13px] font-bold">희망자 취합 마감</h2>
          <p className="portal-copy mt-1 text-[11px] leading-relaxed text-muted">
            {p.closed
              ? '취합을 마감했습니다 — 모든 팀의 선택이 잠겼습니다. 이제 ② 편성에서 면접 일정을 만듭니다.'
              : !p.published
                ? '아직 전달 전입니다 — 2단계에서 각 조직에 먼저 전달해 주세요.'
                : p.requests.length === 0
                  ? '아직 신청이 한 건도 없습니다 — 팀들이 희망자를 고르면 마감할 수 있습니다.'
                  : '누르면 모든 팀의 선택이 잠기고, 더 이상 희망자를 고칠 수 없습니다.'}
          </p>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          {p.closed ? (
            <>
              <Badge variant="default" data-portal-closed>마감됨 · {formatWhen(p.closed.at)}</Badge>
              <Button data-portal-goto-admin onClick={onGoAdmin}>② 일정 편성으로 이동</Button>
              <Button variant="outline" data-portal-unclose onClick={onReopenCollection}>마감 해제</Button>
            </>
          ) : (
            <Button
              data-portal-close
              disabled={p.published === null || p.requests.length === 0}
              onClick={onClose}
            >
              희망자 취합 마감
            </Button>
          )}
        </span>
      </section>
    </div>
  )
}

function Metric({ label, value, note, tag }: { label: string; value: number; note: string; tag?: string }) {
  return (
    <div className="portal-metric" data-portal-metric={tag}>
      <div className="text-[11px] font-bold text-muted">{label}</div>
      <div className="portal-metric-value" data-portal-metric-value>{nf(value)}</div>
      <div className="mt-1 text-[11px] text-muted">{note}</div>
    </div>
  )
}
