/* 변경 대응 단위 검사.

   이 절의 주장은 하나다 — **이미 통보한 사람은 안 움직인다.**
   그 주장이 실제로 성립하는지를 엔진을 돌려서 확인한다. */
import { describe, expect, it } from 'vitest'
import { Sched, type Applicant, type Cfg, type Result } from '@/core/schedule'
import {
  activePins, addableFrom, applyChanges, applySwaps, coordLabel, diffOf, diffLine,
  feasibleSlots, lockedIds, planSwaps, resolveBans, rosterOf, snapshotAll, snapshotDay, snapshotOf,
  type Ban, type Confirmed,
} from '..'

/* 합성 데이터 — sched.test.mjs 의 synth 와 같은 모양이다 */
function synth(spec: [string, string, number, string?][]): Applicant[] {
  const apps: Applicant[] = []
  let id = 1000
  for (const [edu, team, n, iv] of spec) {
    for (let i = 0; i < n; i++) {
      const name = iv ?? `${team}면접관`
      apps.push({
        id: id++, name: `${team}${i}`, edu: edu as Applicant['edu'],
        teams: [team], interviewers: [name], iv: [{ t: team, n: name }],
      })
    }
  }
  return apps
}

const CFG: Partial<Cfg> = { rooms: 3, sessions: 8, days: 0, startDate: '2026-08-17' }
const run = (apps: Applicant[], cfg: Partial<Cfg> = {}) => Sched.schedule(apps, { ...CFG, ...cfg })
const coordOf = (r: Result, id: number) => {
  const p = r.placed.find(x => x.app.id === id)
  return p ? `${p.day}/${p.slot}/${p.room}` : null
}

const NOW = '2026-08-01T09:00:00'
const snap = (r: Result) => snapshotOf(r, NOW)

describe('확정 고정 (A-1)', () => {
  it('일자를 확정하면 그 날 배치가 좌표로 굳는다', () => {
    const r = run(synth([['학사', 'A', 10], ['학사', 'B', 8]]))
    const pins = snapshotDay(r, 0)
    const day0 = r.placed.filter(p => p.day === 0)
    expect(pins).toHaveLength(day0.length)
    expect(pins.every(p => p.day === 0)).toBe(true)
  })

  it('확정분은 지원자가 취소돼도 자리가 그대로다', () => {
    const apps = synth([['학사', 'A', 12], ['학사', 'B', 10], ['석사', 'C', 6]])
    const before = run(apps)
    const confirmed: Confirmed[] = [{ day: 0, at: NOW, pins: snapshotDay(before, 0) }]

    /* 1일차가 아닌 사람 하나를 취소한다 — 확정분과 무관한 변경이다 */
    const victim = before.placed.find(p => p.day > 0)!
    const after = run(
      applyChanges(apps, { cancels: [{ id: victim.app.id, name: victim.app.name, reason: '본인 취소', at: NOW, teams: victim.teams }], adds: [], swaps: [] }),
      { pinned: activePins(confirmed, new Set()) },
    )

    for (const p of before.placed.filter(x => x.day === 0)) {
      expect(coordOf(after, p.app.id)).toBe(coordOf(before, p.app.id))
    }
    expect(coordOf(after, victim.app.id)).toBeNull()
  })

  it('개인별로 풀면 그 한 명만 다시 편성 대상이 된다', () => {
    const r = run(synth([['학사', 'A', 12], ['학사', 'B', 10]]))
    const confirmed: Confirmed[] = [{ day: 0, at: NOW, pins: snapshotDay(r, 0) }]
    const one = confirmed[0].pins[3].id

    expect(lockedIds(confirmed, new Set()).has(one)).toBe(true)
    expect(lockedIds(confirmed, new Set([one])).has(one)).toBe(false)
    expect(activePins(confirmed, new Set([one]))).toHaveLength(confirmed[0].pins.length - 1)
  })

  it('취소자의 핀은 엔진이 알아서 버린다 — 명단에서만 빼면 된다 (sched.js:210)', () => {
    const apps = synth([['학사', 'A', 9]])
    const r = run(apps)
    const pins = snapshotAll(r)
    const gone = apps[0].id
    const after = run(apps.filter(a => a.id !== gone), { pinned: pins })
    expect(after.placed).toHaveLength(apps.length - 1)
    expect(coordOf(after, gone)).toBeNull()
  })
})

