/* 전체 백업 / 복원.

   왜 필요한가
   ───────────
   서버 시절에는 메모·버전·이동로그가 server/memo.db 파일 하나에 있어서, 그 파일을 복사하면
   백업이었다. 정적 웹앱이 되면서 전부 브라우저 안으로 들어갔다 — **브라우저 데이터를 지우면
   같이 사라진다.** 그 대가를 메우는 것이 이 파일이다.

   엑셀 원본까지 담아 자기완결이 되게 한다 — 백업 하나로 쓰던 상태가 그대로 돌아온다.
   ⚠ 백업 파일에는 지원자 개인정보가 들어 있다. 사내 규정에 맞게 보관한다. */
import { STORES, clear, getAll, put, type StoreName } from './idb'
import { invalidate, nowIso } from './dataset'

const FORMAT = 'interview-scheduler-backup'
const VERSION = 1

interface Backup {
  format: typeof FORMAT
  version: number
  exported_at: string
  stores: Record<string, unknown[]>
}

/* ArrayBuffer 는 JSON 에 담기지 않는다 — base64 로 바꿔 싣고 복원할 때 되돌린다 */
const B64 = '__b64__'

function encode(v: unknown): unknown {
  if (v instanceof ArrayBuffer) {
    const bytes = new Uint8Array(v)
    let s = ''
    // 한 번에 넘기면 인자 수 제한에 걸린다 — 조각내어 붙인다
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return { [B64]: btoa(s) }
  }
  if (Array.isArray(v)) return v.map(encode)
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, encode(x)]))
  return v
}

function decode(v: unknown): unknown {
  if (v && typeof v === 'object' && !Array.isArray(v) && B64 in (v as Record<string, unknown>)) {
    const bin = atob((v as Record<string, string>)[B64])
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return bytes.buffer
  }
  if (Array.isArray(v)) return v.map(decode)
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, decode(x)]))
  return v
}

const names = Object.keys(STORES) as StoreName[]

/** 저장소 전체를 JSON 한 덩어리로 */
export async function exportAll(): Promise<Backup> {
  const stores: Record<string, unknown[]> = {}
  for (const n of names) stores[n] = (await getAll<unknown>(n)).map(encode)
  return { format: FORMAT, version: VERSION, exported_at: nowIso(), stores }
}

/** 내려받기 — 담당자가 누르는 버튼이 부른다 */
export async function downloadBackup(): Promise<void> {
  const blob = new Blob([JSON.stringify(await exportAll())], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `면접일정_백업_${nowIso().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * 복원. **기존 데이터를 지우고 백업 내용으로 덮어쓴다** — 부분 병합이 아니다.
 * 반쯤 섞인 상태가 제일 나쁘기 때문이다.
 */
export async function importAll(json: string): Promise<{ restored: Record<string, number> }> {
  let data: Backup
  try {
    data = JSON.parse(json) as Backup
  } catch {
    throw new Error('백업 파일을 읽을 수 없습니다 (JSON 형식이 아닙니다)')
  }
  if (data.format !== FORMAT) throw new Error('이 앱의 백업 파일이 아닙니다')
  if (data.version > VERSION) throw new Error(`더 새로운 버전의 백업입니다 (v${data.version}). 앱을 최신 버전으로 올려 주세요`)

  const restored: Record<string, number> = {}
  for (const n of names) {
    const rows = data.stores?.[n]
    if (!Array.isArray(rows)) continue
    await clear(n)
    for (const row of rows) await put(n, decode(row))
    restored[n] = rows.length
  }
  invalidate()
  return { restored }
}

/** 전부 비우기 — 다른 사람에게 PC 를 넘기기 전에 쓴다 */
export async function clearAll(): Promise<void> {
  for (const n of names) await clear(n)
  invalidate()
}
