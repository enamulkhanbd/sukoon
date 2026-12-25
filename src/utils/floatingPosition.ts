export interface FloatingRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface ViewportMetrics {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ComputeFloatingPositionInput {
  anchorRect: FloatingRect;
  menuSize: { width: number; height: number };
  viewport: ViewportMetrics;
  /** Preferred vertical opening side when both fit. Default: 'bottom'. */
  preferredSide?: 'bottom' | 'top';
  /** Horizontal alignment relative to the anchor. Default: 'end'. */
  align?: 'start' | 'end' | 'stretch';
  /** Gap in pixels between anchor and floating surface. Default: 6. */
  offset?: number;
  /** Minimum margin from viewport edges. Default: 8. */
  padding?: number;
  /** Extra inset from the top edge (e.g. fixed header). Default: 0. */
  topInset?: number;
  /** Extra inset from the bottom edge (e.g. floating BottomNav). Default: 0. */
  bottomInset?: number;
  /** Optional ceiling for maxHeight. */
  maxHeightCap?: number;
}

export interface FloatingPositionResult {
  top: number;
  left: number;
  width?: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

/**
 * Pure, viewport-aware positioning calculation for context menus, dropdowns,
 * and popovers. Measures available space above and below the anchor (respecting
 * fixed bottom navigation or visualViewport insets), flips sides when needed,
 * clamps within horizontal and vertical bounds, and computes a safe maxHeight
 * so the surface is always reachable.
 */
export function computeFloatingPosition({
  anchorRect,
  menuSize,
  viewport,
  preferredSide = 'bottom',
  align = 'end',
  offset = 6,
  padding = 8,
  topInset = 0,
  bottomInset = 0,
  maxHeightCap,
}: ComputeFloatingPositionInput): FloatingPositionResult {
  const safeTop = viewport.top + Math.max(padding, topInset);
  const safeBottom =
    viewport.top + viewport.height - Math.max(padding, bottomInset);
  const safeLeft = viewport.left + padding;
  const safeRight = viewport.left + viewport.width - padding;
  const safeWidth = Math.max(0, safeRight - safeLeft);
  const safeHeight = Math.max(0, safeBottom - safeTop);

  const spaceBelow = Math.max(0, safeBottom - (anchorRect.bottom + offset));
  const spaceAbove = Math.max(0, anchorRect.top - offset - safeTop);

  const desiredHeight =
    maxHeightCap !== undefined
      ? Math.min(menuSize.height, maxHeightCap)
      : menuSize.height;

  let placement: 'bottom' | 'top' = preferredSide;

  if (preferredSide === 'bottom') {
    if (spaceBelow < desiredHeight && spaceAbove > spaceBelow) {
      placement = 'top';
    }
  } else {
    if (spaceAbove < desiredHeight && spaceBelow > spaceAbove) {
      placement = 'bottom';
    }
  }

  const availableVertical = placement === 'bottom' ? spaceBelow : spaceAbove;
  const rawMaxHeight =
    availableVertical > 0 ? availableVertical : safeHeight;
  const maxHeight = Math.max(
    48,
    maxHeightCap !== undefined
      ? Math.min(rawMaxHeight, maxHeightCap)
      : rawMaxHeight
  );

  const effectiveHeight = Math.min(menuSize.height, maxHeight);

  let top: number;
  if (placement === 'bottom') {
    top = anchorRect.bottom + offset;
    if (top + effectiveHeight > safeBottom) {
      top = Math.max(safeTop, safeBottom - effectiveHeight);
    }
  } else {
    top = anchorRect.top - offset - effectiveHeight;
    if (top < safeTop) {
      top = safeTop;
    }
  }

  const resolvedWidth =
    align === 'stretch'
      ? Math.min(Math.max(anchorRect.width, menuSize.width), safeWidth)
      : Math.min(menuSize.width, safeWidth);

  let left: number;
  if (align === 'start' || align === 'stretch') {
    left = anchorRect.left;
  } else {
    left = anchorRect.right - resolvedWidth;
  }

  const maxLeft = Math.max(safeLeft, safeRight - resolvedWidth);
  left = Math.min(Math.max(safeLeft, left), maxLeft);

  return {
    top: Math.round(top),
    left: Math.round(left),
    width: align === 'stretch' ? Math.round(resolvedWidth) : undefined,
    maxHeight: Math.round(maxHeight),
    placement,
  };
}

/**
 * Returns the live viewport rectangle, using `visualViewport` when available
 * (accurately reflecting mobile virtual keyboards and pinch-zoom).
 */
export function getViewportMetrics(): ViewportMetrics {
  if (typeof window === 'undefined') {
    return { top: 0, left: 0, width: 1024, height: 768 };
  }
  const vv = window.visualViewport;
  if (vv) {
    return {
      top: vv.offsetTop,
      left: vv.offsetLeft,
      width: vv.width,
      height: vv.height,
    };
  }
  return {
    top: 0,
    left: 0,
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

/**
 * Measures extra bottom clearance occupied by Sukoon's floating BottomNav bar
 * (when mounted and visible in the viewport) so context menus flip upward
 * cleanly instead of colliding with or hiding behind the bottom bar.
 */
export function getBottomNavClearance(
  viewport: ViewportMetrics,
  gap = 8
): number {
  if (typeof document === 'undefined') return 0;
  const nav = document.querySelector<HTMLElement>('[data-bottom-nav]');
  if (!nav) return 0;
  const pill = nav.firstElementChild as HTMLElement | null;
  const rect = (pill ?? nav).getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return 0;
  const viewportBottom = viewport.top + viewport.height;
  if (rect.top >= viewportBottom) return 0;
  return Math.max(0, viewportBottom - rect.top + gap);
}
