import { useEffect, useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { clearAll, downloadBackup, importAll } from '@/io/backup'

interface Props {
  onClose: () => void
  onDone: () => void
}

/* 서버 시절에는 server/memo.db 파일을 복사하면 백업이었다.
   정적 웹앱은 전부 브라우저 안에 있어 데이터를 지우면 같이 사라진다 — 그 대비다.

   왼쪽 레일에서 헤더 「백업」 버튼의 대화상자로 옮겼다. 레일은 이제 편성으로 가는
   1~4단계와 편성 뒤의 변경 대응이 쓰는 자리라, 한 달에 한 번 누르는 것이 그 순서에 섞이면
   단계가 다섯 개로 읽힌다. 내용과 동작은 그대로다. */
export function BackupDialog({ onClose, onDone }: Props) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => box.current?.focus(), [])

  async function run(label: string, fn: () => Promise<string>) {
    setBusy(true)
    setMsg(null)
    try {
      setMsg(await fn())
    } catch (e) {
      setMsg(`${label} 실패: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-4" data-backup-dialog>
      <div className="absolute inset-0 bg-ink/45" onClick={onClose} aria-hidden="true" />
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-dialog-title"
        onKeyDown={e => { if (e.key === 'Escape') onClose() }}
        className="portal-panel relative w-full max-w-[520px] overflow-hidden bg-white shadow-xl outline-none"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h2 id="backup-dialog-title" className="text-[13px] font-bold">백업</h2>
          <span className="text-[11px] text-muted">이 브라우저에만 저장됩니다</span>
        </div>

        <div className="px-5 py-4">
          <p className="portal-copy text-[11px] leading-relaxed text-muted">
            엑셀·메모·버전은 이 브라우저에만 저장됩니다. 브라우저 데이터를 지우면 함께 사라지므로
            정기적으로 내려받아 보관합니다.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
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
                  return '복원했습니다: ' + Object.entries(restored).map(([k, n]) => `${k} ${n}건`).join(' · ')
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
          {busy && (
            <div className="mt-3 flex items-center gap-2 rounded-md bg-surface px-3 py-2 text-[11px] text-muted" role="status">
              <Spinner className="size-3" />
              처리하는 중…
            </div>
          )}
          {msg && <div className="portal-copy mt-3 rounded-md bg-surface px-3 py-2 text-[11px] text-muted">{msg}</div>}
        </div>

        <div className="flex justify-end border-t border-line bg-surface px-5 py-3">
          <Button variant="outline" size="sm" data-backup-close onClick={onClose}>
            닫기
          </Button>
        </div>
      </div>
    </div>
  )
}
