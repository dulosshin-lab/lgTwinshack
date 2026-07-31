import { Sched, type Cfg, type Placed, type Result } from '@/core/schedule'
import { widenRooms } from './useSchedule'

export interface Pin {
  id: number
  day: number
  slot: number
  room: number
}

export interface MoveCheck {
  ok: boolean
  /** 하드 위반(①②) — 수동 이동은 적용하되 운영 경고로 남긴다 */
  hard: string[]
  /** 소프트 변화(③④) — 허용하되 알린다 */
  soft: string[]
  result: Result | null
}

/** 현재 격자를 그대로 핀 배열로 굳힌다. 전원 핀 → 재편성이 무손실임을 test 로 확인했다. */
export function pinsOf(result: Result): Pin[] {
  return result.placed.map(p => ({ id: p.app.id, day: p.day, slot: p.slot, room: p.room }))
}

/** 한 명을 옮긴 핀 배열. 자리 교환은 정책상 금지(D-11)라 목적지가 비어 있어야 한다. */
export function movePin(pins: Pin[], id: number, to: Omit<Pin, 'id'>): Pin[] {
  return pins.map(q => (q.id === id ? { id, ...to } : q))
}

export function isOccupied(pins: Pin[], to: Omit<Pin, 'id'>, exceptId?: number) {
  return pins.some(
    q => q.id !== exceptId && q.day === to.day && q.slot === to.slot && q.room === to.room
  )
}

/* 이동을 실제로 편성해 보고 위반을 읽는다. 새 검증 로직을 쓰지 않는다 —
   validate() 가 수동 편집의 ①② 를 그대로 잡는다는 것을 측정으로 확인했다.
   60명 기준 2~21ms 라 드롭마다 돌려도 체감이 없다. */
export function checkMove(
  apps: Parameters<typeof Sched.schedule>[0],
  cfg: Partial<Cfg>,
  pins: Pin[],
  before: { r3: number; r4: number }
): MoveCheck {
  let result: Result
  try {
    /* 여기는 전원 핀이라 조 수 후보가 배치보다 좁게 잡힐 수 있다 — 실측 폭으로 넓힌다 */
    result = widenRooms(Sched.schedule(apps, { ...cfg, pinned: pins }))
  } catch (e) {
    return { ok: false, hard: [e instanceof Error ? e.message : String(e)], soft: [], result: null }
  }
  const V = Sched.validate(result)
  const hard = [...V.r1.map(x => `① ${x.detail}`), ...V.r2.map(x => `② ${x.detail}`)]

  const soft: string[] = []
  if (V.r3.length > before.r3) soft.push(`③ 연속 배치 끊김 ${before.r3} → ${V.r3.length}건`)
  if (V.r4.length > before.r4) soft.push(`④ 첫 타임 회피 ${before.r4} → ${V.r4.length}건`)
  /* 핀이 60명 전원인데 배정이 줄었다면 어딘가 놓지 못한 것이다 — 조용히 넘기면 사람이 사라진다 */
  if (result.unplaced.length) soft.push(`미배정 ${result.unplaced.length}명`)

  return { ok: hard.length === 0, hard, soft, result }
}

/** 옮길 수 있는 빈 슬롯 열거 — 조건 위반은 이동 후 검증 결과로 알린다 (FR-18) */
export function freeSlots(result: Result, pins: Pin[], mover: Placed): Omit<Pin, 'id'>[] {
  const R = Math.max(1, result.cfg.rooms)
  const out: Omit<Pin, 'id'>[] = []
  for (let day = 0; day < result.dates.length; day++) {
    for (let slot = 0; slot < result.cfg.sessions; slot++) {
      for (let room = 0; room < R; room++) {
        const to = { day, slot, room }
        if (isOccupied(pins, to, mover.app.id)) continue
        out.push(to)
      }
    }
  }
  return out
}
