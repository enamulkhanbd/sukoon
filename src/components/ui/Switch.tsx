interface SwitchProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel?: string;
}

/**
 * Accessible toggle switch using Sukoon accent/border tokens.
 */
export function Switch({ checked, onChange, ariaLabel }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center shrink-0 cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      <span
        className={`w-12 h-7 sm:w-11 sm:h-6 rounded-full p-0.5 transition-colors flex items-center ${
          checked ? 'bg-accent' : 'bg-subtle'
        }`}
      >
        <span
          className={`block w-6 h-6 sm:w-5 sm:h-5 rounded-full bg-elevated shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}
