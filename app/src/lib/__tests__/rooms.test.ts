/* 격자 폭 회귀 검사.

   전원을 핀으로 굳히면(버전 복원 · A절의 '자리 비워두기') scheduleAuto 는 어느 조 수 후보를 써도
   배치가 같아지므로 **가장 좁은 후보**를 고른다. 격자는 cfg.rooms 만큼만 열을 그리니
   그대로 두면 배정이 끝난 사람이 화면에서 사라진다 — 실 데이터 60명에서 25명이 사라졌다.

   엔진은 고치지 않고 결과의 폭만 실측까지 넓힌다. 그 약속을 여기서 지킨다. */
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { Sched, type Payload } from '@/core/schedule'
import { widenRooms } from '../useSchedule'

const GOLDEN = path.resolve(import.meta.dirname, '../../../../tests/golden/payload.json')
const has = fs.existsSync(GOLDEN)
const CFG = { rooms: 'auto' as const, days: 0, sessions: 8, amSessions: 4, startDate: '2026-08-17' }
const peakOf = (r: { placed: { room: number }[] }) =>
  r.placed.length ? Math.max(...r.placed.map(p => p.room + 1)) : 0

describe.skipIf(!has)('격자 폭', () => {
  const payload = has ? (JSON.parse(fs.readFileSync(GOLDEN, 'utf8')) as Payload) : null

  it('전원 핀으로 재편성해도 배정된 사람이 격자에서 사라지지 않는다', () => {
    const base = Sched.scheduleAuto(payload!.apps, CFG)
    const pins = base.placed.map(p => ({ id: p.app.id, day: p.day, slot: p.slot, room: p.room }))

    /* 뒤쪽 일자의 한 명을 취소하고 나머지는 전원 고정 — A-2 '자리를 비워둔다' 와 같은 상황 */
    const gone = base.placed.find(p => p.day > 0)!.app.id
    const after = Sched.scheduleAuto(payload!.apps.filter(a => a.id !== gone), { ...CFG, pinned: pins })

    expect(peakOf(after)).toBeGreaterThan(after.cfg.rooms)   // 엔진이 좁게 보고한다 (원인)
    const fixed = widenRooms(after)
    expect(fixed.cfg.rooms).toBe(peakOf(fixed))
    expect(fixed.placed.every(p => p.room < fixed.cfg.rooms)).toBe(true)
  })

  it('넓힐 필요가 없으면 건드리지 않는다', () => {
    const r = Sched.scheduleAuto(payload!.apps, CFG)
    const before = r.cfg.rooms
    expect(widenRooms(r).cfg.rooms).toBe(before)
  })
})
