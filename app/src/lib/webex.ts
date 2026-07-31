/* 조별 상설 Webex 링크 — HR 이 미리 만들어 붙여넣는다 (D-4, API 연동 없음).
   링크는 슬롯이 아니라 연속 블록 단위로 쓴다. ③ 제약의 존재 이유가
   "Webex 입·퇴장 반복 최소화"이므로 블록 하나에 방 하나가 맞다. */
const KEY = 'iv-webex-links'

export type WebexLinks = Record<number, string>

/* 데모용 링크 — HR 이 조별 링크를 붙이기 전에도 화면·CSV·통보문이 완성된 모습으로 돌아간다.
   데모에서는 개인 회의실(PMR) 하나를 모든 조가 공유한다. 실제 운영에서는 조마다
   따로 만들어 왼쪽 패널에 붙여넣으면 조별로 갈린다. isPlaceholder 로 구분해 (샘플) 을 붙인다. */
const DEMO_LINK = 'https://meet1754330889177-4096.webex.com/meet/pr26438386136'

/* 입장번호·비밀번호는 화면 느낌용 임의값이다. 실제 회의 자격증명이 아니다.
   PMR 은 방이 하나라 조별로 다른 번호를 만들면 앞뒤가 안 맞는다 — 하나로 둔다. */
export const DEMO_ACCESS = { code: '2643 838 6136', pw: 'LGitv2026' }

export function placeholderLink(_room: number) {
  return DEMO_LINK
}

/** 저장된 링크가 없으면 자리표시를 준다 — 호출부마다 분기하지 않게 */
export function linkOf(links: WebexLinks, room: number) {
  return links[room] || placeholderLink(room)
}

export function isPlaceholder(links: WebexLinks, room: number) {
  return !links[room]
}

export function getLinks(): WebexLinks {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as WebexLinks) : {}
  } catch {
    return {}
  }
}

export function setLink(room: number, url: string): WebexLinks {
  const links = getLinks()
  const v = url.trim()
  if (v) links[room] = v
  else delete links[room]
  localStorage.setItem(KEY, JSON.stringify(links))
  return links
}
