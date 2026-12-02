interface ProgressBarProps {
  value: number; // 0..100
  className?: string;
}

/**
 * Sukoon ultra-slim 3px progress bar using semantic progress tokens.
 */
export function ProgressBar({ value, className = '' }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={`w-full rounded-full overflow-hidden ${className}`.trim()}
      style={{
        height: 'var(--progress-height)',
        backgroundColor: 'var(--progress-track)',
      }}
    >
      <div
        className="h-full rounded-full bg-accent transition-all duration-500"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
