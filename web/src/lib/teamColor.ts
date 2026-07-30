/* 팀 색은 전부 채도를 낮춘 무채색 계열로 눌러둔다.
   LG 크림슨(#A50034)은 "합동" 표시와 선택 상태에만 쓴다 — 강조색이 여러 의미로 흩어지면 신호가 죽는다. */
const TONES = [
  { bg: 'var(--color-team-1-bg)', bar: 'var(--color-team-1-ink)' },
  { bg: 'var(--color-team-2-bg)', bar: 'var(--color-team-2-ink)' },
  { bg: 'var(--color-team-3-bg)', bar: 'var(--color-team-3-ink)' },
  { bg: 'var(--color-team-4-bg)', bar: 'var(--color-team-4-ink)' },
  { bg: 'var(--color-team-5-bg)', bar: 'var(--color-team-5-ink)' },
  { bg: 'var(--color-team-6-bg)', bar: 'var(--color-team-6-ink)' },
  { bg: 'var(--color-team-7-bg)', bar: 'var(--color-team-7-ink)' },
  { bg: 'var(--color-team-8-bg)', bar: 'var(--color-team-8-ink)' },
]

/* 슬롯 칩에 들어갈 소속 축약 — 칩이 이름보다 길어지면 위계가 뒤집힌다.
   전체 이름은 title 속성으로 살려둔다. */
export function teamAbbr(team: string) {
  return team.replace(/팀$/, '').replace(/(응용)?기술$/, '').replace(/개선$/, '')
}

export function teamTone(teams: string[]) {
  const order = [...new Set(teams)].sort()
  const map = new Map<string, (typeof TONES)[number]>()
  order.forEach((t, i) => map.set(t, TONES[i % TONES.length]))
  return (team: string) => map.get(team) ?? TONES[0]
}
