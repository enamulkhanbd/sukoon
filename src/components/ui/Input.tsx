import {
  forwardRef,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

export interface InputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  requiredMark?: boolean;
  hint?: string;
  error?: string;
  size?: 'sm' | 'md';
  shape?: 'rounded' | 'compact';
}

const INPUT_SIZE_CLASSES = {
  sm: 'min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 text-base sm:text-xs',
  md: 'min-h-[46px] sm:min-h-0 px-3.5 py-3 sm:py-2.5 text-base sm:text-sm',
} as const;

const INPUT_SHAPE_CLASSES = {
  rounded: 'rounded-2xl',
  compact: 'rounded-xl',
} as const;

/**
 * Mobile-safe text/numeric input (`text-base` = 16px on < 640px to prevent iOS Safari auto-zoom,
 * compact `sm:text-sm` / `sm:text-xs` on desktop).
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    id,
    label,
    requiredMark = false,
    hint,
    error,
    size = 'md',
    shape = 'rounded',
    className = '',
    ...rest
  },
  ref
) {
  const control = (
    <input
      ref={ref}
      id={id}
      aria-invalid={error ? true : undefined}
      className={`w-full bg-surface text-primary border outline-none transition-colors placeholder:text-muted focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/30 ${
        error ? 'border-danger focus:border-danger' : 'border-subtle'
      } ${INPUT_SHAPE_CLASSES[shape]} ${INPUT_SIZE_CLASSES[size]} ${className}`.trim()}
      {...rest}
    />
  );

  if (!label && !hint && !error) return control;

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={id}
          className="block text-sm sm:text-xs font-medium text-secondary"
        >
          {label}
          {requiredMark && <span className="text-danger ml-0.5">*</span>}
        </label>
      )}
      {control}
      {hint && !error && (
        <p className="text-[13px] sm:text-[11px] text-muted leading-snug">
          {hint}
        </p>
      )}
      {error && (
        <p className="text-[13px] sm:text-[11px] text-danger leading-snug">
          {error}
        </p>
      )}
    </div>
  );
});

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  requiredMark?: boolean;
  hint?: string;
  error?: string;
  arabic?: boolean;
}

/**
 * Mobile-safe multi-line textarea (`text-base` = 16px on < 640px to prevent iOS auto-zoom),
 * with optional `arabic` preset for IndoPak RTL entry.
 */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    {
      id,
      label,
      requiredMark = false,
      hint,
      error,
      arabic = false,
      className = '',
      ...rest
    },
    ref
  ) {
    const control = (
      <textarea
        ref={ref}
        id={id}
        dir={arabic ? 'rtl' : rest.dir}
        lang={arabic ? 'ar' : rest.lang}
        aria-invalid={error ? true : undefined}
        className={`w-full px-3.5 py-3 sm:py-2.5 rounded-2xl bg-surface text-primary border outline-none transition-colors resize-y placeholder:text-muted focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/30 ${
          error ? 'border-danger focus:border-danger' : 'border-subtle'
        } ${
          arabic
            ? 'text-lg font-indopak leading-loose text-right'
            : 'text-base sm:text-sm leading-relaxed'
        } ${className}`.trim()}
        {...rest}
      />
    );

    if (!label && !hint && !error) return control;

    return (
      <div className="space-y-1.5">
        {label && (
          <label
            htmlFor={id}
            className="block text-sm sm:text-xs font-medium text-secondary"
          >
            {label}
            {requiredMark && <span className="text-danger ml-0.5">*</span>}
          </label>
        )}
        {control}
        {hint && !error && (
          <p className="text-[13px] sm:text-[11px] text-muted leading-snug">
            {hint}
          </p>
        )}
        {error && (
          <p className="text-[13px] sm:text-[11px] text-danger leading-snug">
            {error}
          </p>
        )}
      </div>
    );
  }
);
