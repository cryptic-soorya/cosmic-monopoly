import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'star' | 'plasma' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-br from-cosmic-nebula to-cosmic-nova text-white shadow-[var(--glow-nebula)] hover:shadow-[var(--glow-nova)] hover:brightness-110',
  star:
    'bg-gradient-to-br from-cosmic-star to-cosmic-nova text-cosmic-void shadow-[var(--glow-star)] hover:brightness-110',
  plasma:
    'bg-gradient-to-br from-cosmic-plasma to-cosmic-ion text-cosmic-void shadow-[var(--glow-plasma)] hover:brightness-110',
  ghost:
    'bg-white/[0.04] text-slate-200 border border-[var(--cosmic-border)] hover:border-[var(--cosmic-border-bright)] hover:bg-white/[0.08]',
  danger:
    'bg-cosmic-danger/10 text-cosmic-danger border border-cosmic-danger/40 hover:bg-cosmic-danger/20 hover:shadow-[var(--glow-danger)]',
}

const SIZES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-[11px] tracking-[0.12em]',
  md: 'px-4 py-2.5 text-xs tracking-[0.16em]',
  lg: 'px-6 py-3.5 text-sm tracking-[0.2em]',
}

/** The button look as a class string, so links (`<Link>`) can share it without nesting a button in an anchor. */
export function cosmicButtonClass(variant: ButtonVariant = 'ghost', size: ButtonSize = 'md', className?: string): string {
  return cn(
    'inline-flex items-center justify-center rounded-lg font-display font-semibold uppercase transition-all duration-200 active:scale-[0.97]',
    'disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none disabled:hover:brightness-100',
    VARIANTS[variant],
    SIZES[size],
    className,
  )
}

interface CosmicButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

export function CosmicButton({ variant = 'ghost', size = 'md', className, type = 'button', ...rest }: CosmicButtonProps) {
  return <button type={type} className={cosmicButtonClass(variant, size, className)} {...rest} />
}
