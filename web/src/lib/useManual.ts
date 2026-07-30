import { useCallback, useMemo, useState } from 'react'
import { Sched, type Applicant, type Cfg, type Placed, type Result } from '@/engine'
import { checkMove, freeSlots, isOccupied, movePin, pinsOf, type Pin } from './manualMove'

export interface MoveRow {
  id: number
  applicant_id: number
  name: string
  from_day: number
  from_slot: number
  from_room: number
  to_day: number
  to_slot: number
  to_room: number
  note: string
  created_at: string
}

export interface VersionRow {
  id: number
  label: string
  note: string
  created_at: string
  n: number
}

export interface ManualState {
  /** 수동 편집 중인 결과. null 이면 자동 편성 결과를 그대로 쓴다 */
  edited: Result | null
  pins: Pin[] | null
  /** 자동 결과 대비 자리가 바뀐 사람 */
  movedIds: number[]
  drag: { hints: Set<string> } | null
  reject: string[] | null
  warn: string[] | null
  versions: VersionRow[]
  busy: boolean
}

/* 수동 이동(FR-19)과 버전 저장(FR-20). 편성 호출은 useSchedule 한 곳이라는 원칙을 깨지 않으려고
   여기서도 Sched 를 직접 부르지 않고 manualMove 의 checkMove 만 쓴다. */
export function useManual(apps: Applicant[], cfg: Partial<Cfg>, auto: Result | null) {
  const [pins, setPins] = useState<Pin[] | null>(null)
  const [edited, setEdited] = useState<Result | null>(null)
  const [reject, setReject] = useState<string[] | null>(null)
  const [warn, setWarn] = useState<string[] | null>(null)
  const [versions, setVersions] = useState<VersionRow[]>([])
  const [moves, setMoves] = useState<MoveRow[]>([])
  const [busy, setBusy] = useState(false)

  const live = edited ?? auto

  /* 이동 전 소프트 위반 수 — 늘어난 것만 알리려면 기준선이 필요하다 */
  const baseSoft = useMemo(() => {
    if (!auto) return { r3: 0, r4: 0 }
    const V = Sched.validate(auto)
    return { r3: V.r3.length, r4: V.r4.length }
  }, [auto])

  const movedIds = useMemo(() => {
    if (!auto || !edited) return []
    const at = new Map(auto.placed.map(p => [p.app.id, p]))
    return edited.placed
      .filter(p => {
        const a = at.get(p.app.id)
        return a && (a.day !== p.day || a.slot !== p.slot || a.room !== p.room)
      })
      .map(p => p.app.id)
  }, [auto, edited])

  const hintsFor = useCallback(
    (mover: Placed) => {
      if (!live) return new Set<string>()
      const cur = pins ?? pinsOf(live)
      return new Set(freeSlots(live, cur, mover).map(t => `${t.day}|${t.slot}|${t.room}`))
    },
    [live, pins]
  )

  const move = useCallback(
    (mover: Placed, to: { day: number; slot: number; room: number }) => {
      if (!live) return
      const cur = pins ?? pinsOf(live)
      setReject(null)
      setWarn(null)
      /* 자리 교환 금지 (D-11) — 목적지가 비어 있지 않으면 아예 시도하지 않는다 */
      if (isOccupied(cur, to, mover.app.id)) {
        setReject([`이미 배정된 자리다. 자리 교환은 하지 않는다 — 빈 칸이나 예비일로 옮긴다.`])
        return
      }
      const next = movePin(cur, mover.app.id, to)
      const c = checkMove(apps, cfg, next, baseSoft)
      if (!c.result) {
        setReject(c.hard)
        return
      }
      setPins(next)
      setEdited(c.result)
      const warnings = [...c.hard, ...c.soft]
      setWarn(warnings.length ? warnings : null)
      /* 로그는 서버에 남긴다. 실패해도 이동 자체는 되돌리지 않는다 —
         기록이 안 됐다고 간사가 방금 한 조작을 잃으면 더 나쁘다. 대신 알린다. */
      void fetch('/api/moves', {
        method: 'POST',
        body: JSON.stringify({
          id: mover.app.id,
          from: { day: mover.day, slot: mover.slot, room: mover.room },
          to,
        }),
      })
        .then(r => r.json())
        .then(d => {
          if (d?.error) setWarn(w => [...(w ?? []), `이동 로그를 남기지 못했다 — ${d.error}`])
          else setMoves(d.moves ?? [])
        })
        .catch(e => setWarn(w => [...(w ?? []), `이동 로그를 남기지 못했다 — ${String(e)}`]))
    },
    [apps, cfg, live, pins, baseSoft]
  )

  const revert = useCallback(() => {
    setPins(null)
    setEdited(null)
    setReject(null)
    setWarn(null)
  }, [])

  const loadVersions = useCallback(async () => {
    const [v, mv] = await Promise.all([fetch('/api/versions'), fetch('/api/moves')])
    setVersions(((await v.json()).versions ?? []) as VersionRow[])
    setMoves(((await mv.json()).moves ?? []) as MoveRow[])
  }, [])

  const clearMoves = useCallback(async () => {
    const r = await fetch('/api/moves', { method: 'DELETE' })
    setMoves(((await r.json()).moves ?? []) as MoveRow[])
  }, [])

  const save = useCallback(
    async (label: string, note = '') => {
      if (!live) return
      setBusy(true)
      try {
        const r = await fetch('/api/versions', {
          method: 'POST',
          body: JSON.stringify({ label, note, cfg, pinned: pins ?? pinsOf(live) }),
        })
        const d = await r.json()
        if (d?.error) throw new Error(d.error)
        await loadVersions()
      } catch (e) {
        setReject([e instanceof Error ? e.message : String(e)])
      } finally {
        setBusy(false)
      }
    },
    [live, pins, cfg, loadVersions]
  )

  const restore = useCallback(
    async (id: number) => {
      setBusy(true)
      setReject(null)
      setWarn(null)
      try {
        const r = await fetch(`/api/versions?id=${id}`)
        const d = await r.json()
        if (d?.error) throw new Error(d.error)
        const c = checkMove(apps, cfg, d.pinned as Pin[], baseSoft)
        if (!c.result) throw new Error(c.hard.join(' · '))
        setPins(d.pinned)
        setEdited(c.result)
        /* 복원본이 지금 파라미터와 안 맞으면 위반이 남는다. 조용히 넘기지 않는다. */
        if (!c.ok) setWarn([`복원했지만 하드 위반이 남아 있다 — ${c.hard.join(' · ')}`])
        else if (c.soft.length) setWarn(c.soft)
      } catch (e) {
        setReject([e instanceof Error ? e.message : String(e)])
      } finally {
        setBusy(false)
      }
    },
    [apps, cfg, baseSoft]
  )

  const remove = useCallback(
    async (id: number) => {
      const r = await fetch(`/api/versions?id=${id}`, { method: 'DELETE' })
      const d = await r.json()
      setVersions(d.versions ?? [])
    },
    []
  )

  return {
    live,
    edited,
    movedIds,
    reject,
    warn,
    versions,
    moves,
    clearMoves,
    busy,
    hintsFor,
    move,
    revert,
    save,
    restore,
    remove,
    loadVersions,
    clearMsg: () => {
      setReject(null)
      setWarn(null)
    },
  }
}
