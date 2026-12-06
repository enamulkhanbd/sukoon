import type { KeyboardEvent, ReactNode } from 'react';

export type SurfaceVariant = 'elevated' | 'surface';
export type SurfacePadding = 'none' | 'sm' | 'md';

export interface SurfaceProps {
  variant?: SurfaceVariant;
  bordered?: boolean;
  padding?: SurfacePadding;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<SurfaceVariant, string> = {
  elevated: 'bg-elevated',
  surface: 'bg-surface',
};

const PADDING_CLASSES: Record<SurfacePadding, string> = {
  none: '',
  sm: 'px-4 py-3.5 sm:py-3',
  md: 'p-4 sm:p-4',
};

/**
 * Approved editorial focal surface (`rounded-2xl`). Use sparingly for focal blocks
 * (Fasting card, Last Read card, Goal summary, Progress summary) — never for generic list rows.
 */
export function Surface({
  variant = 'elevated',
  bordered = false,
  padding = 'md',
  onClick,
  ariaLabel,
  className = '',
  children,
}: SurfaceProps) {
  const interactiveClasses = onClick
    ? 'transition-opacity active:opacity-80 cursor-pointer group'
    : '';

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (!onClick) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <section
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={ariaLabel}
      onClick={onClick}
      onKeyDown={onClick ? handleKeyDown : undefined}
      className={`rounded-2xl ${VARIANT_CLASSES[variant]} ${
        bordered ? 'border border-subtle' : ''
      } ${PADDING_CLASSES[padding]} ${interactiveClasses} ${className}`.trim()}
    >
      {children}
    </section>
  );
}
