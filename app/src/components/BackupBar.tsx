import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { clearAll, downloadBackup, importAll } from '@/io/backup'

interface Props {
  onDone: () => void
}

/* 서버 시절에는 server/memo.db 파일을 복사하면 백업이었다.
   정적 웹앱은 전부 브라우저 안에 있어 데이터를 지우면 같이 사라진다 — 그 대비다. */
export function BackupBar({ onDone }: Props) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  async function run(label: string, fn: () => Promise<string>) {
    setBusy(true)
    setMsg(null)
    try {
      setMsg(await fn())
    } catch (e) {
      setMsg(`${label} 실패 — ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setBusy(false)
    }
  }

  /* 자주 안 쓰는 패널이라 접어 둔다 — 요약줄만으로 "브라우저에만 있다" 는 경고가 보인다 */
  return (
    <details data-tour="backup" className="group portal-panel">
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-2 px-3 text-[12px] font-bold [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="text-[9px] text-muted transition-transform group-open:rotate-90">▶</span>
        백업
        <span className="ml-auto min-w-0 truncate text-[10px] font-normal text-muted">이 브라우저에만 저장됩니다</span>
      </summary>
      <div className="border-t border-line px-3 pb-3">
        <p className="portal-copy mt-2 text-[11px] text-muted">
          엑셀·메모·버전이 이 브라우저에만 있습니다. 정기적으로 내려받아 두세요.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => void run('내보내기', async () => {
            await downloadBackup()
            return '백업 파일을 내려받았습니다'
          })}
        >
          <Download aria-hidden="true" size={13} />
          내보내기
        </Button>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
          <Upload aria-hidden="true" size={13} />
          가져오기
        </Button>
        <input
          ref={input}
          type="file"
          accept=".json"
          hidden
          onChange={e => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            if (!confirm('가져오면 지금 브라우저에 있는 엑셀·메모·버전이 모두 백업 내용으로 바뀝니다. 계속할까요?')) return
            void run('가져오기', async () => {
              const { restored } = await importAll(await f.text())
              onDone()
              return '복원했습니다 — ' + Object.entries(restored).map(([k, n]) => `${k} ${n}건`).join(' · ')
            })
          }}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => {
            if (!confirm('이 브라우저에 저장된 엑셀·메모·버전을 모두 지웁니다. 되돌릴 수 없습니다. 계속할까요?')) return
            void run('비우기', async () => {
              await clearAll()
              onDone()
              return '모두 지웠습니다'
            })
          }}
        >
          비우기
        </Button>
        </div>
        {msg && <div className="portal-copy mt-3 rounded-md bg-surface px-3 py-2 text-[11px] text-muted">{msg}</div>}
      </div>
    </details>
  )
}
