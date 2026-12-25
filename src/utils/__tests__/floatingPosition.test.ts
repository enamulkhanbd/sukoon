import { describe, expect, it } from 'vitest';
import { computeFloatingPosition } from '../floatingPosition';

describe('computeFloatingPosition', () => {
  const mobileViewport = { top: 0, left: 0, width: 390, height: 844 };

  it('opens downward by default when there is enough space below', () => {
    const res = computeFloatingPosition({
      anchorRect: { top: 180, bottom: 208, left: 344, right: 372, width: 28, height: 28 },
      menuSize: { width: 168, height: 130 },
      viewport: mobileViewport,
      bottomInset: 88,
    });

    expect(res.placement).toBe('bottom');
    expect(res.top).toBe(214); // 208 + 6
    expect(res.left).toBe(204); // 372 - 168
    expect(res.top + 130).toBeLessThanOrEqual(844 - 88);
  });

  it('flips upward for the last item near BottomNav so options stay reachable', () => {
    // Mirrors the Routines last item right above the floating BottomNav (~88px tall)
    const res = computeFloatingPosition({
      anchorRect: { top: 690, bottom: 718, left: 344, right: 372, width: 28, height: 28 },
      menuSize: { width: 168, height: 130 },
      viewport: mobileViewport,
      bottomInset: 88,
    });

    expect(res.placement).toBe('top');
    expect(res.top).toBe(554); // 690 - 6 - 130
    expect(res.top + 130).toBeLessThanOrEqual(690);
    expect(res.left).toBe(204);
  });

  it('keeps preferred top placement when space above is sufficient and flips down near top edge', () => {
    const upward = computeFloatingPosition({
      anchorRect: { top: 760, bottom: 788, left: 190, right: 218, width: 28, height: 28 },
      menuSize: { width: 224, height: 170 },
      viewport: mobileViewport,
      preferredSide: 'top',
      align: 'end',
    });
    expect(upward.placement).toBe('top');
    expect(upward.top).toBe(584);

    const flippedDown = computeFloatingPosition({
      anchorRect: { top: 40, bottom: 68, left: 190, right: 218, width: 28, height: 28 },
      menuSize: { width: 224, height: 170 },
      viewport: mobileViewport,
      preferredSide: 'top',
      align: 'end',
    });
    expect(flippedDown.placement).toBe('bottom');
    expect(flippedDown.top).toBe(74);
  });

  it('clamps maxHeight and stays inside bounds on very short viewports', () => {
    const shortViewport = { top: 0, left: 0, width: 390, height: 240 };
    const res = computeFloatingPosition({
      anchorRect: { top: 100, bottom: 128, left: 344, right: 372, width: 28, height: 28 },
      menuSize: { width: 168, height: 260 },
      viewport: shortViewport,
      padding: 8,
    });

    expect(res.placement).toBe('bottom'); // spaceBelow = 98, spaceAbove = 86
    expect(res.maxHeight).toBe(98);
    expect(res.top).toBe(134);
    expect(res.top + res.maxHeight).toBeLessThanOrEqual(240 - 8);
  });

  it('clamps horizontal alignment within viewport padding', () => {
    // End-aligned near left edge should not go negative
    const nearLeft = computeFloatingPosition({
      anchorRect: { top: 100, bottom: 128, left: 12, right: 40, width: 28, height: 28 },
      menuSize: { width: 180, height: 100 },
      viewport: mobileViewport,
      align: 'end',
      padding: 8,
    });
    expect(nearLeft.left).toBe(8);

    // Start-aligned near right edge should not overflow right edge
    const nearRight = computeFloatingPosition({
      anchorRect: { top: 100, bottom: 128, left: 330, right: 360, width: 30, height: 28 },
      menuSize: { width: 180, height: 100 },
      viewport: mobileViewport,
      align: 'start',
      padding: 8,
    });
    expect(nearRight.left).toBe(390 - 180 - 8);

    // Stretch alignment respects viewport width cap
    const stretched = computeFloatingPosition({
      anchorRect: { top: 100, bottom: 136, left: 20, right: 370, width: 350, height: 36 },
      menuSize: { width: 180, height: 200 },
      viewport: mobileViewport,
      align: 'stretch',
      padding: 8,
    });
    expect(stretched.width).toBe(350);
    expect(stretched.left).toBe(20);
  });

  it('respects visualViewport offsets when scrolled or zoomed', () => {
    const res = computeFloatingPosition({
      anchorRect: { top: 320, bottom: 348, left: 330, right: 358, width: 28, height: 28 },
      menuSize: { width: 168, height: 140 },
      viewport: { top: 100, left: 20, width: 360, height: 300 },
      padding: 8,
    });

    // Safe bottom = 100 + 300 - 8 = 392; spaceBelow = 392 - 354 = 38; spaceAbove = 320 - 6 - 108 = 206
    expect(res.placement).toBe('top');
    expect(res.top).toBe(174);
    expect(res.left).toBe(190);
  });
});
