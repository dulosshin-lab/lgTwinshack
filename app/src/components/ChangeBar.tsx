import { useCallback, useMemo, useState } from 'react'
import { BellRing, Lock, LockOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { nameOf } from '@/lib/mask'
import { POLICY_LABEL, type useChange } from '@/lib/useChange'
import { CANCEL_REASONS, addableFrom, affected, type CancelReason } from '@/core/change'
import { EDU_ORDER, type Edu, type Payload, type Result } from '@/core/schedule'

type C = ReturnType<typeof useChange>

interface Props {
  readonly ch: C
  readonly result: Result
  readonly payload: Payload
  readonly masked: boolean
}

type Section = 'confirm' | 'cancel' | 'add' | 'block'

/* 카드 제목(13px) 아래에 들어가는 **하위** 도구다 — 11px 로 낮추고 왼쪽으로 들여 쓴다.
   제목과 같은 무게로 나열하면 상하 관계가 사라져 넷이 각자 하나의 카드처럼 읽힌다.

   여닫기는 항목마다 따로다. 예전에는 값 하나로 관리해 하나를 열면 나머지가 닫혔는데,
   취소를 넣다가 확정 현황을 잠깐 보려고 열었을 뿐인데 하던 자리가 사라졌다.
   동시에 펴면 레일이 길어지지만 그것은 레일 안쪽 스크롤이 받는다. */
function Fold({ id, open, onToggle, title, count, children }: {
  id: Section; open: boolean; onToggle: (s: Section) => void
  title: string; count?: string; children: React.ReactNode
}) {
  return (
    <div className="border-t border-line">
      <button
        data-change-fold={id}
        aria-expanded={open}
        onClick={() => onToggle(id)}
        className="flex w-full items-center gap-2 py-2 pr-4 pl-7 text-left hover:bg-surface"
      >
        <span className="text-[11px] font-bold">{title}</span>
        {count && <span className="text-[10px] text-muted">{count}</span>}
        <span className="ml-auto text-[10px] text-muted">{open ? '▲' : '▼'}</span>
      </button>
      {open && <div className="space-y-2 pt-1 pr-4 pb-3 pl-7">{children}</div>}
    </div>
  )
}

const label = (n: number) => `${n + 1}일차`

/* A절 변경 대응 조작대 — 확정 통보 / 취소 / 추가 / 불가.
   ManualBar 와 같은 자리(운영 설정 사이드바)에 접힌 채로 둔다. 펴기 전에는 화면이 안 변한다. */
export function ChangeBar({ ch, result, payload, masked }: Props) {
  /** 열려 있는 항목들 — 여럿을 동시에 펴 둘 수 있다 */
  const [open, setOpen] = useState<ReadonlySet<Section>>(() => new Set())
  const toggle = useCallback((s: Section) => {
    setOpen(prev => {
      const next = new Set(prev)
      if (!next.delete(s)) next.add(s)          // 누른 것만 뒤집는다 — 나머지는 그대로 둔다
      return next
    })
  }, [])
  const [victim, setVictim] = useState('')
  const [reason, setReason] = useState<CancelReason>(CANCEL_REASONS[0])
  const [addId, setAddId] = useState('')
  const [addEdu, setAddEdu] = useState<Edu>('학사')
  const [addIv, setAddIv] = useState<Record<string, string>>({})
  const [ivTeam, setIvTeam] = useState('')
  const [ivName, setIvName] = useState('')
  const [ivDay, setIvDay] = useState('all')
  const [ivReason, setIvReason] = useState('')
  const [banWho, setBanWho] = useState('')
  const [banDay, setBanDay] = useState('0')

  const days = useMemo(
    () => [...new Set(result.placed.map(p => p.day))].sort((a, b) => a - b),
    [result.placed],
  )
  const sorted = useMemo(
    () => [...result.placed].sort((a, b) => a.day - b.day || a.slot - b.slot || a.room - b.room),
    [result.placed],
  )
  const taken = useMemo(() => new Set(ch.adds.map(a => a.id)), [ch.adds])
  const addable = useMemo(() => addableFrom(payload, taken), [payload, taken])
  const picked = addable.find(e => String(e.id) === addId) ?? null
  const teams = useMemo(() => [...ch.roster.keys()], [ch.roster])
  const pool = ch.roster.get(ivTeam) ?? []
  const preview = victim ? ch.previewCancel(result, Number(victim)) : null

  const hit = ivTeam && ivName
    ? affected(result, { interviewer: ivName, team: ivTeam, day: ivDay === 'all' ? null : Number(ivDay), reason: '', at: '' })
    : []

  return (
    <div className="portal-panel overflow-hidden" data-change-bar>
      {/* 단계 카드와 같은 급의 머리 — 아이콘 · 13px 제목 · 한 줄 설명 · 상태 배지.
          얇은 회색 줄이던 시절에는 이 도구가 안쪽 접이식들과 같은 무게라 아예 안 보였다 */}
      <div className="flex flex-wrap items-start gap-2 px-4 py-3">
        <BellRing aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-crimson" />
        <div className="min-w-[8rem] flex-1">
          <div data-tool-title className="text-[13px] font-bold">변경 대응</div>
          <p className="portal-copy mt-0.5 text-[10px] leading-relaxed text-muted">
            통보한 뒤 생기는 취소 · 추가 · 면접관 교체를 여기서 처리합니다
          </p>
        </div>
        {ch.touched ? (
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            <span className="tnum rounded-full bg-crimson-soft px-2 py-1 text-[10px] font-bold text-crimson">
              확정 {ch.locked.size}명
            </span>
            <Button size="sm" variant="outline" onClick={ch.reset}>
              전부 되돌리기
            </Button>
          </span>
        ) : (
          <span className="ml-auto shrink-0 rounded-full bg-surface px-2 py-1 text-[10px] font-bold text-muted">
            확정 전
          </span>
        )}
      </div>

      {ch.note && (
        <div className="border-t border-warning bg-warning-soft px-4 py-2 text-[11px] text-warning">
          {ch.note}
          <button className="ml-2 underline decoration-dotted" onClick={ch.clearNote}>닫기</button>
        </div>
      )}

      {/* ---------- A-1 확정 ---------- */}
      <Fold
        id="confirm"
        open={open.has('confirm')}
        onToggle={toggle}
        title="통보 확정"
        count={`${ch.days.length}일 · ${ch.locked.size}명`}
      >
        <p className="text-[10px] leading-relaxed text-muted">
          확정한 일자는 재편성에서 <span className="text-ink">절대 움직이지 않습니다</span>. 누른 그 순간의 자리를 그대로 붙듭니다.
          아직 확정하지 않은 날도 그 자리에 그대로 둡니다 — 확정만 눌렀는데 다른 날의 조가 밀리는 일은 없습니다.
          설정을 바꿔 「다시 편성」을 누르면 그때 미확정분이 다시 짜입니다.
        </p>
        <div className="space-y-1">
          {days.map(d => {
            const c = ch.confirmed.find(x => x.day === d)
            return (
              <div key={d} className="flex items-center gap-1.5">
                <span className="w-12 text-[11px] font-bold">{label(d)}</span>
                {c ? (
                  <>
                    <span className="tnum flex items-center gap-1 text-[10px] text-crimson">
                      <Lock aria-hidden="true" size={11} />
                      {c.pins.length}명 · {c.at.slice(5, 16).replace('T', ' ')}
                    </span>
                    <Button
                      size="sm" variant="outline" className="ml-auto"
                      data-change-unconfirm={d}
                      onClick={() => ch.unconfirmDay(d)}
                    >
                      풀기
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm" className="ml-auto"
                    data-change-confirm={d}
                    onClick={() => ch.confirmDay(result, d)}
                  >
                    확정
                  </Button>
                )}
              </div>
            )
          })}
        </div>

        {ch.released.length > 0 && (
          <div className="border-t border-line pt-2">
            <div className="text-[10px] font-bold text-muted">확정에서 뺀 사람 {ch.released.length}명</div>
            <ul className="mt-1 space-y-0.5">
              {ch.released.map(id => (
                <li key={id} className="flex items-center gap-1.5 text-[10px]">
                  <LockOpen aria-hidden="true" size={11} className="text-muted" />
                  <span className="font-bold">
                    {nameOf(result.placed.find(p => p.app.id === id)?.app.name ?? ch.names.get(id), masked)}
                  </span>
                  <button className="ml-auto underline decoration-dotted" onClick={() => ch.relock(id)}>
                    다시 고정
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Fold>

      {/* ---------- A-2 취소 ---------- */}
      <Fold
        id="cancel"
        open={open.has('cancel')}
        onToggle={toggle}
        title="지원자 취소"
        count={ch.cancels.length ? `${ch.cancels.length}명` : undefined}
      >
        <div className="flex gap-1">
          {(['hold', 'pull'] as const).map(p => (
            <button
              key={p}
              data-change-policy={p}
              onClick={() => ch.setPolicy(p)}
              className={cn(
                'flex-1 rounded-md border px-2 py-1.5 text-[10px] font-bold',
                ch.policy === p ? 'border-crimson bg-crimson-soft text-crimson' : 'border-line text-muted',
              )}
            >
              {POLICY_LABEL[p]}
            </button>
          ))}
        </div>
        <p className="text-[10px] leading-relaxed text-muted">
          {ch.policy === 'hold'
            ? '취소된 자리를 비운 채로 둡니다. 이미 통보한 사람이 안 움직입니다.'
            : '뒤를 당겨 일정을 줄입니다. 당겨진 사람은 재통보 대상이 됩니다.'}
        </p>

        <Select className="h-9 text-[11px]" value={victim} onChange={e => setVictim(e.target.value)} data-change-victim>
          <option value="">취소할 지원자</option>
          {sorted.map(p => (
            <option key={p.app.id} value={p.app.id}>
              {label(p.day)} {p.slot + 1}세션 · {nameOf(p.app.name, masked)} ({p.teams.join('·')})
            </option>
          ))}
        </Select>

        {preview && (
          <div className="tnum rounded-md bg-surface px-2 py-1.5 text-[10px] text-muted">
            {preview.hold && <div>비워두면: 재통보 {preview.hold.moved}명 · {preview.hold.days}일</div>}
            {preview.pull && <div>당기면: 재통보 {preview.pull.moved}명 · {preview.pull.days}일</div>}
          </div>
        )}

        <div className="flex gap-1">
          <Select className="h-9 text-[11px]" value={reason} onChange={e => setReason(e.target.value as CancelReason)}>
            {CANCEL_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
          </Select>
          <Button
            size="sm" disabled={!victim} data-change-cancel
            onClick={() => { ch.cancel(result, Number(victim), reason); setVictim('') }}
          >
            취소
          </Button>
        </div>

        {ch.cancels.length > 0 && (
          <ul className="space-y-0.5 border-t border-line pt-2">
            {ch.cancels.map(c => (
              <li key={c.id} className="flex items-baseline gap-1.5 text-[10px]">
                <span className="font-bold line-through">{nameOf(c.name, masked)}</span>
                <span className="text-muted">{c.reason}</span>
                {c.teams.length > 1 && <span className="text-crimson">합동 {c.teams.length}팀</span>}
                <button className="ml-auto underline decoration-dotted" onClick={() => ch.undoCancel(c.id)}>
                  되돌리기
                </button>
              </li>
            ))}
          </ul>
        )}
      </Fold>

      {/* ---------- A-3 추가 ---------- */}
      <Fold
        id="add"
        open={open.has('add')}
        onToggle={toggle}
        title="지원자 추가"
        count={ch.adds.length ? `${ch.adds.length}명` : undefined}
      >
        <p className="text-[10px] leading-relaxed text-muted">
          팀이 면접관을 안 적어 빠진 <b className="text-ink">{addable.length}명</b> 중에서 편입합니다.
          확정분은 건드리지 않고 빈 자리에만 들어갑니다.
        </p>
        <Select className="h-9 text-[11px]" value={addId} onChange={e => { setAddId(e.target.value); setAddIv({}) }} data-change-addwho>
          <option value="">편입할 지원자</option>
          {addable.map(e => (
            <option key={e.id} value={e.id}>{nameOf(e.name, masked)} ({e.teams.join('·')})</option>
          ))}
        </Select>

        {picked && (
          <>
            <Select className="h-9 text-[11px]" value={addEdu} onChange={e => setAddEdu(e.target.value as Edu)}>
              {EDU_ORDER.map(e => <option key={e} value={e}>{e}</option>)}
            </Select>
            {picked.teams.map(t => (
              <Select
                key={t} className="h-9 text-[11px]"
                value={addIv[t] ?? ''}
                onChange={e => setAddIv(v => ({ ...v, [t]: e.target.value }))}
              >
                <option value="">{t} 면접관</option>
                {(ch.roster.get(t) ?? []).map(m => (
                  <option key={m.name} value={m.name}>
                    {nameOf(m.name, masked)}{m.source === 'roster' ? ' (예비)' : ''}
                  </option>
                ))}
              </Select>
            ))}
            <Button
              size="sm" className="w-full"
              disabled={picked.teams.some(t => !addIv[t])}
              data-change-add
              onClick={() => {
                ch.add({
                  id: picked.id, name: picked.name ?? `#${picked.id}`, edu: addEdu,
                  teams: picked.teams, interviewers: picked.teams.map(t => addIv[t]),
                })
                setAddId(''); setAddIv({})
              }}
            >
              편성에 넣기
            </Button>
          </>
        )}

        {ch.adds.length > 0 && (
          <ul className="space-y-0.5 border-t border-line pt-2">
            {ch.adds.map(a => (
              <li key={a.id} className="flex items-baseline gap-1.5 text-[10px]">
                <span className="font-bold">{nameOf(a.name, masked)}</span>
                <span className="text-muted">{a.edu} · {a.teams.join('·')}</span>
                <button className="ml-auto underline decoration-dotted" onClick={() => ch.undoAdd(a.id)}>빼기</button>
              </li>
            ))}
          </ul>
        )}
      </Fold>

      {/* ---------- A-4 · A-5 불가 ---------- */}
      <Fold
        id="block" open={open.has('block')} onToggle={toggle} title="면접관·일정 불가"
        count={ch.ivBlocks.length + ch.bans.length ? `${ch.ivBlocks.length + ch.bans.length}건` : undefined}
      >
        <div className="text-[10px] font-bold text-muted">면접관이 못 들어올 때</div>
        <Select
          className="h-9 text-[11px]" data-change-ivteam
          value={ivTeam} onChange={e => { setIvTeam(e.target.value); setIvName('') }}
        >
          <option value="">팀</option>
          {teams.map(t => <option key={t} value={t}>{t}</option>)}
        </Select>
        {ivTeam && (
          <Select className="h-9 text-[11px]" value={ivName} onChange={e => setIvName(e.target.value)} data-change-ivname>
            <option value="">면접관</option>
            {pool.filter(m => m.source === 'data').map(m => (
              <option key={m.name} value={m.name}>{nameOf(m.name, masked)}</option>
            ))}
          </Select>
        )}
        {ivName && (
          <>
            <div className="flex gap-1">
              <Select className="h-9 text-[11px]" value={ivDay} onChange={e => setIvDay(e.target.value)}>
                <option value="all">전 일자</option>
                {days.map(d => <option key={d} value={d}>{label(d)}</option>)}
              </Select>
              <Input className="h-9 text-[11px]" placeholder="사유" value={ivReason} onChange={e => setIvReason(e.target.value)} />
            </div>
            <div className="rounded-md bg-surface px-2 py-1.5 text-[10px] text-muted">
              해당 면접은 {hit.length}건입니다. 같은 팀 예비 면접관이 {pool.filter(m => m.name !== ivName).length}명 있습니다.
              <span className="text-ink"> 시간은 그대로라 지원자 재통보는 필요 없습니다.</span>
            </div>
            <Button
              size="sm" className="w-full" disabled={!hit.length} data-change-ivblock
              onClick={() => {
                ch.blockInterviewer(result, {
                  interviewer: ivName, team: ivTeam,
                  day: ivDay === 'all' ? null : Number(ivDay),
                  reason: ivReason.trim() || '불가',
                })
                setIvName(''); setIvReason('')
              }}
            >
              같은 팀 다른 면접관으로 교체
            </Button>
          </>
        )}

        {ch.ivBlocks.length > 0 && (
          <ul className="space-y-0.5 border-t border-line pt-2">
            {ch.ivBlocks.map((b, i) => (
              <li key={`${b.interviewer}-${b.at}`} className="flex items-baseline gap-1.5 text-[10px]">
                <span className="font-bold">{nameOf(b.interviewer, masked)}</span>
                <span className="text-muted">{b.team} · {b.day === null ? '전 일자' : label(b.day)}</span>
                <button className="ml-auto underline decoration-dotted" onClick={() => ch.removeIvBlock(i)}>해제</button>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-line pt-2 text-[10px] font-bold text-muted">
          그 날은 안 되는 경우 (지원자 · 팀)
        </div>
        <div className="flex gap-1">
          <Select className="h-9 text-[11px]" value={banWho} onChange={e => setBanWho(e.target.value)} data-change-banwho>
            <option value="">대상</option>
            <optgroup label="지원자">
              {sorted.map(p => (
                <option key={`a${p.app.id}`} value={`a${p.app.id}`}>{nameOf(p.app.name, masked)}</option>
              ))}
            </optgroup>
            <optgroup label="팀 전체">
              {teams.map(t => <option key={`t${t}`} value={`t${t}`}>{t}</option>)}
            </optgroup>
          </Select>
          <Select className="h-9 w-24 text-[11px]" value={banDay} onChange={e => setBanDay(e.target.value)}>
            {days.map(d => <option key={d} value={d}>{label(d)}</option>)}
          </Select>
        </div>
        <Button
          size="sm" variant="outline" className="w-full" disabled={!banWho} data-change-ban
          onClick={() => {
            const day = Number(banDay)
            ch.addBan(
              banWho.startsWith('a')
                ? { id: Number(banWho.slice(1)), day, reason: '지원자 불가' }
                : { team: banWho.slice(1), day, reason: '팀 일정' },
            )
            setBanWho('')
          }}
        >
          그 날 배정하지 않기
        </Button>
        <p className="text-[10px] leading-relaxed text-muted">
          한 번 등록하면 다시 편성해도 그 자리로 가지 않습니다. 확정분은 예외이며, 확정을 해제한 뒤부터 반영됩니다.
        </p>

        {ch.bans.length > 0 && (
          <ul className="space-y-0.5 border-t border-line pt-2">
            {ch.bans.map((b, i) => (
              <li key={`${b.id ?? b.team}-${b.day}-${i}`} className="flex items-baseline gap-1.5 text-[10px]">
                <span className="font-bold">
                  {b.id !== undefined
                    ? nameOf(result.placed.find(p => p.app.id === b.id)?.app.name ?? `#${b.id}`, masked)
                    : b.team}
                </span>
                <span className="text-muted">{label(b.day)} · {b.reason}</span>
                <button className="ml-auto underline decoration-dotted" onClick={() => ch.removeBan(i)}>해제</button>
              </li>
            ))}
          </ul>
        )}
      </Fold>
    </div>
  )
}
