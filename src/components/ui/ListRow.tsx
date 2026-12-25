import type { ReactNode } from 'react';

interface ListRowProps {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  divided?: boolean;
  danger?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * Plain editorial hairline list row (zero outer card box).
 * Renders as a `<button>` when `onClick` is provided, otherwise a `<div>`.
 */
export function ListRow({
  leading,
  title,
  subtitle,
  trailing,
  divided = false,
  danger = false,
  onClick,
  className = '',
}: ListRowProps) {
  const baseClass = `w-full min-h-[48px] sm:min-h-0 py-3.5 sm:py-3 flex items-center justify-between gap-3.5 sm:gap-3 text-left ${
    divided ? 'sukoon-divider-soft-top' : ''
  } ${onClick ? 'cursor-pointer rounded-lg transition-opacity active:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50' : ''} ${className}`.trim();

  const content = (
    <>
      <div className="flex items-center gap-3.5 sm:gap-3 min-w-0 flex-1">
        {leading && <div className="shrink-0">{leading}</div>}
        <div className="min-w-0 flex-1">
          <div
            className={`text-[15px] sm:text-xs font-semibold leading-snug ${
              danger ? 'text-danger' : 'text-primary'
            }`}
          >
            {title}
          </div>
          {subtitle && (
            <div className="text-[13px] sm:text-[11px] text-muted mt-1 sm:mt-0.5 leading-snug">
              {subtitle}
            </div>
          )}
        </div>
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
