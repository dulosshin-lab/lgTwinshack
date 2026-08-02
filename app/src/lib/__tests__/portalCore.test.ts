/* ① 포털 순수 로직(portalCore) 검사 — 명부 변환·검색·신청 병합·scheduler-input 계약.

   candidatesFromGrid 는 예전 public/portal/core.js 시절의 검사
   (core/collect/__tests__/portalRoster.test.ts)를 그대로 물려받았다 —
   포털이 React 로 들어오면서 로직도 src/lib/portalCore.ts 로 옮겨졌기 때문이다.
   (zip 해제·XML 해석은 브라우저 전용이라 scripts/e2e.mjs 가 실제 취합파일로 검사한다) */
import { describe, expect, it } from 'vitest'
import {
  buildSchedulerExport, candidatesFromGrid, closeFlow, emptyFlow, excelDate, filterCandidates,
  findHeaderRow, lockTeam, lockedAt, pruneRequests, publishFlow, removeRequest, reopenFlow,
  unlockTeam, upsertRequest,
  type PortalCandidate, type PortalFlow, type PortalRequest,
} from '../portalCore'

/** 취합파일 모양의 최소 격자 — 위에 그룹 헤더가 겹쳐 있고 실제 헤더는 그 아래다 */
function grid() {
  const header = [
    '지원자 번호', '한글성명', '최종학력_학교유형', '최종학력_학교명', '최종학력_주전공',
    '1지망_직무', '최종학력_환산학점', '자격증1_자격증명', '자격증2_자격증명', '생년월일',
  ]
  return {
    rows: [
      ['취합', null, '학교, 학력'],                      // 그룹 헤더 (r0)
      ['지원자 번호', '한글성명'],                        // 겹친 위쪽 헤더 (r1)
      [],
      header,                                            // 진짜 헤더 (r3) — 가장 아래를 골라야 한다
      [3226225, '새한별', '과정1', '사랑대학교', '온누리연산학부', '직무나', 3.97, '가상자격004', null, 36609],
      [3859176, '윤자유', '과정2', '타래대학교', '해오름설계학과', '직무가', 4.11, '가상자격009', '가상자격001', 35345],
      [1111111, '박미상', '과정9', '어딘가대학교', null, null, null, null, null, null],
      [3226225, '새한별', '과정1', '사랑대학교', '온누리연산학부', '직무나', 3.97, null, null, null], // 중복
      [null, '번호없음'],                                 // 지원자 번호 없음 — 건너뛴다
    ] as (string | number | null)[][],
  }
}

describe('포털 엑셀 명부 변환', () => {
  it('헤더 행은 「지원자 번호」가 있는 가장 아래 행이다', () => {
    expect(findHeaderRow(grid().rows)).toBe(3)
  })

  it('과정1/2/3 을 학사/석사/박사로 바꾸고 필드를 채운다', () => {
    const { candidates } = candidatesFromGrid(grid())
    expect(candidates.map(c => c.id)).toEqual(['3226225', '3859176', '1111111'])

    const first = candidates[0]
    expect(first.name).toBe('새한별')
    expect(first.educationLevel).toBe('학사')
    expect(first.school).toBe('사랑대학교')
    expect(first.major).toBe('온누리연산학부')
    expect(first.appliedRole).toBe('직무나')
    expect(first.awards).toEqual(['가상자격004'])
    expect(first.attributes?.['최종학력_환산학점']).toBe(3.97)
    expect(first.attributes?.['생년월일']).toBe(36609)

    expect(candidates[1].educationLevel).toBe('석사')
    expect(candidates[1].awards).toEqual(['가상자격009', '가상자격001'])
    /* 과정1/2/3 밖의 코드는 그대로 보인다 — 편성 쪽에서 '학력 구분 불명' 으로 제외된다 */
    expect(candidates[2].educationLevel).toBe('과정9')
    expect(candidates[2].major).toBe('미상')
  })

  it('중복 지원자 번호는 먼저 나온 행이 이기고 경고가 남는다', () => {
    const { candidates, warnings } = candidatesFromGrid(grid())
    expect(candidates.filter(c => c.id === '3226225')).toHaveLength(1)
    expect(warnings.some(w => w.includes('3226225'))).toBe(true)
  })

  it('헤더가 없으면 취합파일 형식이 아니라고 알린다', () => {
    expect(() => candidatesFromGrid({ rows: [['이름', '나이'], ['홍길동', 20]] }))
      .toThrow(/지원자 번호/)
  })

  it('엑셀 날짜 일련값을 YYYY-MM-DD 로 바꾸고, 날짜가 아닌 값은 그대로 둔다', () => {
    expect(excelDate(45292)).toBe('2024-01-01')
    expect(excelDate(25)).toBe(25)          // 나이 같은 작은 수는 날짜가 아니다
    expect(excelDate('학사')).toBe('학사')
  })
})