describe('취소 정책 (A-2)', () => {
  const apps = synth([['학사', 'A', 12], ['학사', 'B', 9], ['석사', 'C', 7]])
  const before = run(apps)
  const victim = before.placed.find(p => p.day === 0)!
  const left = applyChanges(apps, {
    cancels: [{ id: victim.app.id, name: victim.app.name, reason: '불합격', at: NOW, teams: victim.teams }],
    adds: [], swaps: [],
  })

  it('자리를 비워두면 아무도 안 움직인다 — 재통보 0명', () => {
    const after = run(left, { pinned: snapshotAll(before) })
    const d = diffOf(snap(before), after)
    expect(d.applicants.filter(c => c.kind === '이동')).toHaveLength(0)
    expect(d.same).toBe(before.placed.length - 1)
  })

  it('뒤를 당기면 재통보 대상이 생긴다 — 대신 자리가 채워진다', () => {
    const after = run(left, { pinned: [] })
    const d = diffOf(snap(before), after)
    expect(d.total).toBe(before.placed.length)
    expect(d.applicants.some(c => c.kind === '취소')).toBe(true)
    /* 둘의 차이가 곧 정책의 값이다 — 어느 쪽이 옳은지는 운영이 정한다 */
    expect(d.applicants.length).toBeGreaterThan(1)
  })
})

describe('지원자 추가 (A-3)', () => {
  it('확정분을 건드리지 않고 빈 자리에만 들어간다', () => {
    const apps = synth([['학사', 'A', 10], ['학사', 'B', 8]])
    const before = run(apps)
    const confirmed: Confirmed[] = [{ day: 0, at: NOW, pins: snapshotDay(before, 0) }]

    const next = applyChanges(apps, {
      cancels: [],
      adds: [{ id: 9999, name: '늦은합격자', edu: '학사', teams: ['A'], interviewers: ['A면접관'], at: NOW }],
      swaps: [],
    })
    const after = run(next, { pinned: activePins(confirmed, new Set()) })

    expect(next).toHaveLength(apps.length + 1)
    expect(coordOf(after, 9999)).not.toBeNull()
    for (const p of before.placed.filter(x => x.day === 0)) {
      expect(coordOf(after, p.app.id)).toBe(coordOf(before, p.app.id))
    }
  })

  it('편입 후보는 면접관 미매칭 제외자만 — 마스터에 없는 사람은 넣을 근거가 없다', () => {
    const payload = {
      meta: {} as never, apps: [],
      excluded: [
        { id: 1, name: '가', reason: '면접관 미매칭', teams: ['A'] },
        { id: 2, name: null, reason: '마스터 미존재', teams: ['A'] },
        { id: 3, name: '다', reason: '학력 구분 불명(과정9)', teams: ['A'] },
        { id: 4, name: '라', reason: '면접관 미매칭', teams: ['B'] },
      ],
    }
    expect(addableFrom(payload, new Set([4])).map(e => e.id)).toEqual([1])
  })
})

describe('불가 시간대 (A-4 · A-5)', () => {
  it('그날 안 된다고 하면 다른 날로 옮기고 확정분은 안 건드린다', () => {
    const apps = synth([['학사', 'A', 12], ['학사', 'B', 10]])
    const base = run(apps)
    const confirmed: Confirmed[] = [{ day: 0, at: NOW, pins: snapshotDay(base, 0) }]
    const pins = activePins(confirmed, new Set())

    /* 확정 안 된 날에 있는 사람이 그 날을 못 온다고 한다 */
    const who = base.placed.find(p => p.day > 0)!
    const bans: Ban[] = [{ id: who.app.id, day: who.day, reason: '개인 사정', at: NOW }]

    const out = resolveBans(p => run(apps, { pinned: p }), bans, pins)
    expect(out.stuck).toHaveLength(0)
    expect(out.result!.placed.find(p => p.app.id === who.app.id)!.day).not.toBe(who.day)
    for (const p of base.placed.filter(x => x.day === 0)) {
      expect(coordOf(out.result!, p.app.id)).toBe(coordOf(base, p.app.id))
    }
  })

  it('팀 전체가 하루 못 오면 그 팀 면접이 그 날에서 사라진다', () => {
    const apps = synth([['학사', 'A', 10], ['학사', 'B', 10], ['학사', 'C', 10]])
    const base = run(apps)
    const day = base.placed.find(p => p.teams.includes('B'))!.day
    const bans: Ban[] = [{ team: 'B', day, reason: '팀 워크샵', at: NOW }]

    const out = resolveBans(p => run(apps, { pinned: p }), bans, [])
    const still = out.result!.placed.filter(p => p.day === day && p.teams.includes('B'))
    expect(still).toHaveLength(out.stuck.length)
  })

  it('옮길 수 있는 자리 목록은 ② 제약을 미리 걸러 낸다', () => {
    const r = run(synth([['학사', 'A', 6], ['학사', 'B', 6]]))
    const mover = r.placed[0]
    const slots = feasibleSlots(r, mover)
    for (const c of slots) {
      expect(r.grid[`${c.day}|${c.slot}|${c.room}`]).toBeUndefined()
      const clash = r.placed.some(
        p => p.app.id !== mover.app.id && p.day === c.day && p.slot === c.slot &&
             (p.teams.some(t => mover.teams.includes(t)) || p.interviewers.some(i => mover.interviewers.includes(i))),
      )
      expect(clash).toBe(false)
    }
  })
})

