import { useMemo } from 'react'
import { Sched, type Applicant, type Block, type Cfg, type MinDays, type Result, type Validation } from '@/core/schedule'

export interface ScheduleState {
  result: Result | null
  validation: Validation | null
  blocks: Block[]
  min: MinDays
  /** 사전 검사 — 목표 일수가 물리적 하한 밑이면 편성을 시작하지 않는다 */
  blocked: { need: number; team: string; requests: number; sessions: number } | null
  /** 사후 검사 — cfg.days 는 상한이 아니라 하한이라 결과가 목표를 넘길 수 있다 */
  shortfall: { target: number; actual: number } | null
  ms: number
  error: string | null
}

/* KPI 카드가 읽는 roomsPlan(피크·좌석·라벨)은 scheduleAuto 만 채운다.
   조 수를 지정한 경로에도 같은 모양을 만들어 준다 — 엔진은 건드리지 않는다. */
function planOf(r: Result, rooms: Cfg['rooms']): Result['roomsPlan'] {
  const bySlot = new Map<string, number>()
  r.placed.forEach(p => {
    const k = `${p.day}|${p.slot}`
    bySlot.set(k, Math.max(bySlot.get(k) ?? 0, p.room + 1))
  })
  const seats = [...bySlot.values()].reduce((a, b) => a + b, 0)
  const map = typeof rooms === 'object' ? rooms : null
  return {
    map,
    peak: r.placed.length ? Math.max(...r.placed.map(p => p.room + 1)) : 0,
    seats,
    label: map
      ? '학력별 ' + Object.entries(map).map(([e, n]) => `${e[0]}${n}`).join('·')
      : `고정 ${rooms}조`,
    dMin: null,
  }
}

/**
 * 결과의 조 수를 실측 피크까지 넓힌다.
 *
 * `cfg.pinned` 가 배치를 결정하면 엔진이 고른 조 수 후보(`cfg.rooms`)가 실제 배치보다 좁을 수 있다.
 * `scheduleAuto` 는 후보마다 돌려 보고 고르는데, 전원이 핀이면 어느 후보를 써도 배치가 같아
 * **가장 좁은 후보**가 이긴다. 그런데 격자는 `cfg.rooms` 만큼만 열을 그린다 —
 * 그대로 두면 배정이 된 사람이 화면에서 사라진다 (60명 중 25명이 사라지는 것을 실측했다).
 *
 * 엔진은 고치지 않는다. 결과의 폭만 실제 쓰인 만큼 넓혀 준다.
 */
export function widenRooms(r: Result): Result {
  const peak = r.placed.length ? Math.max(...r.placed.map(p => p.room + 1)) : 0
  if (peak > r.cfg.rooms) r.cfg = { ...r.cfg, rooms: peak }
  return r
}

/** 파라미터 상태 → 엔진 호출 → 결과·검증. 편성 호출은 이 훅 한 곳에만 있다.
 *  격자 컴포넌트가 엔진을 직접 부르기 시작하면 파라미터 변경마다
 *  어디서 몇 번 재편성되는지 추적이 안 된다. */
export function useSchedule(apps: Applicant[], cfg: Partial<Cfg>): ScheduleState {
  const key = JSON.stringify(cfg)
  return useMemo<ScheduleState>(() => {
    const empty = { result: null, validation: null, blocks: [], ms: 0, shortfall: null, error: null }
    const min = Sched.minDays(apps, cfg)
    if (!apps.length) return { ...empty, min, blocked: null }

    const target = cfg.days ?? 0
    if (min !== 0 && target > 0 && target < min.days)
      return {
        ...empty,
        min,
        blocked: { need: min.days, team: min.team, requests: min.requests, sessions: min.sessions },
      }

    const t0 = performance.now()
    let result: Result | null = null
    let error: string | null = null
    try {
      /* scheduleAuto 는 autoRooms 후보군에서 최적을 고르며 cfg.rooms 를 읽지 않는다.
         그래서 '자동 산출' 일 때만 부른다 — 조 수를 지정했으면 그 값을 지켜야 한다.
         (전에는 항상 scheduleAuto 라서 조 수 드롭다운이 아무 효과가 없었다) */
      const rooms = cfg.rooms ?? 'auto'
      result = rooms === 'auto' ? Sched.scheduleAuto(apps, cfg) : Sched.schedule(apps, cfg)
      if (result) result = widenRooms(result)
      if (result && rooms !== 'auto') result.roomsPlan = planOf(result, rooms)
    } catch (e) {
      error = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
    }
    const ms = Math.round(performance.now() - t0)
    if (!result) return { ...empty, min, blocked: null, ms, error }

    return {
      result,
      validation: Sched.validate(result),
      blocks: Sched.blocksOf(result.placed),
      min,
      blocked: null,
      shortfall: target > 0 && result.totalDays > target ? { target, actual: result.totalDays } : null,
      ms,
      error: null,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apps, key])
}
