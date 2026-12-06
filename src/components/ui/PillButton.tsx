import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type PillButtonVariant = 'primary' | 'soft' | 'subtle' | 'danger';
export type PillButtonSize = 'sm' | 'md';

interface PillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: PillButtonVariant;
  size?: PillButtonSize;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<PillButtonVariant, string> = {
  primary: 'bg-accent text-accent-text font-semibold',
  soft: 'bg-accent-soft text-accent font-semibold',
  subtle: 'bg-surface text-secondary font-medium',
  danger: 'bg-danger text-white font-semibold',
};

const SIZE_CLASSES: Record<PillButtonSize, string> = {
  sm: 'min-h-[40px] sm:min-h-0 px-4 sm:px-3.5 py-2 sm:py-1.5 text-[13px] sm:text-xs',
  md: 'min-h-[44px] sm:min-h-0 px-5 sm:px-4 py-2.5 sm:py-2 text-sm sm:text-xs',
};

export function PillButton({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}: PillButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full cursor-pointer transition-all active:opacity-80 disabled:opacity-45 disabled:cursor-default ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
