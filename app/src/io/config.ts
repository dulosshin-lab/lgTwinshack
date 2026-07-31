/* 런타임 설정 — public/config.js 가 window.APP_CONFIG 에 넣어 둔 값을 읽는다.

   왜 번들 밖에 두나
   ─────────────────
   정적 웹앱에는 서버가 없어 API 키를 숨길 방법이 없다. 브라우저 개발자 도구로 누구나 꺼낸다.
   그래서 숨기는 대신 **갈아끼우기 쉽게** 만든다 — 키가 새면 config.js 한 줄만 바꿔 다시 올리면
   된다(재빌드 불필요). 나중에 사내 LLM 게이트웨이가 생기면 URL 만 바꾸면 된다.

   ⚠ 전용 테스트 키를 소액만 충전해 쓰고, 실서비스·회사 공용 키는 절대 넣지 않는다. */

export interface AppConfig {
  LLM_API_URL: string
  LLM_API_KEY: string
  LLM_MODEL: string
}

const DEFAULTS: AppConfig = {
  LLM_API_URL: 'https://api.deepseek.com/chat/completions',
  LLM_API_KEY: '',
  LLM_MODEL: 'deepseek-v4-flash',
}

declare global {
  interface Window {
    APP_CONFIG?: Partial<AppConfig>
  }
}

export function config(): AppConfig {
  return { ...DEFAULTS, ...(typeof window === 'undefined' ? {} : window.APP_CONFIG ?? {}) }
}

/** 키가 없으면 질문지 생성 버튼만 사유를 띄우고, 나머지 화면은 그대로 동작한다 */
export const hasLlmKey = () => config().LLM_API_KEY.trim() !== ''
