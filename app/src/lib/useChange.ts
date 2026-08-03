/* A절 변경 대응의 상태. 확정 이후에 생긴 일을 모아 두고 엔진 입력 둘을 만든다.

     apps        ← 취소·추가·면접관 교체를 반영한 대상 명단
     cfg.pinned  ← 확정 통보분(+ 금지 자리 회피)

   규칙은 전부 core/change 에 있다. 여기는 그것을 붙들고 브라우저에 남기는 일만 한다.
   편성 호출은 useSchedule 한 곳이라는 원칙을 지키려고, 이 훅은 **불가 시간대가 등록됐을 때만**
   엔진을 직접 부른다 (금지 자리를 피한 핀을 만들려면 결과를 한 번 봐야 하기 때문이다). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Sched, type Applicant, type Cfg, type Payload, type Placed, type Result } from '@/core/schedule'
import {
  activePins, applyChanges, cancelledNames, confirmedDays, diffOf, lockedIds, planSwaps,
  resolveBans, rosterOf, snapshotAll, snapshotDay, snapshotOf,
  type Added, type Ban, type Cancel, type CancelReason, type Confirmed, type IvBlock,
  type Pin, type Roster, type Snapshot, type Swap,
} from '@/core/change'
import { widenRooms } from './useSchedule'
import * as db from '@/io/db'
import { nowIso } from '@/io/dataset'

/** 취소한 자리를 어떻게 할 것인가 — 기술이 아니라 운영의 선택이다 */
export type CancelPolicy = 'hold' | 'pull'

export const POLICY_LABEL: Record<CancelPolicy, string> = {
  hold: '자리 비우기',
  pull: '뒤 당기기',
}

interface Persist {
  confirmed: Confirmed[]
  released: number[]
  cancels: Cancel[]
  adds: Added[]
  swaps: Swap[]
  ivBlocks: IvBlock[]
  bans: Ban[]
  policy: CancelPolicy
  /** 마지막으로 통보한 배치 — 재통보 명단의 기준선 */
  baseline: Snapshot | null
}

const EMPTY: Persist = {
  confirmed: [], released: [], cancels: [], adds: [], swaps: [],
  ivBlocks: [], bans: [], policy: 'hold', baseline: null,
}

