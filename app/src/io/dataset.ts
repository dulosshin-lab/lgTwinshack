/* 파이프라인 구동 — 저장된 엑셀 → ingest → resolve → Payload.
   서버 시절 GET /api/applicants 가 하던 일이다.

   서버는 요청마다 build(DATA) 를 다시 돌려 메모 하나 저장할 때마다 엑셀 9개를 재파싱했다.
   여기서는 한 번 만든 Payload 를 들고 있다가 파일이 바뀔 때만 다시 만든다. */
import { MASTER_FILE, resolve, type FailedFile, type TeamInput } from '@/core/resolve'
import { mergeAsMaster, parseMaster, parseTeam, type Sheet } from '@/core/ingest'
import type { Payload } from '@/core/schedule'
import { readFiles, type StoredFile } from './files'
import { readSheet } from './xlsx'
import { buildFromRequests, hasRequests } from './submissions'

const TEAM_FILE = /^희망지원자_.+\.xlsx$/

/** 엑셀 잠금 파일(~$…)과 비엑셀은 버린다 — 서버의 목록 필터와 같다 */
const usable = (f: StoredFile) => f.name.toLowerCase().endsWith('.xlsx') && !f.name.startsWith('~$')

/** ② 편성 1단계 「자료」에서 고르는 두 경로 */
export type Source = 'portal' | 'excel'

/* 예전에는 "엑셀이 하나라도 있으면 무조건 엑셀" 이었다. 그 규칙에는 담당자가 포털 신청으로
   되돌아갈 길이 없었고, 화면이 고른 것과 표가 실제로 읽은 것이 어긋나도 알 방법이 없었다.
   이제 고른 쪽을 그대로 따른다 — 고르는 곳은 ② 편성 화면의 1단계 카드 한 곳뿐이다. */
let source: Source = 'portal'

export function nowIso(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/**
 * 1단계에서 고른 자료로 Payload 를 만든다.
 *
 *   신청 경로 (portal) → ④ collect            — ① 희망자 취합에서 받은 신청
 *   엑셀 경로 (excel)  → ① ingest → ②③ resolve — 현행 업무 방식
 *
 * **취합파일은 없어도 된다.** 회신 파일이 취합파일에서 뽑아 만든 것이라 지원자 컬럼을 그대로
 * 이고 있기 때문이다(mergeAsMaster). 팀 회신이 먼저 오고 취합파일이 늦게 오는 것이 실무 순서다.
 *
 * 거꾸로 **회신 파일이 하나도 없으면 편성할 짝이 없다** — 면접관·팀 정보는 오직 회신 파일에만
 * 있고, 취합파일 52개 컬럼에는 면접관이라는 개념 자체가 없다.
 *
 * 고른 자료가 비어 있으면 던진다. 화면은 그것을 "아직 자료가 없다" 로 읽어 빈 상태를 그린다.
 */
export async function buildPayload(): Promise<Payload> {
  if (source === 'portal') {
    if (await hasRequests()) return buildFromRequests(nowIso())
    throw new Error('① 희망자 취합에서 받은 신청이 없습니다. 1단계에서 「희망지원자 엑셀 업로드」를 고르세요.')
  }

  const files = (await readFiles()).filter(usable)
  const masterFile = files.find(f => f.name.normalize('NFC') === MASTER_FILE)
  const teamFiles = files.filter(f => TEAM_FILE.test(f.name.normalize('NFC')))

  if (!masterFile && !teamFiles.length)
    throw new Error('엑셀이 없습니다. 취합파일이나 희망지원자 파일을 올리세요.')

  return buildFromExcel(masterFile, teamFiles)
}

/** ① ingest → ②③ resolve. 파일 한 장이 깨져도 나머지는 계속 간다 */
async function buildFromExcel(masterFile: StoredFile | undefined, teamFiles: StoredFile[]): Promise<Payload> {
  const failed: FailedFile[] = []

  /* 회신 시트는 한 번만 읽는다 — 취합파일이 없으면 같은 시트를 마스터로도 쓰기 때문이다 */
  const sheets: { file: string; sheet: Sheet }[] = []
  for (const f of teamFiles) {
    const name = f.name.normalize('NFC')
    try {
      sheets.push({ file: name, sheet: await readSheet(f.bytes, name) })
    } catch (e) {
      failed.push({ file: name, error: e instanceof Error ? `${e.name}: ${e.message}` : String(e) })
    }
  }

  const master = masterFile
    ? parseMaster(await readSheet(masterFile.bytes, masterFile.name))
    : mergeAsMaster(sheets.map(s => s.sheet))

  const teams: TeamInput[] = []
  for (const { file, sheet } of sheets) {
    try {
      const { parsed, warnings } = parseTeam(sheet, master.columns)
      if (parsed) teams.push({ file, parsed, warnings })
      else failed.push({ file, error: warnings.join('; ') })
    } catch (e) {
      // 한 파일이 깨져도 나머지는 계속 간다
      failed.push({ file, error: e instanceof Error ? `${e.name}: ${e.message}` : String(e) })
    }
  }

  const payload = resolve({ master, teams, failed })
  payload.meta.parsed_at = nowIso()
  return payload
}

// ---------- 캐시 ----------

let cache: Payload | null = null

/* 자료가 바뀐 횟수. 짓는 **도중에** 또 바뀌면 그 결과는 캐시에 넣지 않는다.
   업로더가 파일 9개를 순서대로 저장하는 사이에 다른 곳에서 파싱이 시작되면,
   그 파싱은 "취합파일 하나만 있는 순간" 을 읽고 끝나 0명짜리 payload 를 캐시에 박아 넣었다. */
let gen = 0

/** 1단계에서 고른 자료를 알린다 — 바뀌면 캐시를 버려 다음 loadPayload 가 그 경로로 다시 만든다 */
export function setSource(next: Source): void {
  if (next === source) return
  source = next
  cache = null
  gen++
}

/** 화면이 부르는 입구. 파일이 바뀌었으면 invalidate() 를 먼저 부른다. */
export async function loadPayload(): Promise<Payload> {
  if (cache) return cache
  const mine = gen
  const built = await buildPayload()
  if (mine === gen) cache = built
  return built
}

/** 업로드·삭제 뒤에 부른다 — 다음 loadPayload 가 다시 파싱한다 */
export function invalidate(): void {
  cache = null
  gen++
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
