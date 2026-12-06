import type { HTMLAttributes, ReactNode } from 'react';

export type BadgeVariant = 'accent' | 'gold' | 'danger' | 'surface';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  accent: 'bg-accent-soft text-accent',
  gold: 'bg-gold-soft text-gold',
  danger: 'bg-danger-soft text-danger',
  surface: 'bg-surface text-secondary',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'text-xs sm:text-[10px] px-2 py-0.5 sm:px-1.5',
  md: 'text-xs sm:text-[11px] px-2.5 py-0.5 sm:px-2',
};

/**
 * Quiet editorial status/metadata pill with legible mobile sizing (>= 12px on < 640px).
 */
export function Badge({
  variant = 'accent',
  size = 'md',
  className = '',
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-medium tabular-nums shrink-0 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </span>
  );
}
