import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  computeFloatingPosition,
  getBottomNavClearance,
  getViewportMetrics,
  type FloatingPositionResult,
} from '../../utils/floatingPosition';

export interface FloatingPopoverProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
  preferredSide?: 'bottom' | 'top';
  align?: 'start' | 'end' | 'stretch';
  offset?: number;
  padding?: number;
  avoidBottomNav?: boolean;
  maxHeightCap?: number;
  role?: string;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
  zIndexClass?: string;
}

/**
 * Viewport-aware portaled popover/context menu surface.
 * Measures both the anchor element and its own rendered dimensions, flips
 * vertically when space below (accounting for floating BottomNav) is tight,
 * clamps within viewport bounds, and repositions on scroll/resize.
 */
export function FloatingPopover({
  open,
  anchorEl,
  onClose,
  children,
  preferredSide = 'bottom',
  align = 'end',
  offset = 6,
  padding = 8,
  avoidBottomNav = true,
  maxHeightCap,
  role,
  ariaLabel,
  className = '',
  style,
  zIndexClass = 'z-50',
}: FloatingPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<FloatingPositionResult | null>(null);

  const updatePosition = useCallback(() => {
    const popoverEl = popoverRef.current;
    if (!anchorEl || !popoverEl) return;

    const viewport = getViewportMetrics();
    const anchorRect = anchorEl.getBoundingClientRect();

    if (
      anchorRect.width === 0 &&
      anchorRect.height === 0
    ) {
      onClose();
      return;
    }

    if (
      anchorRect.bottom < viewport.top ||
      anchorRect.top > viewport.top + viewport.height
    ) {
      onClose();
      return;
    }

    const menuWidth = popoverEl.offsetWidth || 168;
    const menuHeight = popoverEl.scrollHeight || popoverEl.offsetHeight || 120;
    const bottomInset = avoidBottomNav
      ? getBottomNavClearance(viewport, padding)
      : 0;

    const next = computeFloatingPosition({
      anchorRect: {
        top: anchorRect.top,
        bottom: anchorRect.bottom,
        left: anchorRect.left,
        right: anchorRect.right,
        width: anchorRect.width,
        height: anchorRect.height,
      },
      menuSize: { width: menuWidth, height: menuHeight },
      viewport,
      preferredSide,
      align,
      offset,
      padding,
      bottomInset,
      maxHeightCap,
    });

    setPosition(next);
  }, [
    anchorEl,
    align,
    avoidBottomNav,
    maxHeightCap,
    offset,
    onClose,
    padding,
    preferredSide,
  ]);

  useLayoutEffect(() => {
    if (!open || !anchorEl) {
      setPosition(null);
      return;
    }
    updatePosition();
  }, [open, anchorEl, updatePosition, children]);

  useEffect(() => {
    if (!open || !anchorEl) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        popoverRef.current?.contains(target) ||
        anchorEl.contains(target)
      ) {
        return;
      }
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        anchorEl.focus?.();
      }
    };

    const handleReposition = () => {
      updatePosition();
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', handleReposition);
    vv?.addEventListener('scroll', handleReposition);

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      vv?.removeEventListener('resize', handleReposition);
      vv?.removeEventListener('scroll', handleReposition);
    };
  }, [open, anchorEl, onClose, updatePosition]);

  if (!open || !anchorEl || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      ref={popoverRef}
      role={role}
      aria-label={ariaLabel}
      data-placement={position?.placement ?? preferredSide}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed ${zIndexClass} overflow-y-auto ${className}`}
      style={{
        top: position ? position.top : -9999,
        left: position ? position.left : -9999,
        width: position?.width,
        maxHeight: position?.maxHeight,
        visibility: position ? 'visible' : 'hidden',
        ...style,
      }}
    >
      {children}
    </div>,
    document.body
  );
}
