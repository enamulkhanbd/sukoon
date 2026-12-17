import { describe, expect, it } from 'vitest';
import {
  applyQazaLog,
  calculateSmartQazaDays,
  computeQazaSummary,
  createDefaultQazaProfile,
  createQazaLog,
  formatDurationBn,
  MAX_QAZA_LOG_DEVICES,
  mergeQazaLogs,
  sanitizeQazaLog,
  sumWaqtCounts,
  sumWaqtRakats,
  trackQazaChange,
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
    expect(summary.progressBarPercent).toBe(50);
    expect(summary.progressLabelBn).toBe('৫০%');
    expect(summary.todayGoalPercent).toBe(50);
    expect(summary.estimatedDaysRemaining).toBe(50);
    expect(summary.estimatedCompletionDate).not.toBeNull();
    expect(summary.estimatedCompletionLabelBn).toContain('২০২৬');
  });

  it('shows non-zero progress label and visible bar sliver for small early completions', () => {
    const base = createDefaultQazaProfile(1000);
    // 6 out of 2190 (~0.27% -> "০.৩%")
    const profileSmall = {
      ...base,
      configured: true,
      includeWitr: true,
      dailyTargetWaqt: 6,
      initialCounts: { fajr: 365, dhuhr: 365, asr: 365, maghrib: 365, isha: 365, witr: 365 },
      remainingCounts: { fajr: 364, dhuhr: 364, asr: 364, maghrib: 364, isha: 364, witr: 364 },
      totalCompleted: 6,
      totalAddedAfterSetup: 0,
    };
    const summarySmall = computeQazaSummary(profileSmall, 6);
    expect(summarySmall.totalRemainingWaqt).toBe(2184);
    expect(summarySmall.progressLabelBn).toBe('০.৩%');
    expect(summarySmall.progressBarPercent).toBe(1.5);

    // 1 out of 10000 (0.01% -> "< ০.১%")
    const profileTiny = {
      ...base,
      configured: true,
      includeWitr: false,
      dailyTargetWaqt: 5,
      initialCounts: { fajr: 2000, dhuhr: 2000, asr: 2000, maghrib: 2000, isha: 2000, witr: 0 },
      remainingCounts: { fajr: 1999, dhuhr: 2000, asr: 2000, maghrib: 2000, isha: 2000, witr: 0 },
      totalCompleted: 1,
      totalAddedAfterSetup: 0,
    };
    const summaryTiny = computeQazaSummary(profileTiny, 1);
    expect(summaryTiny.progressLabelBn).toBe('< ০.১%');
    expect(summaryTiny.progressBarPercent).toBe(1.5);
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

  it('formats Bangla duration with days and never shows 12 months', () => {
    expect(formatDurationBn(400)).toBe('১ বছর ১ মাস ৫ দিন');
    expect(formatDurationBn(45)).toBe('১ মাস ১৫ দিন');
    expect(formatDurationBn(2190)).toBe('৬ বছর');
    expect(formatDurationBn(2189)).toBe('৫ বছর ১১ মাস ২৯ দিন');
    expect(formatDurationBn(2188)).toBe('৫ বছর ১১ মাস ২৮ দিন');
    const counts = { fajr: 1, dhuhr: 1, asr: 1, maghrib: 1, isha: 1, witr: 1 };
    expect(sumWaqtCounts(counts, true)).toBe(6);
    expect(sumWaqtRakats(counts, true)).toBe(20);
    expect(sumWaqtRakats(counts, false)).toBe(17);
  });

  it('merges concurrent offline completions on the SAME waqt across two devices without loss', () => {
    const initial = {
      ...createDefaultQazaProfile(1000),
      configured: true,
      initialCounts: { fajr: 100, dhuhr: 100, asr: 100, maghrib: 100, isha: 100, witr: 100 },
      remainingCounts: { fajr: 100, dhuhr: 100, asr: 100, maghrib: 100, isha: 100, witr: 100 },
    };
    const synced = { ...initial, log: createQazaLog(initial, 1000) };

    // Device A completes 1 Fajr offline
    const devANext = {
      ...synced,
      remainingCounts: { ...synced.remainingCounts, fajr: 99 },
      totalCompleted: 1,
    };
    const devA = trackQazaChange(synced, devANext, 'complete', 'dev_a');

    // Device B ALSO completes 1 Fajr offline (same waqt!)
    const devBNext = {
      ...synced,
      remainingCounts: { ...synced.remainingCounts, fajr: 99 },
      totalCompleted: 1,
    };
    const devB = trackQazaChange(synced, devBNext, 'complete', 'dev_b');

    // Merge A & B -> both Fajr completions survive (98 remaining, 2 totalCompleted)
    const mergedLog = mergeQazaLogs(devA.log, devB.log);
    expect(mergedLog).not.toBeNull();
    expect(mergedLog!.done.fajr).toBe(2);

    const applied = applyQazaLog(synced, mergedLog!);
    expect(applied.remainingCounts.fajr).toBe(98);
    expect(applied.totalCompleted).toBe(2);

    // Idempotent: merging mergedLog with devA again stays 2 (no double-counting)
    const mergedAgain = mergeQazaLogs(mergedLog!, devA.log);
    expect(mergedAgain!.done.fajr).toBe(2);
  });

  it('preserves legacy log counts without double-counting when migrating two offline devices', () => {
    const baseProfile = {
      ...createDefaultQazaProfile(1000),
      configured: true,
      initialCounts: { fajr: 100, dhuhr: 100, asr: 100, maghrib: 100, isha: 100, witr: 100 },
      remainingCounts: { fajr: 95, dhuhr: 100, asr: 100, maghrib: 100, isha: 100, witr: 100 },
      totalCompleted: 5,
    };
    // Legacy log without `byDevice` (5 Fajr already done)
    const legacyLog = {
      ...createQazaLog({ ...baseProfile, remainingCounts: { ...baseProfile.remainingCounts, fajr: 100 }, totalCompleted: 0 }, 1000),
      done: { fajr: 5, fajrSunnat: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0, witr: 0 },
    };
    const legacyProfile = { ...baseProfile, log: legacyLog };

    const devA = trackQazaChange(
      legacyProfile,
      { ...legacyProfile, remainingCounts: { ...legacyProfile.remainingCounts, fajr: 94 }, totalCompleted: 6 },
      'complete',
      'dev_a'
    );
    const devB = trackQazaChange(
      legacyProfile,
      { ...legacyProfile, remainingCounts: { ...legacyProfile.remainingCounts, fajr: 94 }, totalCompleted: 6 },
      'complete',
      'dev_b'
    );

    const merged = mergeQazaLogs(devA.log, devB.log)!;
    // 5 legacy + 1 devA + 1 devB = 7
    expect(merged.done.fajr).toBe(7);
    expect(applyQazaLog(legacyProfile, merged).remainingCounts.fajr).toBe(93);
  });

  it('caps byDevice entries strictly at MAX_QAZA_LOG_DEVICES by folding overflow into legacy', () => {
    const byDevice: Record<string, { added: Record<string, number>; done: Record<string, number>; undone: Record<string, number> }> = {};
    for (let i = 0; i < MAX_QAZA_LOG_DEVICES + 5; i++) {
      byDevice[`dev_${i}`] = { added: {}, done: { fajr: 1 }, undone: {} };
    }
    const sanitized = sanitizeQazaLog({
      epoch: 1000,
      base: { fajr: 100 },
      baseCompleted: 0,
      baseAdded: 0,
      added: {},
      done: {},
      undone: {},
      byDevice,
    })!;
    expect(Object.keys(sanitized.byDevice!).length).toBeLessThanOrEqual(MAX_QAZA_LOG_DEVICES);
    expect(sanitized.done.fajr).toBe(MAX_QAZA_LOG_DEVICES + 5);
  });
});
