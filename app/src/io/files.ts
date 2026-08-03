/* data/ 폴더를 대신하는 계층 — 엑셀 원본 바이트를 IndexedDB 에 둔다.
   서버 시절 /api/upload · /api/files · DELETE /api/files 가 하던 일과 같다.
   원본을 들고 있어야 새로고침해도 파일 목록이 남고 재파싱을 다시 할 수 있다. */
import { del, getAll, put } from './idb'

/** 엑셀은 zip 컨테이너다 — 확장자만 믿지 않는다 (서버의 XLSX_MAGIC 과 같은 검사) */
const XLSX_MAGIC = [0x50, 0x4b, 0x03, 0x04]
const MAX_SIZE = 20 * 1024 * 1024        // 회신 파일은 20KB 남짓 — 20MB면 충분히 넉넉하다

export interface StoredFile {
  name: string
  bytes: ArrayBuffer
  size: number
  saved_at: string
}

/** 파일명 정리 — 경로 요소를 버리고 한글은 NFC 로 맞춘다 (서버의 safe_name 과 같다) */
export function safeName(raw: string): string {
  const base = raw.normalize('NFC').replace(/\\/g, '/').split('/').pop() ?? ''
  // eslint-disable-next-line no-control-regex
  return base.trim().replace(/[\x00-\x1f\x7f-\x9f]/g, '')
}

/** 파일 목록 (이름만, 정렬됨) — 서버의 GET /api/files */
export async function listFiles(): Promise<string[]> {
  const rows = await getAll<StoredFile>('files')
  return rows.map(r => r.name).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

/** 원본 바이트까지 — 파이프라인이 쓴다 */
export async function readFiles(): Promise<StoredFile[]> {
  const rows = await getAll<StoredFile>('files')
  return rows.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/** 파일 저장 — 서버의 POST /api/upload. 같은 이름이면 덮어쓴다 */
export async function saveFile(file: File, now: string): Promise<string> {
  const name = safeName(file.name)
  if (!name.toLowerCase().endsWith('.xlsx'))
    throw new Error(`엑셀(.xlsx) 파일이 아닙니다: ${name || '(이름 없음)'}`)
  if (file.size <= 0 || file.size > MAX_SIZE)
    throw new Error(`파일 크기가 잘못되었습니다 (${file.size} bytes)`)

  const bytes = await file.arrayBuffer()
  const head = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength))
  if (!XLSX_MAGIC.every((b, i) => head[i] === b))
    throw new Error(`엑셀 파일 형식이 아닙니다: ${name}`)

  await put<StoredFile>('files', { name, bytes, size: bytes.byteLength, saved_at: now })
  return name
}

/** 서버의 DELETE /api/files */
export const deleteFile = (name: string) => del('files', safeName(name))

// ---------- 샘플 회신 파일 ----------

/* 엑셀을 손에 들고 있지 않은 담당자도 편성을 끝까지 볼 수 있게, 팀 회신 8개를
   public/sample/ 에 함께 배포한다.

   ⚠ 디스크 이름은 ASCII 인데 올릴 때는 한글 이름을 붙인다. 두 가지 이유다.
     · 팀 이름을 **파일명에서** 뽑는다 (core/resolve 의 teamNameOf). 한글 이름을 잃으면 팀이 사라진다
     · 사내 파일서버·SharePoint 는 한글 파일명의 URL 인코딩(NFC/NFD)이 서로 다르다.
       받는 경로만 ASCII 로 두면 어디에 올려도 같은 주소로 받는다 */
const SAMPLE_FILES: readonly (readonly [path: string, name: string])[] = [
  ['team-robot.xlsx', '희망지원자_로봇응용기술팀_re.xlsx'],
  ['team-future.xlsx', '희망지원자_미래혁신팀_re.xlsx'],
  ['team-design.xlsx', '희망지원자_미술팀_rev.xlsx'],
  ['team-battery.xlsx', '희망지원자_배터리기술팀_re.xlsx'],
  ['team-production.xlsx', '희망지원자_생산기술팀_rev.xlsx'],
  ['team-electrode.xlsx', '희망지원자_전극기술팀_re.xlsx'],
  ['team-process.xlsx', '희망지원자_프로세스개선팀_rev.xlsx'],
  ['team-ai.xlsx', '희망지원자_AI솔루션팀_re.xlsx'],
]

/** 샘플 회신 파일을 받아 온다. 담당자가 끌어다 놓은 것과 **같은 File 로** 만들어 넘긴다 */
export async function fetchSampleFiles(): Promise<File[]> {
  return Promise.all(
    SAMPLE_FILES.map(async ([path, name]) => {
      const res = await fetch(`sample/${path}`)
      if (!res.ok) throw new Error(`샘플 파일을 받지 못했습니다: ${name}`)
      return new File([await res.blob()], name, {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
    }),
  )
}
