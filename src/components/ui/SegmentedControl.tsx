import type { ReactNode } from 'react';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: ReactNode;
}

export interface SegmentedControlProps<T extends string | number> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  surface?: 'tint' | 'surface';
  className?: string;
}

/**
 * Unified segmented button bar (2–5 options) with mobile-accessible >= 40-44px height
 * and automatic equal-width grid columns.
 */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  surface = 'tint',
  className = '',
}: SegmentedControlProps<T>) {
  const trackBg =
    surface === 'surface'
      ? 'bg-surface'
      : 'bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)]';

  const itemSizeClass =
    size === 'sm'
      ? 'min-h-[40px] sm:min-h-0 py-2 sm:py-1.5 px-2 text-[13px] sm:text-xs'
      : 'min-h-[44px] sm:min-h-0 py-2.5 sm:py-2 px-2.5 text-sm sm:text-xs';

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`grid gap-1 p-1 rounded-2xl ${trackBg} ${className}`.trim()}
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
      }}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`flex items-center justify-center gap-1.5 rounded-xl font-medium whitespace-nowrap transition-colors cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${itemSizeClass} ${
              active ? 'bg-accent text-accent-text' : 'bg-transparent text-secondary'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
