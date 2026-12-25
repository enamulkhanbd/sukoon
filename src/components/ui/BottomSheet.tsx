import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useBottomSheet } from '../NavigationChrome';
import { IconButton } from './IconButton';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  iconBgClass?: string;
  maxWidthClass?: string;
  ariaLabel?: string;
  glass?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * Standardized Sukoon bottom sheet wrapping `useBottomSheet` with unified
 * drag handle header, scrollable body, Escape/mobile-Back dismissal, and optional sticky footer.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  icon,
  iconBgClass = 'bg-accent-soft text-accent',
  maxWidthClass = 'max-w-lg',
  ariaLabel,
  glass = false,
  footer,
  children,
}: BottomSheetProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pushedHistoryRef = useRef(false);

  const dismissSheet = useCallback(() => {
    const curState =
      typeof window !== 'undefined' &&
      window.history.state &&
      typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : null;
    if (pushedHistoryRef.current && curState?.sukoonBottomSheet) {
      window.history.back();
      return;
    }
    pushedHistoryRef.current = false;
    onCloseRef.current();
  }, []);

  const sheet = useBottomSheet(open, dismissSheet);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    try {
      const prevState =
        window.history.state && typeof window.history.state === 'object'
          ? (window.history.state as Record<string, unknown>)
          : {};
      window.history.pushState(
        { ...prevState, sukoonBottomSheet: true },
        '',
        window.location.href
      );
      pushedHistoryRef.current = true;
    } catch {
      pushedHistoryRef.current = false;
    }

    const handlePopState = () => {
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        onCloseRef.current();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismissSheet();
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        const curState =
          window.history.state && typeof window.history.state === 'object'
            ? (window.history.state as Record<string, unknown>)
            : null;
        if (curState?.sukoonBottomSheet) {
          window.history.back();
        }
      }
    };
  }, [open, dismissSheet]);

  if (!sheet.mounted) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center ${
        sheet.visible ? '' : 'pointer-events-none'
      }`}
      style={{
        backgroundColor: 'var(--backdrop-scrim)',
        ...sheet.backdropStyle,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismissSheet();
      }}
    >
      <div
        ref={sheet.panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? title}
        className={`w-full ${maxWidthClass} max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl ${
          glass ? 'sukoon-glass-sheet' : 'bg-elevated border border-subtle'
        }`}
        style={{
          transform: sheet.panelTransform,
          transition: sheet.dragging
            ? 'none'
            : 'transform var(--duration-sheet) var(--ease-sheet)',
        }}
      >
        {/* Drag Handle Header */}
        <div
          className="px-5 pt-2.5 pb-4 sm:pt-3 sm:pb-3.5 border-b border-subtle touch-none"
          {...sheet.dragHandleProps}
        >
          <div
            aria-hidden="true"
            className="w-9 h-1 rounded-full mx-auto mb-2.5 sm:hidden bg-muted/45"
          />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 sm:gap-2.5 min-w-0">
              {icon && (
                <span
                  className={`w-9 h-9 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 ${iconBgClass}`}
                >
                  {icon}
                </span>
              )}
              <div className="min-w-0">
                <h2 className="text-base sm:text-sm font-semibold truncate">{title}</h2>
                {subtitle && (
                  <p className="text-[13px] sm:text-[11px] text-muted truncate">{subtitle}</p>
                )}
              </div>
            </div>
            <IconButton label="বন্ধ করুন" onClick={dismissSheet}>
              <X className="w-[18px] h-[18px] sm:w-4 sm:h-4" />
            </IconButton>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
          {children}
        </div>

        {/* Optional Sticky Footer */}
        {footer && (
          <div className="px-5 py-4 sm:py-3.5 border-t border-subtle flex items-center gap-3 sm:gap-2.5 safe-bottom">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