// ---------- 검색·신청·내보내기 ----------

const cand = (over: Partial<PortalCandidate>): PortalCandidate => ({
  id: 'C-001',
  name: '지원자 001',
  educationLevel: '학사',
  major: '컴퓨터공학',
  appliedRole: 'AI·데이터',
  school: '가람대학교',
  awards: [],
  ...over,
})

const req = (over: Partial<PortalRequest>): PortalRequest => ({
  candidateId: 'C-001',
  teamId: 'ai',
  teamName: 'AI솔루션팀',
  interviewers: ['김면접'],
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
})

describe('포털 검색·필터', () => {
  const candidates = [
    cand({ id: 'C-002', major: '기계공학', appliedRole: '생산기술', awards: ['수상A'] }),
    cand({ id: 'C-001' }),
    cand({ id: 'C-003', educationLevel: '석사', name: '박석사' }),
  ]
  const requests = [req({ candidateId: 'C-001', teamId: 'ai' }), req({ candidateId: 'C-002', teamId: 'robot' })]

  it('검색어는 이름·전공·학교·수상을 한 번에 훑고, 결과는 id 순이다', () => {
    expect(filterCandidates(candidates, [], { query: '컴퓨터' }).map(c => c.id)).toEqual(['C-001', 'C-003'])
    expect(filterCandidates(candidates, [], { query: '수상a' }).map(c => c.id)).toEqual(['C-002'])
    expect(filterCandidates(candidates, [], {}).map(c => c.id)).toEqual(['C-001', 'C-002', 'C-003'])
  })

  it('학력·수상 여부로 좁힌다', () => {
    expect(filterCandidates(candidates, [], { education: '석사' }).map(c => c.id)).toEqual(['C-003'])
    expect(filterCandidates(candidates, [], { awardStatus: 'awarded' }).map(c => c.id)).toEqual(['C-002'])
  })

  it('전공 필터는 부분 일치다 — 「기계」로 「기계공학」이 잡힌다', () => {
    expect(filterCandidates(candidates, [], { major: '기계' }).map(c => c.id)).toEqual(['C-002'])
  })

  it('신청 상태는 내 팀(teamId) 기준이다 — 다른 팀 신청은 미신청으로 본다', () => {
    expect(filterCandidates(candidates, requests, { status: 'requested', teamId: 'ai' }).map(c => c.id))
      .toEqual(['C-001'])
    expect(filterCandidates(candidates, requests, { status: 'unrequested', teamId: 'ai' }).map(c => c.id))
      .toEqual(['C-002', 'C-003'])
  })
})

describe('포털 신청 저장·취소', () => {
  it('같은 (지원자, 팀) 은 덮어쓰고 면접관은 다듬어 중복을 없앤다', () => {
    const one = upsertRequest([], req({ interviewers: [' 김면접 ', '김면접', '이면접', ' '] }))
    expect(one).toHaveLength(1)
    expect(one[0].interviewers).toEqual(['김면접', '이면접'])

    const two = upsertRequest(one, req({ interviewers: ['박면접'] }))
    expect(two).toHaveLength(1)
    expect(two[0].interviewers).toEqual(['박면접'])
  })

  it('면접관이 비면 저장하지 않고 던진다', () => {
    expect(() => upsertRequest([], req({ interviewers: [' ', ''] }))).toThrow('면접관을 한 명 이상')
  })

  it('취소는 그 (지원자, 팀) 만 지운다', () => {
    const requests = [req({ teamId: 'ai' }), req({ teamId: 'robot', teamName: '로봇응용기술팀' })]
    const next = removeRequest(requests, 'C-001', 'ai')
    expect(next).toHaveLength(1)
    expect(next[0].teamId).toBe('robot')
  })
})

