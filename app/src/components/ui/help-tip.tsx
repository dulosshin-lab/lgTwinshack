import { CircleHelp } from 'lucide-react'

interface HelpTipProps {
  readonly id: string
  readonly label: string
  readonly children: string
}

export function HelpTip({ id, label, children }: HelpTipProps) {
  return (
    <span className="group/help relative inline-flex shrink-0">
      <button
        type="button"
        aria-label={`${label} 도움말`}
        aria-describedby={id}
        className="-my-2 flex size-10 items-center justify-center rounded-md text-faint transition-colors hover:bg-surface hover:text-crimson focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus"
      >
        <CircleHelp aria-hidden="true" size={14} />
      </button>
      <span
        id={id}
        role="tooltip"
        className="pointer-events-none absolute top-full left-0 z-40 mt-1 w-max max-w-64 translate-y-1 rounded-md bg-ink px-3 py-2 text-[11px] leading-relaxed font-normal text-white opacity-0 shadow-lg transition-[opacity,transform] duration-120 group-hover/help:translate-y-0 group-hover/help:opacity-100 group-focus-within/help:translate-y-0 group-focus-within/help:opacity-100"
      >
        {children}
      </span>
    </span>
  )
}
