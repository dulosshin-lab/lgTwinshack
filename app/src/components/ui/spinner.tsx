import { cn } from '@/lib/utils'

/* 작은 원형 로딩 표시 — 기다리게 되는 자리(파일 읽기·LLM 응답·백업 복원)에 글자 옆으로 끼운다.
   색은 글자색(currentColor)을 따라가므로 어두운 버튼 위에서도 따로 색을 줄 필요가 없다.
   곁에 항상 "…하는 중" 문구가 있으므로 스스로는 장식으로 취급한다(aria-hidden). */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent align-[-2px]',
        className
      )}
    />
  )
}