describe('scheduler-input.json 계약', () => {
  it('지원자별로 묶고 teams·interviewers·iv 를 정렬해 낸다 — io/submissions 가 읽는 모양', () => {
    const candidates = [cand({ id: 'C-001' }), cand({ id: 'C-009', name: '두번째' })]
    const requests = [
      req({ candidateId: 'C-001', teamId: 'robot', teamName: '로봇응용기술팀', interviewers: ['정면접'] }),
      req({ candidateId: 'C-001', teamId: 'ai', teamName: 'AI솔루션팀', interviewers: ['김면접'] }),
      req({ candidateId: 'C-009', teamId: 'ai', teamName: 'AI솔루션팀', interviewers: ['박면접'] }),
      req({ candidateId: 'C-404', teamId: 'ai', teamName: 'AI솔루션팀' }),   // 명부에 없다 — 빠진다
    ]
    const out = buildSchedulerExport(candidates, requests, '2026-01-02T00:00:00.000Z')

    expect(out.schemaVersion).toBe('1.0')
    expect(out.exportedAt).toBe('2026-01-02T00:00:00.000Z')
    expect(out.meta).toEqual({ candidateCount: 2, requestCount: 4, teamCount: 2 })
    expect(out.apps.map(a => a.id)).toEqual(['C-001', 'C-009'])
    expect(out.apps[0].teams).toEqual(['AI솔루션팀', '로봇응용기술팀'])
    expect(out.apps[0].iv).toEqual([
      { t: 'AI솔루션팀', n: '김면접' },
      { t: '로봇응용기술팀', n: '정면접' },
    ])
    expect(out.apps[0].attrs).toEqual({ 최종학력_주전공: '컴퓨터공학', '1지망_직무': 'AI·데이터' })
  })

  it('신청이 없으면 apps 가 비고 meta 도 0 이다 — HR 화면의 빈 상태 그대로', () => {
    const out = buildSchedulerExport([cand({})], [], '2026-01-02T00:00:00.000Z')
    expect(out.apps).toEqual([])
    expect(out.meta).toEqual({ candidateCount: 0, requestCount: 0, teamCount: 0 })
  })
})

// ---------- 업무 흐름 (전달 · 선택 완료 · 명단 교체) ----------

describe('포털 흐름 — 전달과 잠금', () => {
  const AT = '2026-01-02T09:30:00.000Z'

  it('처음에는 미전달이고 잠긴 팀이 없다 — 팀 화면이 목록을 감추는 조건', () => {
    const flow = emptyFlow()
    expect(flow.published).toBeNull()
    expect(lockedAt(flow, 'ai')).toBeNull()
  })

  it('전달하면 인원과 시각이 남는다', () => {
    const flow = publishFlow(emptyFlow(), 467, AT)
    expect(flow.published).toEqual({ at: AT, count: 467 })
    expect(flow.locked).toEqual({})
  })

  it('잠금은 그 팀에만 걸리고, 팀이 스스로 다시 연다', () => {
    const published = publishFlow(emptyFlow(), 3, AT)
    const locked = lockTeam(published, 'ai', AT)
    expect(lockedAt(locked, 'ai')).toBe(AT)
    expect(lockedAt(locked, 'robot')).toBeNull()
    /* 전달 상태는 잠금과 무관하게 그대로다 — 한 팀이 마쳐도 다른 팀은 계속 고른다 */
    expect(locked.published).toEqual(published.published)

    const reopened = unlockTeam(locked, 'ai')
    expect(lockedAt(reopened, 'ai')).toBeNull()
    /* 다시 열어도 다른 팀의 완료는 남아 있어야 한다 */
    expect(lockedAt(unlockTeam(lockTeam(locked, 'robot', AT), 'ai'), 'robot')).toBe(AT)
  })

  it('원래 상태를 건드리지 않는다 — 화면이 이전 값을 계속 그려도 어긋나지 않는다', () => {
    const flow = emptyFlow()
    lockTeam(publishFlow(flow, 1, AT), 'ai', AT)
    expect(flow).toEqual({ published: null, locked: {}, closed: null })
  })
})

// ---------- 4단계 — 희망자 취합 마감 ----------

/* 마감은 **업무 신호**다. ② 편성은 같은 IndexedDB 를 실시간으로 읽으므로 마감 전에도
   신청은 이미 편성에 가 있다 — 여기서 검사하는 것은 "누가 더 못 고치게 되는가" 뿐이다. */
