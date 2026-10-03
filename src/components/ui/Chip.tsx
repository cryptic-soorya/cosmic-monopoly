import { cn } from '@/lib/cn'

interface ChipProps {
  on: boolean
  onClick?: () => void
  disabled?: boolean
  children: string
}

export function Chip({ on, onClick, disabled, children }: ChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      className={cn(
        'rounded-lg border px-3 py-1.5 font-mono text-xs transition-all disabled:cursor-default',
        on ? 'border-cosmic-ion bg-cosmic-ion/15 text-white shadow-[var(--glow-ion)]' : 'border-[var(--cosmic-border)] text-slate-500',
        !disabled && !on && 'hover:text-slate-300',
      )}
    >
      {children}
    </button>
  )
}
