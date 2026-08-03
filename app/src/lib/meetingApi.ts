/* 면접 진행 화면의 데이터 접근. 서버 시절에는 /api/meeting · /api/memo · /api/questions 였다.
   정적 웹앱이 되면서 로컬 구현으로 바뀌었지만 **내보내는 함수와 타입은 그대로다** —
   MeetingDrawer · MeetingWorkspace 는 한 줄도 고치지 않았다. */
import { findApp, nowIso } from '@/io/dataset'
import { getMemos, getQuestions, putMemo } from '@/io/db'
import { makeQuestions } from '@/io/llm'

export interface Memo {
  readonly interviewer: string
  readonly body: string
  readonly updated_at: string
}

export interface Questions {
  readonly body: string
  readonly model: string
  readonly created_at: string
}

export interface MeetingData {
  readonly memos: readonly Memo[]
  readonly questions: Questions | null
}

export interface MemoDraft {
  readonly id: number
  readonly interviewer: string
  readonly body: string
}

export async function loadMeeting(applicantId: number): Promise<MeetingData> {
  const [memos, questions] = await Promise.all([getMemos(applicantId), getQuestions(applicantId)])
  return { memos, questions }
}

export async function saveMeetingMemo(draft: MemoDraft): Promise<readonly Memo[]> {
  const interviewer = draft.interviewer.trim()
  if (!interviewer) throw new Error('심사위원 이름이 필요합니다')

  /* 서버가 하던 검증을 그대로 남긴다 — 그 지원자의 면접관이 아닌 사람의 메모는 받지 않는다.
     로컬이라 우회할 수는 있지만, 오타로 엉뚱한 이름이 저장되는 것을 막아준다. */
  const app = await findApp(draft.id)
  if (app === null) throw new Error(`없는 지원자입니다: ${draft.id}`)
  if (!app.interviewers.includes(interviewer)) throw new Error(`${app.name} 의 면접관이 아닙니다: ${interviewer}`)

  return putMemo(draft.id, interviewer, draft.body.slice(0, 4000), nowIso())
}

export async function generateMeetingQuestions(applicantId: number, force: boolean): Promise<Questions> {
  const app = await findApp(applicantId)
  if (app === null) throw new Error(`없는 지원자입니다: ${applicantId}`)
  return makeQuestions(app, nowIso(), force)
}
