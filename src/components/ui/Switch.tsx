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
      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
        checked ? 'bg-accent' : 'bg-subtle'
      }`}
    >
      <span
        className="block w-5 h-5 rounded-full bg-white shadow transition-transform"
        style={{
          transform: checked ? 'translateX(20px)' : 'translateX(0)',
        }}
      />
    </button>
  );
}
