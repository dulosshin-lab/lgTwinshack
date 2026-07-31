import { useRef, useState } from 'react'
import { UploadCloud, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { deleteFile, saveFile } from '@/io/files'
import { invalidate, nowIso } from '@/io/dataset'
import { importSubmission } from '@/io/submissions'

interface Props {
  files: string[]
  onDone: () => void
}

/* 드래그앤드롭으로 받아 브라우저 저장소에 넣은 뒤 재파싱한다.
   서버 시절에는 data/ 폴더에 떨어졌다 — 저장 위치만 바뀌고 흐름은 같다. */
export function Uploader({ files, onDone }: Props) {
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  async function take(list: FileList | null) {
    if (!list?.length) return
    setBusy(true)
    setMsg(null)
    const ok: string[] = []
    const bad: string[] = []
    for (const f of Array.from(list)) {
      try {
        /* 신청 포털이 내보낸 .json 도 여기로 들어온다 —
           팀별 PC 가 다를 때 각 팀의 제출을 끌어다 놓으면 병합된다. */
        if (f.name.toLowerCase().endsWith('.json')) {
          const n = await importSubmission(await f.text(), f.name, nowIso())
          ok.push(`${f.name} (신청 ${n}건)`)
        } else {
          ok.push(await saveFile(f, nowIso()))
        }
      } catch (e) {
        bad.push(`${f.name} — ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    setBusy(false)
    setMsg([ok.length ? `${ok.length}개 저장` : '', ...bad].filter(Boolean).join(' · '))
    if (ok.length) {
      invalidate()
      onDone()
    }
  }

  async function remove(name: string) {
    await deleteFile(name)
    invalidate()
    onDone()
  }

  return (
    <div
      onDragOver={e => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={e => {
        e.preventDefault()
        setOver(false)
        void take(e.dataTransfer.files)
      }}
      className={cn('portal-panel border-dashed p-4', over ? 'border-crimson bg-crimson-soft' : 'border-line')}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-crimson-soft text-crimson">
          <UploadCloud aria-hidden="true" size={19} />
        </span>
        <div className="min-w-0 flex-1 text-[13px] font-semibold leading-tight">
          엑셀 파일
          <div className="portal-copy mt-1 text-[11px] font-normal text-muted">취합파일과 희망지원자 파일을 놓으세요.</div>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {busy ? '업로드 중…' : '파일 선택'}
        </Button>
        <input
          ref={input}
          type="file"
          accept=".xlsx,.json"
          multiple
          hidden
          onChange={e => {
            void take(e.target.files)
            e.target.value = ''
          }}
        />
      </div>
      {msg && <div className="portal-copy mt-3 rounded-md bg-surface px-3 py-2 text-[11px] text-muted">{msg}</div>}
      {files.length > 0 && (
        <div className="mt-3 max-h-48 space-y-1 overflow-y-auto border-t border-line pt-3">
          {files.map(f => (
            <span key={f} className="group flex min-h-8 items-center gap-2 rounded-sm bg-surface px-2 text-[10px]">
              <span className="min-w-0 flex-1 truncate" title={f}>{f}</span>
              <button
                className="flex size-7 shrink-0 items-center justify-center rounded-sm text-muted transition-colors hover:bg-white hover:text-crimson"
                aria-label={`${f} 삭제`}
                onClick={() => void remove(f)}
              >
                <X aria-hidden="true" size={13} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
