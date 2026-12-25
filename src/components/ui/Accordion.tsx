import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export interface AccordionProps {
  title: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  icon?: ReactNode;
  open: boolean;
  onToggle: () => void;
  divided?: boolean;
  variant?: 'editorial' | 'boxed';
  className?: string;
  children: ReactNode;
}

/**
 * Accessible collapsible disclosure supporting both plain open editorial dividers
 * and soft boxed mode (for use inside bottom sheets).
 */
export function Accordion({
  title,
  subtitle,
  badge,
  icon,
  open,
  onToggle,
  divided = false,
  variant = 'editorial',
  className = '',
  children,
}: AccordionProps) {
  if (variant === 'boxed') {
    return (
      <div
        className={`rounded-2xl border border-subtle overflow-hidden ${className}`.trim()}
      >
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="w-full min-h-[46px] sm:min-h-0 px-4 py-3 sm:px-3.5 sm:py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer bg-surface transition-opacity active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {icon && <span className="shrink-0 text-accent">{icon}</span>}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm sm:text-xs font-medium truncate">
                  {title}
                </span>
                {badge}
              </div>
              {subtitle && (
                <div className="text-[13px] sm:text-[11px] text-muted truncate mt-0.5">
                  {subtitle}
                </div>
              )}
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 shrink-0 text-muted transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
        {open && <div className="p-3.5">{children}</div>}
      </div>
    );
  }

  return (
    <section
      className={`${divided ? 'sukoon-divider-top' : ''} ${className}`.trim()}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="w-full min-h-[48px] sm:min-h-0 py-3.5 sm:py-3 flex items-center justify-between gap-3 text-left cursor-pointer rounded-lg transition-opacity active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {icon && <span className="shrink-0 text-accent">{icon}</span>}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[15px] sm:text-sm font-semibold leading-snug">
                {title}
              </span>
              {badge}
            </div>
            {subtitle && (
              <div className="text-[13px] sm:text-[11px] text-muted mt-0.5 leading-snug">
                {subtitle}
              </div>
            )}
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-muted transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
      {open && <div className="pb-3">{children}</div>}
    </section>
  );
}
