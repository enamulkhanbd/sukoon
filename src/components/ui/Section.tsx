import type { ReactNode } from 'react';

interface SectionProps {
  title?: ReactNode;
  badge?: ReactNode;
  rightAction?: ReactNode;
  divided?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Plain open editorial section with optional hairline top divider and header row.
 */
export function Section({
  title,
  badge,
  rightAction,
  divided = false,
  className = '',
  children,
}: SectionProps) {
  return (
    <section
      className={`space-y-3 sm:space-y-2.5 ${divided ? 'pt-6 sm:pt-5 sukoon-divider-top' : ''} ${className}`.trim()}
    >
      {(title || rightAction) && (
        <div className="flex items-center justify-between gap-2.5 sm:gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {typeof title === 'string' ? (
              <h2 className="text-base sm:text-sm font-semibold truncate">{title}</h2>
            ) : (
              title
            )}
            {badge}
          </div>
          {rightAction && <div className="shrink-0">{rightAction}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
