import { describe, expect, it } from 'vitest';
import {
  calculateSmartQazaDays,
  computeQazaSummary,
  createDefaultQazaProfile,
  formatDurationBn,
  sumWaqtCounts,
  sumWaqtRakats,
} from '../qaza';

describe('qaza calculation engine', () => {
  it('calculates quick mode with 365-day year basis and Witr enabled (6 waqt, 20 rakat)', () => {
    const res = calculateSmartQazaDays({
      mode: 'quick',
      years: 1,
      months: 0,
      days: 0,
      yearBasis: 365,
      missedPercent: 100,
      includeWitr: true,
    });

    expect(res.effectiveDays).toBe(365);
    expect(res.counts).toEqual({
      fajr: 365,
      fajrSunnat: 0,
      dhuhr: 365,
      asr: 365,
      maghrib: 365,
      isha: 365,
      witr: 365,
    });
    expect(res.totalWaqt).toBe(365 * 6);
    expect(res.totalRakat).toBe(365 * 20);
  });

  it('supports optional 2-rakat Fajr Sunnat when enabled (7 waqt, 22 rakat)', () => {
    const res = calculateSmartQazaDays({
      mode: 'quick',
      years: 0,
      months: 0,
      days: 10,
      yearBasis: 365,
      missedPercent: 100,
      includeWitr: true,
      includeFajrSunnat: true,
    });

    expect(res.counts.fajrSunnat).toBe(10);
    expect(res.totalWaqt).toBe(70);
    expect(res.totalRakat).toBe(220);
  });

  it('supports 354-day Hijri year basis and disabling Witr (5 waqt, 17 rakat)', () => {
    const res = calculateSmartQazaDays({
      mode: 'quick',
      years: 1,
      months: 0,
      days: 0,
      yearBasis: 354,
      missedPercent: 100,
      includeWitr: false,
    });

    expect(res.effectiveDays).toBe(354);
    expect(res.counts.witr).toBe(0);
    expect(res.totalWaqt).toBe(354 * 5);
    expect(res.totalRakat).toBe(354 * 17);
  });

  it('supports smart age-range mode with missed percentage and sisters exemption', () => {
    const res = calculateSmartQazaDays({
      mode: 'smart',
      pubertyAge: 12,
      startRegularAge: 14, // 2 years = 730 days
      yearBasis: 365,
      missedPercent: 50,
      menstruationDaysPerMonth: 6, // 24 months * 6 = 144 exempt days
      includeWitr: true,
    });

    expect(res.rawDays).toBe(730);
    expect(res.exemptDays).toBe(144);
    // (730 - 144) * 0.5 = 293
    expect(res.effectiveDays).toBe(293);
    expect(res.totalWaqt).toBe(293 * 6);
  });

  it('computes progress percentage and hopeful ETA accurately', () => {
    const base = createDefaultQazaProfile(1000);
    const profile = {
      ...base,
      configured: true,
      includeWitr: true,
      dailyTargetWaqt: 6,
      initialCounts: {
        fajr: 100,
        dhuhr: 100,
        asr: 100,
        maghrib: 100,
        isha: 100,
        witr: 100,
      },
      remainingCounts: {
        fajr: 50,
        dhuhr: 50,
        asr: 50,
        maghrib: 50,
        isha: 50,
        witr: 50,
      },
      totalCompleted: 300,
      totalAddedAfterSetup: 0,
    };

    const refDate = new Date('2026-01-01T00:00:00Z');
    const summary = computeQazaSummary(profile, 3, refDate);

    expect(summary.totalRemainingWaqt).toBe(300);
    expect(summary.totalRemainingRakat).toBe(1000);
    expect(summary.progressPercent).toBe(50);
    expect(summary.todayGoalPercent).toBe(50);
    expect(summary.estimatedDaysRemaining).toBe(50);
    expect(summary.estimatedCompletionDate).not.toBeNull();
    expect(summary.estimatedCompletionLabelBn).toContain('২০২৬');
  });

  it('returns 100% progress and null ETA when all Qaza prayers are completed', () => {
    const profile = {
      ...createDefaultQazaProfile(1000),
      configured: true,
      initialCounts: { fajr: 10, dhuhr: 10, asr: 10, maghrib: 10, isha: 10, witr: 10 },
      remainingCounts: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0, witr: 0 },
      totalCompleted: 60,
    };

    const summary = computeQazaSummary(profile, 6);
    expect(summary.totalRemainingWaqt).toBe(0);
    expect(summary.progressPercent).toBe(100);
    expect(summary.estimatedDaysRemaining).toBe(0);
    expect(summary.estimatedCompletionDate).toBeNull();
  });

  it('formats Bangla duration and sums rakats correctly', () => {
    expect(formatDurationBn(400)).toBe('১ বছর ১ মাস');
    expect(formatDurationBn(45)).toBe('১ মাস ১৫ দিন');
    const counts = { fajr: 1, dhuhr: 1, asr: 1, maghrib: 1, isha: 1, witr: 1 };
    expect(sumWaqtCounts(counts, true)).toBe(6);
    expect(sumWaqtRakats(counts, true)).toBe(20);
    expect(sumWaqtRakats(counts, false)).toBe(17);
  });
});
