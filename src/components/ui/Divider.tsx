export type DividerVariant = 'section' | 'row' | 'solid' | 'vertical';

export interface DividerProps {
  variant?: DividerVariant;
  className?: string;
}

/**
 * Token-safe editorial hairline divider. Prefer this over `divide-y` with inline `borderColor`.
 */
export function Divider({ variant = 'section', className = '' }: DividerProps) {
  if (variant === 'vertical') {
    return (
      <span
        aria-hidden="true"
        className={`h-7 w-px shrink-0 bg-[color-mix(in_srgb,var(--text-primary)_12%,transparent)] ${className}`.trim()}
      />
    );
  }

  const lineClass =
    variant === 'solid'
      ? 'sukoon-hairline w-full'
      : variant === 'row'
        ? 'h-px w-full bg-[var(--divider-soft)]'
        : 'h-px w-full bg-[var(--divider-hairline)]';

  return <div aria-hidden="true" className={`${lineClass} ${className}`.trim()} />;
}
