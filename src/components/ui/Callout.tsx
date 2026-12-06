import type { ReactNode } from 'react';

export type CalloutVariant = 'accent' | 'gold' | 'danger' | 'surface';

export interface CalloutProps {
  variant?: CalloutVariant;
  icon?: ReactNode;
  title?: ReactNode;
  bordered?: boolean;
  className?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<CalloutVariant, string> = {
  accent: 'bg-accent-soft text-secondary',
  gold: 'bg-gold-soft text-secondary',
  danger: 'bg-danger-soft text-danger',
  surface: 'bg-surface text-secondary',
};

const TITLE_COLOR_CLASSES: Record<CalloutVariant, string> = {
  accent: 'text-accent',
  gold: 'text-gold',
  danger: 'text-danger',
  surface: 'text-primary',
};

/**
 * Inline editorial notice / hint / error / summary callout box.
 */
export function Callout({
  variant = 'accent',
  icon,
  title,
  bordered = false,
  className = '',
  children,
}: CalloutProps) {
  return (
    <div
      className={`rounded-2xl px-4 py-3 sm:px-3.5 sm:py-2.5 text-[13px] sm:text-xs leading-relaxed ${
        bordered ? 'border border-subtle' : ''
      } ${VARIANT_CLASSES[variant]} ${className}`.trim()}
    >
      {(icon || title) && (
        <div
          className={`flex items-center gap-1.5 font-semibold mb-1 ${TITLE_COLOR_CLASSES[variant]}`}
        >
          {icon && <span className="shrink-0">{icon}</span>}
          {title && <span>{title}</span>}
        </div>
      )}
      <div>{children}</div>
    </div>
  );
}
