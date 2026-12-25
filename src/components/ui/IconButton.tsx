import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type IconButtonVariant =
  | 'surface'
  | 'tint'
  | 'accent'
  | 'soft'
  | 'elevated'
  | 'ghost';

export type IconButtonSize = 'sm' | 'md' | 'lg';

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  active?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  surface: 'bg-surface text-secondary',
  tint: 'bg-[color-mix(in_srgb,var(--text-primary)_4.5%,transparent)] text-secondary',
  accent: 'bg-accent text-accent-text',
  soft: 'bg-accent-soft text-accent',
  elevated: 'bg-elevated text-primary',
  ghost: 'bg-transparent text-muted',
};

const SIZE_CLASSES: Record<IconButtonSize, string> = {
  sm: 'w-9 h-9 sm:w-8 sm:h-8',
  md: 'w-10 h-10 sm:w-8 sm:h-8',
  lg: 'w-10 h-10 sm:w-9 sm:h-9',
};

/**
 * Unified circular icon button with guaranteed mobile touch target sizing
 * and required accessible label (`aria-label` + `title`).
 */
export function IconButton({
  label,
  variant = 'surface',
  size = 'md',
  active = false,
  className = '',
  type = 'button',
  title,
  children,
  ...rest
}: IconButtonProps) {
  const resolvedVariant = active ? 'soft' : variant;
  return (
    <button
      type={type}
      aria-label={label}
      title={title ?? label}
      className={`rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-35 disabled:cursor-default ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[resolvedVariant]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
