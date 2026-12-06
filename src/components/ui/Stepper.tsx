import { Minus, Plus } from 'lucide-react';
import { toBanglaDigits } from '../../utils/formatters';
import { IconButton } from './IconButton';

export interface StepperProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
  decrementLabel?: string;
  incrementLabel?: string;
  className?: string;
}

/**
 * Mobile-accessible numeric stepper (`-` / Bangla digit / `+`) built on `IconButton`.
 */
export function Stepper({
  value,
  min = 0,
  max = 9999,
  onChange,
  decrementLabel = 'কমান',
  incrementLabel = 'বাড়ান',
  className = '',
}: StepperProps) {
  const canDecrement = value > min;
  const canIncrement = value < max;

  return (
    <div className={`inline-flex items-center gap-2 ${className}`.trim()}>
      <IconButton
        variant="elevated"
        disabled={!canDecrement}
        onClick={() => onChange(Math.max(min, value - 1))}
        label={decrementLabel}
      >
        <Minus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
      </IconButton>
      <span className="min-w-7 text-center text-base sm:text-sm font-bold tabular-nums">
        {toBanglaDigits(value)}
      </span>
      <IconButton
        variant="accent"
        disabled={!canIncrement}
        onClick={() => onChange(Math.min(max, value + 1))}
        label={incrementLabel}
      >
        <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
      </IconButton>
    </div>
  );
}
