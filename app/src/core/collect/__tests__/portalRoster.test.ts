/* 포털의 엑셀 명부 변환(candidatesFromGrid) 검사.

   public/portal/core.js 는 빌드 없는 UMD 라 여기서 require 로 그대로 읽는다 —
   포털과 테스트가 **같은 파일**을 보므로 복사본이 어긋날 일이 없다.
   (zip 해제·XML 해석은 브라우저 전용이라 scripts/e2e.mjs 가 실제 취합파일로 검사한다) */
import { describe, expect, it } from 'vitest'

/* core.js 는 빌드 없는 UMD 다. 실행 환경에 따라 붙는 자리가 다르다 —
   vitest(vite 변환)는 CJS 로 보고 default 로, 순수 node ESM 은 globalThis.PortalCore 로.
   둘 다 받아 준다. */
const ns = (await import('../../../../public/portal/core.js')) as { default?: unknown }
const PortalCore = (ns.default ?? (globalThis as Record<string, unknown>).PortalCore) as {
  findHeaderRow: (rows: unknown[][], maxRows?: number) => number
  candidatesFromGrid: (grid: { rows: unknown[][] }) => {
    candidates: {
      id: string
      name: string
      educationLevel: string
      major: string
      appliedRole: string
      school: string
      awards: string[]
      attributes: Record<string, unknown>
    }[]
    warnings: string[]
  }
  excelDate: (v: unknown) => unknown
}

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
    ],
  }
}

describe('포털 엑셀 명부 변환', () => {
  it('헤더 행은 「지원자 번호」가 있는 가장 아래 행이다', () => {
    expect(PortalCore.findHeaderRow(grid().rows)).toBe(3)
  })

  it('과정1/2/3 을 학사/석사/박사로 바꾸고 필드를 채운다', () => {
    const { candidates } = PortalCore.candidatesFromGrid(grid())
    expect(candidates.map(c => c.id)).toEqual(['3226225', '3859176', '1111111'])

    const first = candidates[0]
    expect(first.name).toBe('새한별')
    expect(first.educationLevel).toBe('학사')
    expect(first.school).toBe('사랑대학교')
    expect(first.major).toBe('온누리연산학부')
    expect(first.appliedRole).toBe('직무나')
    expect(first.awards).toEqual(['가상자격004'])
    expect(first.attributes['최종학력_환산학점']).toBe(3.97)
    expect(first.attributes['생년월일']).toBe(36609)

    expect(candidates[1].educationLevel).toBe('석사')
    expect(candidates[1].awards).toEqual(['가상자격009', '가상자격001'])
    /* 과정1/2/3 밖의 코드는 그대로 보인다 — 편성 쪽에서 '학력 구분 불명' 으로 제외된다 */
    expect(candidates[2].educationLevel).toBe('과정9')
    expect(candidates[2].major).toBe('미상')
  })

  it('중복 지원자 번호는 먼저 나온 행이 이기고 경고가 남는다', () => {
    const { candidates, warnings } = PortalCore.candidatesFromGrid(grid())
    expect(candidates.filter(c => c.id === '3226225')).toHaveLength(1)
    expect(warnings.some(w => w.includes('3226225'))).toBe(true)
  })

  it('헤더가 없으면 취합파일 형식이 아니라고 알린다', () => {
    expect(() => PortalCore.candidatesFromGrid({ rows: [['이름', '나이'], ['홍길동', 20]] }))
      .toThrow(/지원자 번호/)
  })

  it('엑셀 날짜 일련값을 YYYY-MM-DD 로 바꾸고, 날짜가 아닌 값은 그대로 둔다', () => {
    expect(PortalCore.excelDate(45292)).toBe('2024-01-01')
    expect(PortalCore.excelDate(25)).toBe(25)          // 나이 같은 작은 수는 날짜가 아니다
    expect(PortalCore.excelDate('학사')).toBe('학사')
  })
})
