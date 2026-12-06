import { Button, type ButtonProps } from './Button';

export type PillButtonVariant = 'primary' | 'soft' | 'subtle' | 'danger';
export type PillButtonSize = 'sm' | 'md';

interface PillButtonProps
  extends Omit<ButtonProps, 'variant' | 'size' | 'shape'> {
  variant?: PillButtonVariant;
  size?: PillButtonSize;
}

/**
 * Pill-shaped convenience wrapper over `Button` (`shape="pill"`).
 */
export function PillButton({
  variant = 'primary',
  size = 'md',
  ...rest
}: PillButtonProps) {
  return <Button variant={variant} size={size} shape="pill" {...rest} />;
}