describe('포털 흐름 — 취합 마감과 해제', () => {
  const TEAM_IDS = ['ai', 'robot', 'future']
  const AT = '2026-01-02T09:30:00.000Z'
  const DONE = '2026-01-02T08:00:00.000Z'      // 어느 팀이 스스로 마친 시각 (마감보다 이르다)

  const published = (): PortalFlow => publishFlow(emptyFlow(), 3, '2026-01-02T07:00:00.000Z')

  it('처음에는 마감 전이다 — 옛 저장분에도 없던 값이라 null 이 기본이다', () => {
    expect(emptyFlow().closed).toBeNull()
  })

  it('마감하면 시각이 남고 넘겨받은 모든 팀이 잠긴다', () => {
    const closed = closeFlow(published(), TEAM_IDS, AT)
    expect(closed.closed).toEqual({ at: AT })
    for (const id of TEAM_IDS) expect(lockedAt(closed, id)).toBe(AT)
    /* 전달 상태는 그대로다 — 마감은 명단을 되돌리는 일이 아니다 */
    expect(closed.published).toEqual(published().published)
  })

  it('이미 마친 팀의 시각은 보존한다 — 그 팀이 언제 다 골랐는지가 사실이다', () => {
    const closed = closeFlow(lockTeam(published(), 'ai', DONE), TEAM_IDS, AT)
    expect(lockedAt(closed, 'ai')).toBe(DONE)
    expect(lockedAt(closed, 'robot')).toBe(AT)
  })

  it('원래 상태를 건드리지 않는다', () => {
    const before = lockTeam(published(), 'ai', DONE)
    closeFlow(before, TEAM_IDS, AT)
    expect(before.closed).toBeNull()
    expect(before.locked).toEqual({ ai: DONE })
  })

  it('마감을 풀어도 팀별 잠금은 남는다 — 고칠 팀이 각자 「선택 다시 열기」로 푼다', () => {
    const closed = closeFlow(lockTeam(published(), 'ai', DONE), TEAM_IDS, AT)
    const reopened = reopenFlow(closed)
    expect(reopened.closed).toBeNull()
    expect(reopened.locked).toEqual(closed.locked)
    expect(closed.closed).toEqual({ at: AT })            // 원본은 그대로다

    /* 마감이 풀린 뒤에는 팀이 스스로 열 수 있다 */
    expect(lockedAt(unlockTeam(reopened, 'ai'), 'ai')).toBeNull()
    expect(lockedAt(unlockTeam(reopened, 'ai'), 'robot')).toBe(AT)
  })

  it('옛 저장분(closed 없음)도 그대로 읽힌다 — io/db 의 기본값 보정과 같은 모양', () => {
    /* loadPortalFlow 가 { ...emptyFlow(), ...저장분 } 으로 읽는다 —
       closed 키가 없던 브라우저도 마감 전으로 시작하고, 그 위에서 마감이 정상 동작해야 한다 */
    const legacy = { published: { at: AT, count: 3 }, locked: { ai: DONE } }
    const flow: PortalFlow = { ...emptyFlow(), ...legacy }
    expect(flow.closed).toBeNull()

    const closed = closeFlow(flow, TEAM_IDS, AT)
    expect(closed.closed).toEqual({ at: AT })
    expect(lockedAt(closed, 'ai')).toBe(DONE)
  })
})

describe('포털 흐름 — 명단 교체 시 정합성', () => {
  const roster = [cand({ id: 'C-001' }), cand({ id: 'C-002' })]
  const requests = [
    req({ candidateId: 'C-001', teamId: 'ai' }),
    req({ candidateId: 'C-002', teamId: 'robot', teamName: '로봇응용기술팀' }),
    req({ candidateId: 'C-404', teamId: 'ai' }),
  ]

  it('새 명단에 없는 지원자의 신청만 정리한다', () => {
    const { kept, dropped } = pruneRequests(requests, roster)
    expect(kept.map(r => r.candidateId)).toEqual(['C-001', 'C-002'])
    expect(dropped.map(r => r.candidateId)).toEqual(['C-404'])
  })

  it('같은 명단을 다시 올리면 한 건도 지우지 않는다', () => {
    const { kept, dropped } = pruneRequests(requests.slice(0, 2), roster)
    expect(kept).toHaveLength(2)
    expect(dropped).toEqual([])
  })

  it('명단을 갈아타면 흐름은 처음으로 돌아간다 — 전달 전 · 잠금 없음', () => {
    const before = lockTeam(publishFlow(emptyFlow(), 2, '2026-01-02T09:30:00.000Z'), 'ai', '2026-01-02T09:40:00.000Z')
    expect(before.published).not.toBeNull()

    /* 새 명단은 전달부터 다시다 — 옛 명단 기준의 「선택 완료」가 남아 있으면 거짓말이 된다 */
    const after = emptyFlow()
    expect(after.published).toBeNull()
    expect(after.locked).toEqual({})
  })
})
