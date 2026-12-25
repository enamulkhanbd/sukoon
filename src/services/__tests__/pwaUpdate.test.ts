import { describe, expect, it, vi } from 'vitest';

vi.mock('virtual:pwa-register', () => ({
  registerSW: vi.fn(() => vi.fn()),
}));

import { shouldRunUpdateCheck } from '../pwaUpdate';

describe('shouldRunUpdateCheck', () => {
  it('blocks checks when offline even if forced', () => {
    expect(
      shouldRunUpdateCheck({
        now: 120_000,
        lastCheckedAt: 0,
        minIntervalMs: 60_000,
        isOnline: false,
        isVisible: true,
        force: true,
      })
    ).toBe(false);
  });

  it('allows the first automatic check when online and visible', () => {
    expect(
      shouldRunUpdateCheck({
        now: 10_000,
        lastCheckedAt: 0,
        minIntervalMs: 60_000,
        isOnline: true,
        isVisible: true,
      })
    ).toBe(true);
  });

  it('throttles automatic checks inside the cooldown window', () => {
    expect(
      shouldRunUpdateCheck({
        now: 90_000,
        lastCheckedAt: 50_000,
        minIntervalMs: 60_000,
        isOnline: true,
        isVisible: true,
      })
    ).toBe(false);

    expect(
      shouldRunUpdateCheck({
        now: 110_000,
        lastCheckedAt: 50_000,
        minIntervalMs: 60_000,
        isOnline: true,
        isVisible: true,
      })
    ).toBe(true);
  });

  it('skips automatic checks while tab/PWA is hidden in background', () => {
    expect(
      shouldRunUpdateCheck({
        now: 200_000,
        lastCheckedAt: 0,
        minIntervalMs: 60_000,
        isOnline: true,
        isVisible: false,
      })
    ).toBe(false);
  });

  it('bypasses cooldown when manually forced while online', () => {
    expect(
      shouldRunUpdateCheck({
        now: 55_000,
        lastCheckedAt: 50_000,
        minIntervalMs: 60_000,
        isOnline: true,
        isVisible: true,
        force: true,
      })
    ).toBe(true);
  });
});
