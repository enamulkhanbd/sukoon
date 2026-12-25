import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant =
  | 'primary'
  | 'soft'
  | 'subtle'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'danger-soft';

export type ButtonSize = 'sm' | 'md' | 'lg';
export type ButtonShape = 'pill' | 'rounded' | 'compact';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  fullWidth?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-text font-semibold',
  soft: 'bg-accent-soft text-accent font-semibold',
  subtle: 'bg-surface text-secondary font-medium',
  outline: 'bg-elevated border border-subtle text-primary font-medium',
  ghost: 'bg-transparent text-secondary font-medium',
  danger: 'bg-danger text-danger-text font-semibold',
  'danger-soft': 'bg-danger-soft text-danger font-semibold',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] sm:min-h-0 px-4 sm:px-3.5 py-2 sm:py-1.5 text-[13px] sm:text-xs',
  md: 'min-h-[44px] sm:min-h-0 px-5 sm:px-4 py-2.5 sm:py-2 text-sm sm:text-xs',
  lg: 'min-h-[46px] sm:min-h-0 px-5 py-3 sm:py-2.5 text-sm sm:text-xs',
};

const SHAPE_CLASSES: Record<ButtonShape, string> = {
  pill: 'rounded-full',
  rounded: 'rounded-2xl',
  compact: 'rounded-xl',
};

/**
 * Unified Sukoon action button with mobile-accessible touch targets (>= 40-46px on < 640px)
 * while preserving compact desktop sizing at `sm:`.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  shape = 'rounded',
  fullWidth = false,
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-45 disabled:cursor-default ${
        fullWidth ? 'w-full' : ''
      } ${SHAPE_CLASSES[shape]} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
