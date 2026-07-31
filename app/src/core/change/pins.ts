/* 확정 통보분을 좌표로 박제한다.

   엔진(sched.js)은 `cfg.pinned` 로 "이 사람은 이 자리" 를 강제할 수 있다.
   A절이 하는 일은 **거기에 무엇을 넣을지 정하는 것뿐**이다 — 엔진은 손대지 않는다. */
import type { Result } from '@/core/schedule'

export interface Coord {
  day: number
  slot: number
  room: number
}

export interface Pin extends Coord {
  id: number
}

/**
 * 일자 하나를 확정한 기록.
 *
 * `pins` 는 확정을 누른 **그 순간의 좌표**다. 나중에 다시 계산하지 않는다 —
 * 이미 메일로 나간 시각은 재편성 결과가 어떻게 나오든 그대로여야 하기 때문이다.
 * 다시 계산하는 순간 "확정" 이라는 말이 뜻을 잃는다.
 */
export interface Confirmed {
  day: number
  /** 확정 시점 — 언제 통보했는지가 나중에 분쟁의 근거가 된다 */
  at: string
  pins: Pin[]
}

/** 일자 하나의 배치를 좌표로 굳힌다 */
export function snapshotDay(result: Result, day: number): Pin[] {
  return result.placed
    .filter(p => p.day === day)
    .map(p => ({ id: p.app.id, day: p.day, slot: p.slot, room: p.room }))
    .sort((a, b) => a.slot - b.slot || a.room - b.room)
}

/**
 * 엔진에 넘길 핀.
 *
 * 확정 일자 전체에서 **개인별로 푼 사람**(released)만 뺀다.
 * 리스케줄을 요청한 한 명 때문에 그 날 40명을 통째로 풀 수는 없다.
 *
 * 취소자는 여기서 거르지 않는다 — sched.js:210 이 명단에 없는 핀을 알아서 버린다.
 */
export function activePins(list: readonly Confirmed[], released: ReadonlySet<number>): Pin[] {
  const out: Pin[] = []
  const seen = new Set<number>()
  for (const c of list) {
    for (const p of c.pins) {
      if (released.has(p.id) || seen.has(p.id)) continue
      seen.add(p.id)
      out.push(p)
    }
  }
  return out
}

/**
 * 배치 전체를 좌표로 굳힌다.
 *
 * A-2 의 "자리를 비워둔다" 정책이 쓴다 — 취소가 나도 **아무도 안 움직이게** 하려면
 * 확정분만으로는 모자라고 그 순간 격자 전체를 핀으로 눌러야 한다.
 */
export function snapshotAll(result: Result): Pin[] {
  return result.placed.map(p => ({ id: p.app.id, day: p.day, slot: p.slot, room: p.room }))
}

/** 격자에서 자물쇠를 그릴 대상 */
export function lockedIds(list: readonly Confirmed[], released: ReadonlySet<number>): Set<number> {
  return new Set(activePins(list, released).map(p => p.id))
}

/** 확정 일자 목록 (오름차순) */
export function confirmedDays(list: readonly Confirmed[]): number[] {
  return [...new Set(list.map(c => c.day))].sort((a, b) => a - b)
}