describe('면접관 풀과 교체 (A-5)', () => {
  const apps = synth([['학사', 'A', 8, '가면접'], ['학사', 'B', 8, '나면접']])

  it('회신에 적힌 사람 + 팀이 등록한 예비 면접관', () => {
    const roster = rosterOf(apps, 2)
    expect(roster.get('A')!.filter(m => m.source === 'data').map(m => m.name)).toEqual(['가면접'])
    expect(roster.get('A')!.filter(m => m.source === 'roster')).toHaveLength(2)
  })

  it('같은 팀에서 이름이 겹치지 않는다 — ② 는 이름 문자열로 돈다', () => {
    const roster = rosterOf(apps, 3)
    const all = [...roster.values()].flat().map(m => m.name)
    expect(new Set(all).size).toBe(all.length)
  })

  it('같은 입력이면 언제 만들어도 같은 예비 면접관이 나온다', () => {
    const a = [...rosterOf(apps, 2).get('A')!].map(m => m.name)
    const b = [...rosterOf(apps, 2).get('A')!].map(m => m.name)
    expect(a).toEqual(b)
  })

  it('면접관을 바꿔도 지원자의 시간·조는 그대로다 — 재통보가 필요 없다', () => {
    const before = run(apps)
    const roster = rosterOf(apps, 2)
    const plan = planSwaps(before, roster, { interviewer: '가면접', team: 'A', day: 0, reason: '출장', at: NOW })
    expect(plan.swaps.length).toBeGreaterThan(0)
    expect(plan.stuck).toHaveLength(0)

    const after = run(applySwaps(apps, plan.swaps), { pinned: snapshotAll(before) })
    const d = diffOf(snap(before), after)
    expect(d.changes.every(c => c.kind === '면접관')).toBe(true)
    expect(d.applicants).toHaveLength(0)                 // ← 지원자에게는 알릴 것이 없다
    expect(d.interviewers.map(x => x.name)).toContain('가면접')
  })

  it('대체할 사람이 없으면 stuck 으로 돌려준다 — 조용히 넘기지 않는다', () => {
    const before = run(apps)
    const bare = rosterOf(apps, 0)                        // 예비 면접관을 등록하지 않은 상태
    const plan = planSwaps(before, bare, { interviewer: '가면접', team: 'A', day: null, reason: '퇴사', at: NOW })
    expect(plan.swaps).toHaveLength(0)
    expect(plan.stuck.length).toBeGreaterThan(0)
  })
})

describe('변경 diff 와 재통보 명단 (A-6)', () => {
  const apps = synth([['학사', 'A', 10], ['학사', 'B', 8]])
  const before = run(apps)

  it('아무것도 안 바뀌면 명단이 비어 있다', () => {
    const d = diffOf(snap(before), run(apps))
    expect(d.changes).toHaveLength(0)
    expect(d.same).toBe(before.placed.length)
    expect(diffLine(d)).toContain(`${before.placed.length}명 중 0명`)
  })

  it('취소자는 지원자 명단에 남고 면접관 명단에도 뜬다', () => {
    const victim = before.placed[0]
    const after = run(apps.filter(a => a.id !== victim.app.id), { pinned: snapshotAll(before) })
    const d = diffOf(snap(before), after, new Map([[victim.app.id, victim.app.name]]))
    expect(d.applicants.map(c => c.kind)).toEqual(['취소'])
    expect(d.interviewers.some(x => x.items.some(c => c.id === victim.app.id))).toBe(true)
  })

  it('좌표 문구는 1부터 센다 — 화면과 CSV 가 같은 말을 쓴다', () => {
    expect(coordLabel({ day: 2, slot: 1, room: 0 })).toBe('3일차 2세션 1조')
    expect(coordLabel(null)).toBe('없음')
  })
})
