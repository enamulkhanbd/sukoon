import type { ReactNode } from 'react';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}

/**
 * Calm editorial empty / error state with centered icon badge, Bangla copy, and optional CTA.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`text-center ${
        compact ? 'py-6 px-3 space-y-2.5' : 'py-10 px-4 space-y-4'
      } ${className}`.trim()}
    >
      {icon && (
        <div className="w-12 h-12 mx-auto rounded-full flex items-center justify-center bg-accent-soft text-accent">
          {icon}
        </div>
      )}
      <div className="space-y-1.5 max-w-xs mx-auto">
        <h2 className="text-base sm:text-sm font-semibold">{title}</h2>
        {description && (
          <p className="text-sm sm:text-xs leading-relaxed text-secondary">
            {description}
          </p>
        )}
      </div>
      {action && <div className="pt-0.5">{action}</div>}
    </div>
  );
}
