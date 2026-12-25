import { Check } from 'lucide-react';

export interface CheckToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Accessible circular checklist toggle with a generous mobile hit area (`40x40px`)
 * around a clean editorial check ring.
 */
export function CheckToggle({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
  size = 'md',
  className = '',
}: CheckToggleProps) {
  const ringClass = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6 sm:w-5 sm:h-5';

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={`w-10 h-10 sm:w-8 sm:h-8 -m-2 sm:-m-1.5 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40 disabled:cursor-default ${className}`.trim()}
    >
      <span
        className={`${ringClass} rounded-full flex items-center justify-center transition-colors ${
          checked
            ? 'bg-accent text-accent-text'
            : 'border-2 border-subtle bg-transparent'
        }`}
      >
        {checked && <Check className="w-3.5 h-3.5 stroke-[2.8]" />}
      </span>
    </button>
  );
}
