/* 영상 안내 — 담당자가 직접 촬영한 화면별 사용법 영상.

   글 안내(tour.ts)는 UI 를 하나씩 짚어 주고, 영상은 흐름을 통째로 보여 준다. 둘은 서로를
   대신하지 못해서 상단에 「? 안내」와 「▶ 영상 안내」를 나란히 세운다.

   ⚠️ 여기 적는 것도 tour.ts 와 같은 규칙이다 — **찍어 둔 영상만** 올린다. 없는 화면은
   그냥 빼면 버튼도 안 뜬다. 없는 영상을 가리키는 버튼은 안내가 아니라 고장이다.

   제목은 이동줄의 단계 이름(PortalShell 의 STEPS)과 같게 둔다. 담당자가 「3 지원자 안내」에서
   누른 영상 판이 다른 이름을 달고 있으면 잘못 눌렀나 의심하게 된다. */
import type { RouteKey } from './route'

export interface VideoGuideItem {
  /** YouTube 영상 id — 주소가 아니라 id 만 둔다. 재생·바로가기 두 주소를 여기서 만든다 */
  id: string
  /** 판 제목 */
  title: string
}

/** 영상이 있는 화면만 담는다 — 없는 화면은 버튼이 뜨지 않는다 */
export const VIDEOS: Partial<Record<RouteKey, VideoGuideItem>> = {
  portal: { id: 'hlGh7BzgWGs', title: '희망자 취합 사용법' },
  admin: { id: 'l2sdkbY5sMA', title: '일정 편성 사용법' },
  applicant: { id: 'RTo4wuJTj5k', title: '지원자 안내 사용법' },
  team: { id: 'd3caGGyJnU8', title: '면접팀 안내 사용법' },
  interview: { id: 'qkHHTTT8yU0', title: '면접 진행 사용법' },
}

export const watchUrl = (id: string) => `https://youtu.be/${id}`

/* 쿠키를 덜 심는 nocookie 도메인. rel=0 은 끝난 뒤 남의 영상을 권하지 않게 한다 */
export const embedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?rel=0`
