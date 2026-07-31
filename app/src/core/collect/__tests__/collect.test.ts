/* ④ collect 단위 검사 */
import { describe, expect, it } from 'vitest'
import { mergeCandidates, mergeSubmissions, toPayload, type Candidate, type Submission } from '..'

const cand = (id: string, name: string, edu = '학사', extra: Partial<Candidate> = {}): Candidate =>
  ({ id, name, educationLevel: edu, major: '컴퓨터공학', appliedRole: 'AI·데이터', ...extra })

const sub = (requests: Submission['requests'], candidates?: Candidate[]): Submission =>
  ({ schemaVersion: '1.0', requests, candidates })

describe('mergeSubmissions', () => {
  it('여러 팀의 제출을 하나로 합친다', () => {
    const merged = mergeSubmissions([
      sub([{ candidateId: 'C-001', teamId: 'ai', teamName: 'AI솔루션팀', interviewers: ['김면접'] }]),
      sub([{ candidateId: 'C-001', teamId: 'art', teamName: '미술팀', interviewers: ['이면접'] }]),
    ])
    expect(merged).toHaveLength(2)
  })

  it('같은 (지원자, 팀) 이 겹치면 나중 제출이 이긴다 — 팀이 수정본을 다시 보낸 경우', () => {
    const merged = mergeSubmissions([
      sub([{ candidateId: 'C-001', teamId: 'ai', teamName: 'AI솔루션팀', interviewers: ['옛면접'] }]),
      sub([{ candidateId: 'C-001', teamId: 'ai', teamName: 'AI솔루션팀', interviewers: ['새면접'] }]),
    ])
    expect(merged).toEqual([expect.objectContaining({ interviewers: ['새면접'] })])
  })

  it('면접관이 없는 신청은 버린다 (편성 대상이 아니다)', () => {
    const merged = mergeSubmissions([
      sub([
        { candidateId: 'C-001', teamId: 'ai', teamName: 'AI솔루션팀', interviewers: [] },
        { candidateId: 'C-002', teamId: 'ai', teamName: 'AI솔루션팀', interviewers: ['  ', ''] },
        { candidateId: 'C-003', teamId: 'ai', teamName: 'AI솔루션팀', interviewers: ['김면접'] },
      ]),
    ])
    expect(merged.map(r => r.candidateId)).toEqual(['C-003'])
  })

  it('면접관 이름의 앞뒤 공백을 다듬고 중복을 없앤다', () => {
    const [r] = mergeSubmissions([
      sub([{ candidateId: 'C-001', teamId: 'ai', teamName: 'A', interviewers: [' 김면접 ', '김면접', '이면접'] }]),
    ])
    expect(r.interviewers).toEqual(['김면접', '이면접'])
  })

  it('지원자 명부도 합친다', () => {
    const merged = mergeCandidates([sub([], [cand('C-001', '가')]), sub([], [cand('C-002', '나')])])
    expect(merged.map(c => c.id)).toEqual(['C-001', 'C-002'])
  })
})

describe('toPayload', () => {
  const candidates = [cand('C-001', '김철수'), cand('C-002', '이영희', '석사'), cand('C-003', '박민수', '박사')]

  it('엑셀 경로와 같은 모양의 Payload 를 낸다', () => {
    const p = toPayload(candidates, [
      { candidateId: 'C-001', teamId: 'ai', teamName: 'AI솔루션팀', interviewers: ['김면접'] },
    ])
    expect(p.apps).toHaveLength(1)
    expect(p.apps[0]).toMatchObject({
      id: 1, name: '김철수', edu: '학사', teams: ['AI솔루션팀'], interviewers: ['김면접'],
    })
    expect(p.meta.requests_total).toBe(1)
    expect(p.meta.requests_matched).toBe(1)
  })

  it("문자열 id('C-001')를 숫자로 바꾸고 원본은 attrs 에 남긴다", () => {
    const p = toPayload(candidates, [
      { candidateId: 'C-003', teamId: 'ai', teamName: 'A팀', interviewers: ['김면접'] },
    ])
    expect(p.apps[0].id).toBe(3)
    expect(p.apps[0].attrs?.지원자번호).toBe('C-003')
  })

  it('복수 팀 신청은 합동면접으로 합쳐진다', () => {
    const p = toPayload(candidates, [
      { candidateId: 'C-001', teamId: 'ai', teamName: 'AI솔루션팀', interviewers: ['김면접'] },
      { candidateId: 'C-001', teamId: 'art', teamName: '미술팀', interviewers: ['이면접'] },
    ])
    expect(p.apps).toHaveLength(1)
    expect(p.apps[0].teams).toEqual(['AI솔루션팀', '미술팀'])
    expect(p.apps[0].interviewers).toEqual(['김면접', '이면접'])
    expect(p.apps[0].iv).toEqual([{ t: 'AI솔루션팀', n: '김면접' }, { t: '미술팀', n: '이면접' }])
  })

  it('명부에 없는 지원자는 사유와 함께 excluded', () => {
    const p = toPayload(candidates, [
      { candidateId: 'C-999', teamId: 'ai', teamName: 'A팀', interviewers: ['김면접'] },
    ])
    expect(p.apps).toHaveLength(0)
    expect(p.excluded[0]).toMatchObject({ reason: '지원자 명부 미존재', teams: ['A팀'] })
    expect(p.meta.requests_matched).toBe(0)
  })

  it('학력 구분을 알 수 없으면 excluded', () => {
    const p = toPayload([cand('C-004', '최수학', '전문학사')], [
      { candidateId: 'C-004', teamId: 'ai', teamName: 'A팀', interviewers: ['김면접'] },
    ])
    expect(p.apps).toHaveLength(0)
    expect(p.excluded[0].reason).toBe('학력 구분 불명(전문학사)')
  })

  it('학력 → 첫 팀 → 번호 순으로 정렬한다 (엑셀 경로와 같은 규칙)', () => {
    const p = toPayload(candidates, [
      { candidateId: 'C-003', teamId: 'b', teamName: 'B팀', interviewers: ['면접'] },
      { candidateId: 'C-002', teamId: 'b', teamName: 'B팀', interviewers: ['면접'] },
      { candidateId: 'C-001', teamId: 'a', teamName: 'A팀', interviewers: ['면접'] },
    ])
    expect(p.apps.map(a => a.edu)).toEqual(['학사', '석사', '박사'])
  })
})
