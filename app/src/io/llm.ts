/* 질문지 생성 — server/store.py 의 make_questions 를 옮긴 것이다.

   ⚠ 최소 전송(NR-06)
   서버가 없어져 브라우저가 LLM 을 직접 부른다. 서버 시절에는 프런트가 무엇을 보내든
   서버가 요약을 새로 만들어 최소 전송을 보장했다. 이제 그 관문이 사라졌으므로
   **아래 LLM_FIELDS 화이트리스트가 유일한 방어선이다.** 필드를 늘릴 때는 반드시 다시 생각한다. */
import type { Applicant } from '@/core/schedule'
import { config } from './config'
import { getQuestions, saveQuestions, type Questions } from './db'

/* LLM 에 나가는 필드는 여기서만 정한다.
   제외: 이름 · 지원자번호 · 생년월일 · 나이 · 성별 · 국적 · 병역 · 계급 · 학교명 · 학점 · 어학 · 자격증 */
const LLM_FIELDS = ['최종학력_주전공', '최종학력_복수/부전공명', '1지망_직무', 'R&D/N-R&D'] as const

const PROMPT =
  '너는 기술직 신입 채용 면접관을 돕는다. 아래 지원자 요약을 보고 면접 질문지를 만들어라.\n' +
  '- 전공·학력·지망 직무에 근거한 기술 질문 4개\n' +
  '- 지원 동기·직무 적합성을 보는 질문 2개\n' +
  '- 각 질문에 "무엇을 확인하려는 질문인지" 한 줄을 붙인다\n' +
  '- 마크다운 없이 번호 목록으로만 쓴다\n\n'

/** 지원자에서 LLM 에 보낼 최소 요약만 뽑는다 */
export function llmSummary(app: Applicant): Record<string, unknown> {
  const at = app.attrs ?? {}
  const out: Record<string, unknown> = { 학력: app.edu, 참여팀: app.teams }
  for (const k of LLM_FIELDS) if (at[k]) out[k] = at[k]
  return out
}

/**
 * 질문지를 만든다. 이미 저장분이 있으면 그것을 돌려준다 —
 * 드로어가 열릴 때 자동으로 부르므로 같은 지원자에 중복 호출이 들어온다.
 * '다시 생성'만 force 로 새로 만든다.
 */
export async function makeQuestions(app: Applicant, now: string, force = false): Promise<Questions> {
  if (!force) {
    const saved = await getQuestions(app.id)
    if (saved) return saved
  }

  const { LLM_API_URL, LLM_API_KEY, LLM_MODEL } = config()
  if (!LLM_API_KEY.trim())
    throw new Error('질문지 생성 키가 설정되지 않았습니다. 배포 폴더의 config.js 에 LLM_API_KEY 를 넣어주세요.')

  let res: Response
  try {
    res = await fetch(LLM_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + LLM_API_KEY },
      body: JSON.stringify({
        model: LLM_MODEL,
        messages: [{ role: 'user', content: PROMPT + JSON.stringify(llmSummary(app), null, 1) }],
        stream: false,
      }),
    })
  } catch (e) {
    throw new Error(`LLM 서버에 연결할 수 없습니다 — ${e instanceof Error ? e.message : String(e)}`)
  }

  if (!res.ok) throw new Error(`LLM 응답 오류 ${res.status} — ${(await res.text()).slice(0, 300)}`)

  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const body = (data.choices?.[0]?.message?.content ?? '').trim()
  if (!body) throw new Error('LLM 이 빈 응답을 보냈습니다')

  return saveQuestions(app.id, { body, model: LLM_MODEL, created_at: now })
}
