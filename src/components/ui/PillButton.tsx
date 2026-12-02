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
  sm: 'px-3.5 py-1.5 text-xs',
  md: 'px-4 py-2 text-xs',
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
