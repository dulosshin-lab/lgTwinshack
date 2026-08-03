import { useCallback, useMemo, useState } from 'react'
import { Sched, type Applicant, type Cfg, type Placed, type Result } from '@/core/schedule'
import { checkMove, freeSlots, isOccupied, movePin, pinsOf, type Pin } from './manualMove'
import * as db from '@/io/db'
import { nameMap, nowIso } from '@/io/dataset'

/** 이동 로그는 id 만 들고 있다 — 읽을 때 이름을 붙인다. 이름이 바뀌어도 로그가 안 틀어진다.
 *  서버의 _named_moves 와 같은 일이다. */
async function namedMoves(rows: db.Move[]): Promise<MoveRow[]> {
  const names = await nameMap()
  return rows.map(m => ({ ...m, name: names.get(m.applicant_id) ?? '(제외됨)' }))
}

/**
 * 지금 자료에 **없는 사람**을 가리키는 이동 기록을 걷어낸다.
 *
 * 자료가 바뀔 때마다 로그를 통째로 비우지 않는 이유가 있다 — 늦게 회신한 팀 파일을 하나
 * 더 올리는 것도 같은 경로로 들어오는데, 그때 기록을 지우면 "이미 통보한 사람은 안 움직인다"
 * 를 확인할 근거가 함께 사라진다. **없어진 사람 것만** 지우면 두 경우가 다 맞다:
 *   · 파일을 더했다  → 기존 사람이 그대로라 아무것도 안 지워진다
 *   · 명단을 갈았다  → 옛 사람이 전부 사라져 `(제외됨)` 줄만 정리된다
 *
 * ⚠ 명단을 아직 못 읽었을 때(names 가 빈 경우)는 **아무것도 지우지 않는다.**
 *    "지금 자료에 없다" 와 "아직 자료를 안 읽었다" 는 다르고, 후자에서 지우면 멀쩡한 로그가 날아간다.
 */
async function pruneMoves(rows: db.Move[]): Promise<db.Move[]> {
  const names = await nameMap()
  if (names.size === 0) return rows
  const gone = rows.filter(m => !names.has(m.applicant_id))
  if (!gone.length) return rows
  await Promise.all(gone.map(m => db.deleteMove(m.id).catch(() => {})))
  return rows.filter(m => names.has(m.applicant_id))
}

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
        setReject([`이미 배정된 자리입니다. 자리 교환은 하지 않습니다. 빈 칸이나 예비일로 옮겨 주세요.`])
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
      /* 로그는 브라우저 저장소에 남긴다. 실패해도 이동 자체는 되돌리지 않는다 —
         기록이 안 됐다고 간사가 방금 한 조작을 잃으면 더 나쁘다. 대신 알린다. */
      void db
        .addMove(mover.app.id, { day: mover.day, slot: mover.slot, room: mover.room }, to, '', nowIso())
        .then(namedMoves)
        .then(setMoves)
        .catch(e => setWarn(w => [...(w ?? []), `이동 로그를 남기지 못했습니다: ${String(e)}`]))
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
    const [v, mv] = await Promise.all([db.listVersions(), db.listMoves()])
    setVersions(v)
    /* 읽는 이 자리가 정리하기 좋은 지점이다 — 자료가 바뀐 뒤 처음 로그를 펼치는 순간이라
       화면에 `(제외됨)` 이 뜨기 전에 걷힌다 */
    setMoves(await namedMoves(await pruneMoves(mv)))
  }, [])

  const clearMoves = useCallback(async () => {
    await db.clearMoves()
    setMoves([])
  }, [])

  const save = useCallback(
    async (label: string, note = '') => {
      if (!live) return
      setBusy(true)
      try {
        const trimmed = label.trim().slice(0, 80)
        const pinned = pins ?? pinsOf(live)
        if (!trimmed || !pinned.length) throw new Error('버전 이름과 배정된 자리가 필요합니다')
        await db.saveVersion(trimmed, note.slice(0, 500), cfg as Record<string, unknown>, pinned, nowIso())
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
        const d = await db.getVersion(id)
        if (d === null) throw new Error(`없는 버전입니다: ${id}`)
        const c = checkMove(apps, cfg, d.pinned as Pin[], baseSoft)
        if (!c.result) throw new Error(c.hard.join(' · '))
        setPins(d.pinned)
        setEdited(c.result)
        /* 복원본이 지금 파라미터와 안 맞으면 위반이 남는다. 조용히 넘기지 않는다. */
        if (!c.ok) setWarn([`복원했으나 하드 제약 위반이 남아 있습니다: ${c.hard.join(' · ')}`])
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
      await db.deleteVersion(id)
      setVersions(await db.listVersions())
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
