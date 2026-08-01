import type { RouteKey } from '@/lib/route'

/* 역할로 들어가기 — 데모를 "화면 모음"이 아니라 제품처럼 보이게 하는 장치.
   ────────────────────────────────────────────────────────────────────────
   실제 배포에서는 이 자리가 사내 SSO·지원자 본인 인증 뒤에 붙는다.
   여기서는 인증을 흉내 내지 않는다(가짜 로그인 화면을 만들지 않는다) —
   역할을 고르면 상단 이동줄이 그 역할이 보는 단계만 남고, 「전체 보기」로 언제든 푼다.
   심사자는 전체 보기가 기본이라 아무 마찰 없이 모든 화면을 오갈 수 있다. */

export type ViewRole = 'hr' | 'lead' | 'interviewer' | 'applicant'

export const ROLE_LABEL: Record<ViewRole, string> = {
  hr: 'HR 간사',
  lead: '팀 담당자',
  interviewer: '면접위원',
  applicant: '지원자',
}

/** 역할이 보는 단계 — 'portal' 은 ① 면접관 지정(정적 페이지) */
export const ROLE_STEPS: Record<ViewRole, readonly (RouteKey | 'portal')[]> = {
  hr: ['portal', 'admin', 'applicant', 'team', 'interview'],   // 운영자는 전부 본다
  lead: ['portal', 'team'],                                     // 면접관 지정 + 팀 일정
  interviewer: ['team', 'interview'],                           // 팀 일정 + 면접 진행
  applicant: ['applicant'],                                     // 본인 일정만
}

/** 역할을 고르면 처음 여는 화면 */
export const ROLE_HOME: Record<ViewRole, RouteKey | 'portal'> = {
  hr: 'admin',
  lead: 'portal',
  interviewer: 'interview',
  applicant: 'applicant',
}

const KEY = 'view-role'

export function getRole(): ViewRole | null {
  const v = localStorage.getItem(KEY)
  return v === 'hr' || v === 'lead' || v === 'interviewer' || v === 'applicant' ? v : null
}

export function setRole(role: ViewRole | null): void {
  if (role) localStorage.setItem(KEY, role)
  else localStorage.removeItem(KEY)
}