export function useChange(payload: Payload | null, cfg: Cfg) {
  const [s, setS] = useState<Persist>(EMPTY)
  const [loaded, setLoaded] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  /* 저장은 배경으로 돌린다 — 실패해도 화면 조작을 되돌리지 않는다.
     기록이 안 됐다고 방금 한 확정을 잃으면 더 나쁘다. 대신 알린다. (useManual 과 같은 방침) */
  const first = useRef(true)
  useEffect(() => {
    void db.getChange<Persist>()
      .then(v => v && setS({ ...EMPTY, ...v }))
      .catch(() => setNote('저장된 변경 이력을 읽지 못했습니다'))
      .finally(() => setLoaded(true))
  }, [])
  useEffect(() => {
    if (!loaded) return
    if (first.current) { first.current = false; return }
    void db.saveChange(s).catch(() => setNote('변경 이력을 저장하지 못했습니다. 새로고침하면 사라집니다.'))
  }, [s, loaded])

  const patch = useCallback((p: Partial<Persist>) => setS(v => ({ ...v, ...p })), [])

  const releasedSet = useMemo(() => new Set(s.released), [s.released])
  const base = useMemo(() => payload?.apps ?? [], [payload])

  /** 엔진에 넘길 대상 명단 */
  const apps = useMemo(
    () => applyChanges(base, { cancels: s.cancels, adds: s.adds, swaps: s.swaps }),
    [base, s.cancels, s.adds, s.swaps],
  )

  const roster: Roster = useMemo(() => rosterOf(base), [base])

  /** 확정 통보분 — 자물쇠가 붙는 사람. 정책과 무관하게 이것만이 "통보했다" 는 뜻이다 */
  const locked = useMemo(() => lockedIds(s.confirmed, releasedSet), [s.confirmed, releasedSet])

  /* 엔진에 넘길 핀.
     '자리를 비워둔다' 는 확정분만으로는 안 된다 — 취소가 나도 **아무도** 안 움직이려면
     통보 시점 격자 전체를 눌러야 한다. 다만 취소가 실제로 생겼을 때만 그렇게 한다.
     아무 일도 없는데 전원을 눌러 두면 파라미터를 바꿔도 편성이 꿈쩍 않는다. */
  const basePins = useMemo<Pin[]>(() => {
    if (s.policy === 'hold' && s.baseline && s.cancels.length) {
      return s.baseline.entries
        .filter(e => !releasedSet.has(e.id))
        .map(e => ({ id: e.id, day: e.day, slot: e.slot, room: e.room }))
    }
    return activePins(s.confirmed, releasedSet)
  }, [s.policy, s.baseline, s.cancels.length, s.confirmed, releasedSet])

  const runOnce = useCallback(
    (pinned: Pin[]): Result | null => {
      try {
        const c = { ...cfg, pinned }
        return widenRooms(cfg.rooms === 'auto' ? Sched.scheduleAuto(apps, c) : Sched.schedule(apps, c))
      } catch {
        return null
      }
    },
    [apps, cfg],
  )

  /* 불가 시간대가 있을 때만 엔진을 미리 돌린다 — 없으면 확정 핀이 곧 최종 핀이다 */
  const avoided = useMemo(() => {
    if (!s.bans.length) return { pins: basePins, stuck: [] as Placed[] }
    /* 확정분만 못 옮긴다 — '자리 비우기' 로 눌린 사람은 불가를 피해 옮겨도 된다 */
    const r = resolveBans(runOnce, s.bans, basePins, { immovable: locked })
    return { pins: r.pins, stuck: r.stuck }
  }, [s.bans, basePins, runOnce, locked])

  const names = useMemo(() => cancelledNames({ cancels: s.cancels, adds: s.adds, swaps: s.swaps }), [s.cancels, s.adds, s.swaps])

  // ---------- A-1 확정 ----------

  const confirmDay = useCallback((result: Result, day: number) => {
    const pins = snapshotDay(result, day)
    if (!pins.length) { setNote(`${day + 1}일차에 배치된 면접이 없습니다`); return }
    const at = nowIso()
    setS(v => ({
      ...v,
      confirmed: [...v.confirmed.filter(c => c.day !== day), { day, at, pins }].sort((a, b) => a.day - b.day),
      /* 확정 = 통보다. 재통보 명단의 기준선을 지금으로 옮긴다 */
      baseline: snapshotOf(result, at),
      released: v.released.filter(id => !pins.some(p => p.id === id)),
    }))
  }, [])

  const unconfirmDay = useCallback((day: number) => {
    setS(v => ({ ...v, confirmed: v.confirmed.filter(c => c.day !== day) }))
  }, [])

  /** 개인별 해제 — 리스케줄을 요청한 한 명 때문에 그 날 전체를 풀지 않으려는 것이다 */
  const release = useCallback((id: number) => {
    setS(v => ({ ...v, released: v.released.includes(id) ? v.released : [...v.released, id] }))
  }, [])

  const relock = useCallback((id: number) => {
    setS(v => ({ ...v, released: v.released.filter(x => x !== id) }))
  }, [])

  /** 재통보를 마쳤다 — 지금 배치를 새 기준으로 삼는다 */
  const markNotified = useCallback((result: Result) => {
    setS(v => ({ ...v, baseline: snapshotOf(result, nowIso()) }))
  }, [])

  // ---------- A-2 취소 ----------

  const cancel = useCallback((result: Result, id: number, reason: CancelReason) => {
    const p = result.placed.find(x => x.app.id === id) ?? null
    const from = p ?? apps.find(a => a.id === id)
    if (!from) { setNote(`대상에 없는 지원자입니다: #${id}`); return }
    const c: Cancel = {
      id,
      name: 'app' in from ? from.app.name : (from as Applicant).name,
      reason,
      at: nowIso(),
      teams: 'app' in from ? from.teams.slice() : (from as Applicant).teams.slice(),
    }
    setS(v => ({ ...v, cancels: [...v.cancels.filter(x => x.id !== id), c] }))
  }, [apps])

  const undoCancel = useCallback((id: number) => {
    setS(v => ({ ...v, cancels: v.cancels.filter(c => c.id !== id) }))
  }, [])

  const setPolicy = useCallback((policy: CancelPolicy) => patch({ policy }), [patch])

  /**
   * 취소 전에 두 정책을 실제로 돌려 보여준다.
   * "안전한 쪽 / 짧아지는 쪽" 이라는 말보다 **몇 명이 재통보 대상인가**가 정확하다.
   */
  const previewCancel = useCallback(
    (result: Result, id: number) => {
      if (!s.baseline) return null
      const p = result.placed.find(x => x.app.id === id)
      const next = applyChanges(base, {
        cancels: [...s.cancels, { id, name: p?.app.name ?? `#${id}`, reason: '본인 취소', at: nowIso(), teams: p?.teams ?? [] }],
        adds: s.adds, swaps: s.swaps,
      })
      const go = (pinned: Pin[]) => {
        try {
          const c = { ...cfg, pinned }
          return widenRooms(cfg.rooms === 'auto' ? Sched.scheduleAuto(next, c) : Sched.schedule(next, c))
        } catch { return null }
      }
      const holdPins = s.baseline.entries
        .filter(e => !releasedSet.has(e.id))
        .map(e => ({ id: e.id, day: e.day, slot: e.slot, room: e.room }))
      const hold = go(holdPins)
      const pull = go(activePins(s.confirmed, releasedSet))
      const read = (r: Result | null) =>
        r ? { moved: diffOf(s.baseline, r, names).applicants.filter(c => c.kind === '이동').length, days: r.totalDays } : null
      return { hold: read(hold), pull: read(pull) }
    },
    [base, cfg, names, releasedSet, s.adds, s.baseline, s.cancels, s.confirmed, s.swaps],
  )

  // ---------- A-3 추가 ----------

  const add = useCallback((a: Omit<Added, 'at'>) => {
    setS(v => ({ ...v, adds: [...v.adds.filter(x => x.id !== a.id), { ...a, at: nowIso() }] }))
  }, [])

  const undoAdd = useCallback((id: number) => {
    setS(v => ({ ...v, adds: v.adds.filter(a => a.id !== id) }))
  }, [])

  // ---------- A-4 · A-5 불가 ----------

  const addBan = useCallback((b: Omit<Ban, 'at'>) => {
    setS(v => ({ ...v, bans: [...v.bans, { ...b, at: nowIso() }] }))
  }, [])

  const removeBan = useCallback((i: number) => {
    setS(v => ({ ...v, bans: v.bans.filter((_, k) => k !== i) }))
  }, [])

  /**
   * 면접관 한 명을 불가로 등록하고 **같은 팀 다른 면접관으로 교체**한다.
   * 지원자의 시간·조는 그대로다 — 그래서 지원자에게는 재통보가 필요 없다.
   */
  const blockInterviewer = useCallback(
    (result: Result, b: Omit<IvBlock, 'at'>) => {
      const at = nowIso()
      const block: IvBlock = { ...b, at }
      const blocked = new Set([...s.ivBlocks.map(x => x.interviewer), b.interviewer])
      const plan = planSwaps(result, roster, block, blocked)
      setS(v => ({ ...v, ivBlocks: [...v.ivBlocks, block], swaps: [...v.swaps, ...plan.swaps] }))
      if (plan.stuck.length) {
        setNote(
          `${b.interviewer} 대신 들어갈 사람이 없는 면접이 ${plan.stuck.length}건 있습니다. ` +
          `그 면접만 시간을 옮기거나 팀 명부에 면접관을 더 등록해 주세요.`,
        )
      }
      return plan
    },
    [roster, s.ivBlocks],
  )

  const removeIvBlock = useCallback((i: number) => {
    setS(v => {
      const gone = v.ivBlocks[i]
      if (!gone) return v
      return {
        ...v,
        ivBlocks: v.ivBlocks.filter((_, k) => k !== i),
        /* 불가를 풀면 그 사람을 밀어냈던 교체도 함께 되돌린다 */
        swaps: v.swaps.filter(w => !(w.from === gone.interviewer && w.team === gone.team && w.at === gone.at)),
      }
    })
  }, [])

  const reset = useCallback(() => {
    setS(EMPTY)
    setNote(null)
    void db.clearChange().catch(() => {})
  }, [])

  const touched =
    s.confirmed.length > 0 || s.cancels.length > 0 || s.adds.length > 0 ||
    s.swaps.length > 0 || s.bans.length > 0 || s.ivBlocks.length > 0

  return {
    ...s,
    loaded, note, clearNote: () => setNote(null),
    apps, pins: avoided.pins, stuck: avoided.stuck, locked, roster, names, touched,
    days: confirmedDays(s.confirmed),
    releasedSet,
    confirmDay, unconfirmDay, release, relock, markNotified,
    cancel, undoCancel, setPolicy, previewCancel,
    add, undoAdd,
    addBan, removeBan, blockInterviewer, removeIvBlock,
    reset,
    /** 취소·추가 없이 지금 격자를 통째로 굳힌 좌표 — 미리보기와 검사가 쓴다 */
    freeze: snapshotAll,
  }
}
