/* 개인정보 마스킹 — 화면 공유·인쇄 시 켠다. 편성 결과 자체는 바뀌지 않는다. */
export function maskName(name: string | null | undefined): string {
  if (!name) return '없음'
  const s = String(name)
  if (s.length <= 1) return s
  if (s.length === 2) return s[0] + '*'
  return s[0] + '*'.repeat(s.length - 2) + s[s.length - 1]
}

export function maskId(id: number | string): string {
  const s = String(id)
  return s.length <= 4 ? '****' : s.slice(0, 2) + '*'.repeat(s.length - 4) + s.slice(-2)
}

export function nameOf(name: string | null | undefined, masked: boolean): string {
  return masked ? maskName(name) : (name ?? '없음')
}
