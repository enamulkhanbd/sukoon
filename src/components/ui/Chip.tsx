import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ChipSize = 'sm' | 'md';
export type ChipSurface = 'elevated' | 'surface' | 'tint';

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  size?: ChipSize;
  surface?: ChipSurface;
  bordered?: boolean;
  children: ReactNode;
}

const SIZE_CLASSES: Record<ChipSize, string> = {
  sm: 'min-h-[38px] sm:min-h-0 px-3.5 py-2 sm:px-3 sm:py-1 text-[13px] sm:text-[11px]',
  md: 'min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:px-3 sm:py-1.5 text-[13px] sm:text-xs',
};

const INACTIVE_SURFACE_CLASSES: Record<ChipSurface, string> = {
  elevated: 'bg-elevated text-secondary',
  surface: 'bg-surface text-secondary',
  tint: 'bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)] text-secondary',
};

/**
 * Interactive filter / preset / tag chip with guaranteed mobile touch height (>= 38-40px)
 * and accessible `aria-pressed` state.
 */
export function Chip({
  selected = false,
  size = 'md',
  surface = 'surface',
  bordered = false,
  className = '',
  type = 'button',
  children,
  ...rest
}: ChipProps) {
  const colorClasses = selected
    ? 'bg-accent text-accent-text border-accent'
    : `${INACTIVE_SURFACE_CLASSES[surface]} border-subtle`;

  return (
    <button
      type={type}
      aria-pressed={selected}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full font-medium shrink-0 cursor-pointer transition-colors active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-45 disabled:cursor-default ${
        bordered ? 'border' : ''
      } ${SIZE_CLASSES[size]} ${colorClasses} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
