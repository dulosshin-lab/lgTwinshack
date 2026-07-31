/* 파이프라인 구동 — 저장된 엑셀 → ingest → resolve → Payload.
   서버 시절 GET /api/applicants 가 하던 일이다.

   서버는 요청마다 build(DATA) 를 다시 돌려 메모 하나 저장할 때마다 엑셀 9개를 재파싱했다.
   여기서는 한 번 만든 Payload 를 들고 있다가 파일이 바뀔 때만 다시 만든다. */
import { MASTER_FILE, resolve, type FailedFile, type TeamInput } from '@/core/resolve'
import { parseMaster, parseTeam } from '@/core/ingest'
import type { Payload } from '@/core/schedule'
import { readFiles, type StoredFile } from './files'
import { readSheet } from './xlsx'
import { buildFromRequests, hasRequests } from './submissions'

const TEAM_FILE = /^희망지원자_.+\.xlsx$/

/** 엑셀 잠금 파일(~$…)과 비엑셀은 버린다 — 서버의 목록 필터와 같다 */
const usable = (f: StoredFile) => f.name.toLowerCase().endsWith('.xlsx') && !f.name.startsWith('~$')

export function nowIso(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/**
 * 데이터 소스를 고른다.
 *
 *   취합파일.xlsx 가 있으면        → 엑셀 경로 (① ingest → ②③ resolve)   — 현행 업무 방식
 *   없고 신청 데이터가 있으면      → 신청 경로 (④ collect)                — 신청 포털에서 온 것
 *
 * 규칙을 단순하게 둔 것은 담당자가 "왜 이 데이터가 보이나" 를 바로 알 수 있게 하려는 것이다.
 */
export async function buildPayload(): Promise<Payload> {
  const files = (await readFiles()).filter(usable)
  const masterFile = files.find(f => f.name.normalize('NFC') === MASTER_FILE)

  if (!masterFile) {
    if (await hasRequests()) return buildFromRequests(nowIso())
    throw new Error(`${MASTER_FILE} 이 없습니다. 취합파일을 올리거나 신청 포털에서 신청을 받으세요.`)
  }
  return buildFromExcel(files, masterFile)
}

/** ① ingest → ②③ resolve. 파일 한 장이 깨져도 나머지는 계속 간다 */
async function buildFromExcel(files: StoredFile[], masterFile: StoredFile): Promise<Payload> {

  const master = parseMaster(await readSheet(masterFile.bytes, masterFile.name))

  const teams: TeamInput[] = []
  const failed: FailedFile[] = []
  for (const f of files) {
    const name = f.name.normalize('NFC')
    if (!TEAM_FILE.test(name)) continue
    try {
      const { parsed, warnings } = parseTeam(await readSheet(f.bytes, name), master.columns)
      if (parsed) teams.push({ file: name, parsed, warnings })
      else failed.push({ file: name, error: warnings.join('; ') })
    } catch (e) {
      // 한 파일이 깨져도 나머지는 계속 간다
      failed.push({ file: name, error: e instanceof Error ? `${e.name}: ${e.message}` : String(e) })
    }
  }

  const payload = resolve({ master, teams, failed })
  payload.meta.parsed_at = nowIso()
  return payload
}

// ---------- 캐시 ----------

let cache: Payload | null = null

/** 화면이 부르는 입구. 파일이 바뀌었으면 invalidate() 를 먼저 부른다. */
export async function loadPayload(): Promise<Payload> {
  if (!cache) cache = await buildPayload()
  return cache
}

/** 업로드·삭제 뒤에 부른다 — 다음 loadPayload 가 다시 파싱한다 */
export function invalidate(): void {
  cache = null
}

/** 지원자 한 명 — 서버의 find_app. 캐시를 쓰므로 재파싱하지 않는다 */
export async function findApp(id: number) {
  return (await loadPayload()).apps.find(a => a.id === id) ?? null
}

/** 지원자번호 → 이름. 로그·CSV 가 이름을 붙일 때 쓴다 */
export async function nameMap(): Promise<Map<number, string>> {
  const { apps } = await loadPayload()
  return new Map(apps.map(a => [a.id, a.name]))
}
