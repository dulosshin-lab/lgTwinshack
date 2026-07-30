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

class MeetingApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'MeetingApiError'
    this.status = status
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function parseMemo(value: unknown): Memo | null {
  if (
    !isRecord(value) ||
    typeof value.interviewer !== 'string' ||
    typeof value.body !== 'string' ||
    typeof value.updated_at !== 'string'
  ) {
    return null
  }
  return { interviewer: value.interviewer, body: value.body, updated_at: value.updated_at }
}

function parseQuestions(value: unknown): Questions | null {
  if (
    !isRecord(value) ||
    typeof value.body !== 'string' ||
    typeof value.model !== 'string' ||
    typeof value.created_at !== 'string'
  ) {
    return null
  }
  return { body: value.body, model: value.model, created_at: value.created_at }
}

async function requestJson(url: string, body?: object): Promise<unknown> {
  const response = await fetch(
    url,
    body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
  )
  const data: unknown = await response.json()
  const apiMessage = isRecord(data) && typeof data.error === 'string' ? data.error : null
  if (!response.ok || apiMessage) throw new MeetingApiError(apiMessage ?? `요청 실패 (${response.status})`, response.status)
  return data
}

function parseMemos(value: unknown): readonly Memo[] | null {
  if (!Array.isArray(value)) return null
  const memos = value.map(parseMemo)
  return memos.every((memo): memo is Memo => memo !== null) ? memos : null
}

export async function loadMeeting(applicantId: number): Promise<MeetingData> {
  const data = await requestJson(`/api/meeting?id=${applicantId}`)
  if (!isRecord(data)) throw new MeetingApiError('면접 데이터 형식이 올바르지 않습니다', 500)
  const memos = parseMemos(data.memos)
  const questions = data.questions === null ? null : parseQuestions(data.questions)
  if (memos === null || (data.questions !== null && questions === null)) {
    throw new MeetingApiError('면접 데이터 형식이 올바르지 않습니다', 500)
  }
  return { memos, questions }
}

export async function saveMeetingMemo(draft: MemoDraft): Promise<readonly Memo[]> {
  const data = await requestJson('/api/memo', draft)
  const memos = isRecord(data) ? parseMemos(data.memos) : null
  if (memos === null) throw new MeetingApiError('메모 데이터 형식이 올바르지 않습니다', 500)
  return memos
}

export async function generateMeetingQuestions(applicantId: number, force: boolean): Promise<Questions> {
  const data = await requestJson('/api/questions', { id: applicantId, force })
  const questions = parseQuestions(data)
  if (questions === null) throw new MeetingApiError('질문 데이터 형식이 올바르지 않습니다', 500)
  return questions
}
