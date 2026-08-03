import { useRef, useState } from 'react'
import { UploadCloud, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import { deleteFile, fetchSampleFiles, saveFile } from '@/io/files'
import { invalidate, nowIso } from '@/io/dataset'
import { importSubmission } from '@/io/submissions'

interface Props {
  files: string[]
  onDone: () => void
}

const MASTER = '취합파일.xlsx'
const TEAM = /^희망지원자_.+\.xlsx$/

/**
 * 지금 올라온 파일로 무엇이 되고 무엇이 안 되는지 한 줄로 알린다.
 *
 * 두 파일이 하는 일이 다르다 — 회신 파일은 **누가 · 어느 팀이 · 누가 면접관인가**(편성의 짝),
 * 취합파일은 **그 사람이 누구인가**(성명·학력). 회신이 없으면 편성 자체가 성립하지 않는데,
 * 예전에는 그 상태가 "엑셀을 끌어다 놓으세요" 라는 빈 화면으로만 보여서 뭘 더 올려야 하는지
 * 알 수 없었다.
 */
function sourceHint(files: string[]): { tone: 'warn' | 'info'; text: string } | null {
  const names = files.map(f => f.normalize('NFC'))
  const teams = names.filter(n => TEAM.test(n)).length
  const master = names.includes(MASTER)

  if (!teams && !master) return null                    // 아직 아무것도 없다 — 위 안내로 충분하다
  if (!teams)
    return {
      tone: 'warn',
      text: '희망지원자 파일이 없습니다. 면접관과 팀 정보는 이 파일에만 있어 편성을 시작할 수 없습니다.',
    }
  if (!master)
    return {
      tone: 'info',
      text: `취합파일 없이 회신 ${teams}개에서 지원자 정보를 읽고 있습니다. 취합파일을 올리면 지원자 상세 정보가 함께 표시됩니다.`,
    }
  return null
}

/* 드래그앤드롭으로 받아 브라우저 저장소에 넣은 뒤 재파싱한다.
   서버 시절에는 data/ 폴더에 떨어졌다 — 저장 위치만 바뀌고 흐름은 같다. */
export function Uploader({ files, onDone }: Props) {
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const hint = sourceHint(files)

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
        bad.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    setBusy(false)
    setMsg([ok.length ? `${ok.length}개를 저장했습니다` : '', ...bad].filter(Boolean).join(' · '))
    if (ok.length) {
      invalidate()
      onDone()
    }
  }

  /* 「샘플 데이터 업로드」 — 엑셀이 없어도 편성을 끝까지 볼 수 있게 한다.
     받아 온 파일을 take() 에 그대로 넘긴다: 담당자가 끌어다 놓았을 때와 **같은 길**이라
     여기서 되는 것은 실제 파일로도 된다. */
  async function takeSample() {
    setBusy(true)
    setMsg(null)
    try {
      const list = await fetchSampleFiles()
      const dt = new DataTransfer()
      list.forEach(f => dt.items.add(f))
      setBusy(false)
      await take(dt.files)
    } catch (e) {
      setBusy(false)
      setMsg(e instanceof Error ? e.message : String(e))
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
      data-tour="upload"
      /* 1단계 카드 **안에서** 열린다 — 카드 위에 또 카드를 얹으면 단계가 둘로 읽혀서
         테두리만 점선으로 남기고 판때기(portal-panel)는 걷어냈다 */
      className={cn(
        'rounded-md border border-dashed p-2.5',
        over ? 'border-crimson bg-crimson-soft' : 'border-line-strong bg-surface',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-crimson-soft text-crimson">
          <UploadCloud aria-hidden="true" size={16} />
        </span>
        <div className="min-w-0 flex-1 text-[11px] font-bold leading-tight">
          엑셀 파일
          <div className="portal-copy mt-0.5 text-[11px] font-normal text-muted">
            취합파일과 희망지원자 파일을 놓으세요.
            {files.length === 0 && ' 지금 엑셀이 없으시면 샘플 데이터로 먼저 확인해 보실 수 있습니다.'}
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-8 min-h-0 shrink-0"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {busy ? <><Spinner className="size-3" />업로드 중…</> : '파일 선택'}
        </Button>
        {/* 엑셀이 없을 때만 권한다 — 이미 올린 담당자에게 샘플을 들이밀면 실제 자료를 덮을까 망설이게 된다 */}
        {files.length === 0 && (
          <Button
            variant="outline"
            size="sm"
            className="h-8 min-h-0 shrink-0"
            data-uploader-sample
            disabled={busy}
            onClick={() => void takeSample()}
          >
            샘플 데이터 업로드
          </Button>
        )}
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
      {msg && <div className="portal-copy mt-2.5 rounded-md bg-white px-3 py-2 text-[11px] text-muted">{msg}</div>}
      {hint && (
        <div
          data-uploader-hint={hint.tone}
          className={cn(
            'portal-copy mt-2.5 rounded-md px-3 py-2 text-[11px] leading-relaxed',
            hint.tone === 'warn' ? 'bg-warning-soft text-warning' : 'bg-white text-muted'
          )}
        >
          {hint.text}
        </div>
      )}
      {files.length > 0 && (
        /* 파일이 많아도 사이드바를 다 먹지 않는다 — 목록만 안에서 스크롤된다 */
        <div className="mt-2 max-h-16 space-y-0.5 overflow-y-auto border-t border-line pt-2">
          {files.map(f => (
            <span key={f} className="group flex min-h-6 items-center gap-2 rounded-sm bg-white px-2 text-[10px]">
              <span className="min-w-0 flex-1 truncate" title={f}>{f}</span>
              <button
                className="flex size-6 shrink-0 items-center justify-center rounded-sm text-muted transition-colors hover:bg-crimson-soft hover:text-crimson"
                aria-label={`${f} 삭제`}
                onClick={() => void remove(f)}
              >
                <X aria-hidden="true" size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
