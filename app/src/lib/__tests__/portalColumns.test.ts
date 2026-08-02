/* ① 포털 「지원자 목록」 표의 순서 검사 — 열별 기준·빈 값·안정성·머리 누르기 주기.
   순서는 화면이 아니라 lib/portalColumns 가 정한다. 그래서 브라우저 없이 여기서 못 박는다.
   (실제로 머리를 눌러 첫 행이 바뀌는가는 scripts/e2e.mjs 가 빌드본에서 본다) */
import { describe, expect, it } from 'vitest'
import { nextSort, sortCandidates, type PortalSort } from '../portalColumns'
import type { PortalCandidate } from '../portalCore'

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

/** 학점·어학은 취합파일 명부에만 있다 — attributes 에 그 컬럼이 있을 때만 값이 선다 */
const withGpa = (id: string, gpa: number | null) =>
  cand({ id, attributes: gpa === null ? {} : { 최종학력_환산학점: gpa } })

const ids = (list: PortalCandidate[]) => list.map(c => c.id)
const by = (key: PortalSort['key'], dir: PortalSort['dir'] = 'asc'): PortalSort => ({ key, dir })

describe('지원자 목록 정렬 — 열별 기준', () => {
  it('지원자는 이름을 한국어 순으로 센다', () => {
    const list = [
      cand({ id: 'C-1', name: '한가람' }),
      cand({ id: 'C-2', name: '강나루' }),
      cand({ id: 'C-3', name: '나비' }),
    ]
    expect(ids(sortCandidates(list, by('name')))).toEqual(['C-2', 'C-3', 'C-1'])
    expect(ids(sortCandidates(list, by('name', 'desc')))).toEqual(['C-1', 'C-3', 'C-2'])
  })

  it('학력·전공은 학력이 먼저, 같으면 전공으로 가른다', () => {
    const list = [
      cand({ id: 'C-1', educationLevel: '석사', major: '기계공학' }),
      cand({ id: 'C-2', educationLevel: '박사', major: '화학' }),
      cand({ id: 'C-3', educationLevel: '석사', major: '고분자' }),
    ]
    expect(ids(sortCandidates(list, by('education')))).toEqual(['C-2', 'C-3', 'C-1'])
  })

  it('지원 분야는 그 값 하나로 센다', () => {
    const list = [
      cand({ id: 'C-1', appliedRole: '생산기술' }),
      cand({ id: 'C-2', appliedRole: '배터리' }),
      cand({ id: 'C-3', appliedRole: '전극기술' }),
    ]
    expect(ids(sortCandidates(list, by('role')))).toEqual(['C-2', 'C-1', 'C-3'])
    expect(ids(sortCandidates(list, by('role', 'desc')))).toEqual(['C-3', 'C-1', 'C-2'])
  })

  it('학점은 **숫자로** 센다 — 문자열로 재면 10 이 9 앞에 선다', () => {
    const list = [withGpa('C-1', 9), withGpa('C-2', 10), withGpa('C-3', 4.5)]
    expect(ids(sortCandidates(list, by('gpa')))).toEqual(['C-3', 'C-1', 'C-2'])
    expect(ids(sortCandidates(list, by('gpa', 'desc')))).toEqual(['C-2', 'C-1', 'C-3'])
  })

  it('학점이 없는 사람은 방향을 뒤집어도 뒤에 남는다', () => {
    const list = [withGpa('C-1', null), withGpa('C-2', 3.5), withGpa('C-3', 4.2)]
    expect(ids(sortCandidates(list, by('gpa')))).toEqual(['C-2', 'C-3', 'C-1'])
    expect(ids(sortCandidates(list, by('gpa', 'desc')))).toEqual(['C-3', 'C-2', 'C-1'])
  })

  it('어학은 문자열로 세고, 값이 없으면 뒤로 간다', () => {
    const lang = (id: string, exam: string | null) =>
      cand({ id, attributes: exam === null ? {} : { '공인어학성적1_시험명': exam, '공인어학성적1_점수/등급': '900' } })
    const list = [lang('C-1', null), lang('C-2', 'TOEIC'), lang('C-3', 'OPIc')]
    expect(ids(sortCandidates(list, by('lang')))).toEqual(['C-3', 'C-2', 'C-1'])
    expect(ids(sortCandidates(list, by('lang', 'desc')))).toEqual(['C-2', 'C-3', 'C-1'])
  })

  it('수상·자격증은 건수로 세고, 건수가 같으면 첫 수상명으로 가른다', () => {
    const list = [
      cand({ id: 'C-1', awards: ['나수상'] }),
      cand({ id: 'C-2', awards: [] }),
      cand({ id: 'C-3', awards: ['가수상'] }),
      cand({ id: 'C-4', awards: ['다수상', '라수상'] }),
    ]
    expect(ids(sortCandidates(list, by('awards')))).toEqual(['C-2', 'C-3', 'C-1', 'C-4'])
    expect(ids(sortCandidates(list, by('awards', 'desc')))).toEqual(['C-4', 'C-1', 'C-3', 'C-2'])
  })

  it('신청 상태는 내 팀이 이미 고른 사람이 앞이다', () => {
    const list = [cand({ id: 'C-1' }), cand({ id: 'C-2' }), cand({ id: 'C-3' })]
    const requested = new Set(['C-2'])
    expect(ids(sortCandidates(list, by('status'), requested))).toEqual(['C-2', 'C-1', 'C-3'])
    expect(ids(sortCandidates(list, by('status', 'desc'), requested))).toEqual(['C-1', 'C-3', 'C-2'])
  })
})

describe('지원자 목록 정렬 — 안정성과 해제', () => {
  it('값이 같으면 원래 순서를 지킨다 (안정 정렬)', () => {
    const list = [
      cand({ id: 'C-3', educationLevel: '학사', major: '전산' }),
      cand({ id: 'C-1', educationLevel: '학사', major: '전산' }),
      cand({ id: 'C-2', educationLevel: '학사', major: '전산' }),
    ]
    expect(ids(sortCandidates(list, by('education')))).toEqual(['C-3', 'C-1', 'C-2'])
    expect(ids(sortCandidates(list, by('education', 'desc')))).toEqual(['C-3', 'C-1', 'C-2'])
  })

  it('정렬을 걸지 않으면 들어온 목록 그대로다 — 원래 순서(지원자 번호 순)로 돌아간다', () => {
    const list = [cand({ id: 'C-3', name: '가' }), cand({ id: 'C-1', name: '나' })]
    expect(sortCandidates(list, null)).toBe(list)
  })

  it('원래 목록을 건드리지 않는다 — 화면이 이전 배열을 계속 그려도 어긋나지 않는다', () => {
    const list = [cand({ id: 'C-2', name: '나' }), cand({ id: 'C-1', name: '가' })]
    sortCandidates(list, by('name'))
    expect(ids(list)).toEqual(['C-2', 'C-1'])
  })
})

describe('표 머리 누르기 — 오름차순 → 내림차순 → 해제', () => {
  it('세 번 누르면 원래 순서로 돌아온다', () => {
    const first = nextSort(null, 'name')
    expect(first).toEqual({ key: 'name', dir: 'asc' })
    const second = nextSort(first, 'name')
    expect(second).toEqual({ key: 'name', dir: 'desc' })
    expect(nextSort(second, 'name')).toBeNull()
  })

  it('다른 열을 누르면 그 열의 오름차순부터 시작한다', () => {
    expect(nextSort({ key: 'name', dir: 'desc' }, 'gpa')).toEqual({ key: 'gpa', dir: 'asc' })
  })
})
