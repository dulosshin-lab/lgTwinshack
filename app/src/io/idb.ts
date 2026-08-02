/* IndexedDB 얇은 감싸개. 다른 io 모듈이 공유한다.
   외부 라이브러리를 쓰지 않는다 — 이 프로젝트는 의존성을 늘리지 않는 쪽을 택해 왔다. */

const DB_NAME = 'interview-scheduler'
/* 3 — 포털이 엑셀로 올린 지원자 명부(candidates) 저장소를 더했다.
   기존 저장소는 그대로 두고 없는 것만 만든다.
   포털이 별도 정적 페이지였던 시절의 v3 데이터가 담당자 브라우저에 남아 있다 —
   숫자를 올리면 그 브라우저에서 업그레이드가 다시 돌므로 그대로 둔다. */
const DB_VERSION = 3

/** 저장소 정의 — 서버 시절 sqlite 테이블과 1:1 로 대응한다 */
export const STORES = {
  /** data/ 폴더를 대신한다. 엑셀 원본 바이트를 들고 있어 새로고침해도 남는다 */
  files: { keyPath: 'name' },
  /** store.py 의 memo 테이블 — 키는 (지원자, 심사위원) */
  memo: { keyPath: 'key' },
  /** store.py 의 questions 테이블 */
  questions: { keyPath: 'applicant_id' },
  /** store.py 의 move_log 테이블 */
  move_log: { keyPath: 'id', autoIncrement: true },
  /** store.py 의 version 테이블 */
  version: { keyPath: 'id', autoIncrement: true },
  /** ① 신청 포털(#/portal)의 면접 신청 — key 는 `${candidateId}::${teamId}` */
  requests: { keyPath: 'key' },
  /** 팀이 보내온 제출 파일(.json) 원본 — PC 가 다를 때의 취합 경로 */
  submissions: { keyPath: 'name' },
  /** 변경 대응(A절) — 확정 통보 이력·취소·추가·면접관 불가. 행 하나에 상태 전체를 담는다 */
  change: { keyPath: 'key' },
  /** ① 포털이 엑셀로 올린 지원자 명부 — 비어 있으면 data/candidates.json(샘플)을 쓴다 */
  candidates: { keyPath: 'id' },
} as const

export type StoreName = keyof typeof STORES

let cached: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  if (cached) return cached
  cached = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB 를 열지 못했습니다'))
    req.onupgradeneeded = () => {
      const db = req.result
      for (const [name, opts] of Object.entries(STORES))
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, opts)
    }
    req.onsuccess = () => {
      /* 다른 탭(포털)이 더 높은 버전으로 열려고 하면 이 연결이 업그레이드를 막는다 —
         비켜 주고, 다음 호출이 새 버전으로 다시 연다. */
      req.result.onversionchange = () => {
        req.result.close()
        cached = null
      }
      resolve(req.result)
    }
  })
  /* 실패한 약속을 캐시에 남기면 이후 호출이 전부 같은 오류를 돌려준다 —
     브라우저가 사생활 보호 모드에서 일시적으로 막는 경우가 있어 다시 시도할 수 있게 비운다. */
  cached.catch(() => { cached = null })
  return cached
}

function run<T>(store: StoreName, mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(db => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode)
    const req = op(tx.objectStore(store))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new Error('저장이 중단되었습니다'))
  }))
}

export const getAll = <T>(store: StoreName) => run<T[]>(store, 'readonly', s => s.getAll() as IDBRequest<T[]>)
export const get = <T>(store: StoreName, key: IDBValidKey) =>
  run<T | undefined>(store, 'readonly', s => s.get(key) as IDBRequest<T | undefined>)
export const put = <T>(store: StoreName, value: T) =>
  run<IDBValidKey>(store, 'readwrite', s => s.put(value as unknown as Record<string, unknown>))
export const del = (store: StoreName, key: IDBValidKey) =>
  run<undefined>(store, 'readwrite', s => s.delete(key) as IDBRequest<undefined>)
export const clear = (store: StoreName) =>
  run<undefined>(store, 'readwrite', s => s.clear() as IDBRequest<undefined>)

/** 저장소를 통째로 바꾼다 — 비우기와 채우기를 **한 트랜잭션**으로 묶어 중간에 끊겨도
 *  "반쯤 지워진 명부" 가 남지 않는다 (포털의 엑셀 명부 교체가 쓴다) */
export const replaceAll = <T>(store: StoreName, values: T[]): Promise<number> =>
  open().then(db => new Promise<number>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite')
    const s = tx.objectStore(store)
    s.clear()
    for (const v of values) s.put(v as unknown as Record<string, unknown>)
    tx.oncomplete = () => resolve(values.length)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new Error('저장이 중단되었습니다'))
  }))

/** 브라우저가 IndexedDB 를 쓸 수 있는가 — file:// 로 열면 막히는 브라우저가 있다 */
export async function available(): Promise<boolean> {
  try {
    await open()
    return true
  } catch {
    return false
  }
}
