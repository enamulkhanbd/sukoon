import { describe, expect, it } from 'vitest';
import { DEFAULT_FASTING_LOCATION } from '../fasting';
import {
  computeDailyWaqtTimes,
  DUHA_END_BEFORE_DHUHR_MINUTES,
  FORBIDDEN_SUNRISE_MINUTES,
  FORBIDDEN_SUNSET_MINUTES,
  FORBIDDEN_ZAWAL_MINUTES,
  formatReadingDurationBn,
  getActiveForbiddenPrayerWindow,
  getApproachingForbiddenPrayerWindow,
  getDailyForbiddenPrayerWindows,
  getDailyNaflPrayerWindows,
  getIslamicDayKeyForInstant,
  getIslamicWeekdayForInstant,
  getNextForbiddenPrayerWindow,
  ISHRAQ_START_AFTER_SUNRISE_MINUTES,
  JUMMAH_SURAH_ID,
  resolveContextualNaflPrayerWindow,
  resolveAsrMadhab,
  resolvePrayerCardState,
  resolveIslamicDayContext,
} from '../islamicTime';

describe('islamicTime — Maghrib-to-Maghrib Islamic Day & Waqt Surah Suggestions', () => {
  // 2026-11-19 is a Thursday; 2026-11-20 is a Friday
  const thursdayNoon = new Date(2026, 10, 19, 12, 0, 0, 0);
  const fridayNoon = new Date(2026, 10, 20, 12, 0, 0, 0);

  it('computes ordered 5 waqt times for Dhaka', () => {
    const waqts = computeDailyWaqtTimes(
      thursdayNoon,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
    expect(waqts.fajr.getTime()).toBeLessThan(waqts.sunrise.getTime());
    expect(waqts.sunrise.getTime()).toBeLessThan(waqts.dhuhr.getTime());
    expect(waqts.dhuhr.getTime()).toBeLessThan(waqts.asr.getTime());
    expect(waqts.asr.getTime()).toBeLessThan(waqts.maghrib.getTime());
    expect(waqts.maghrib.getTime()).toBeLessThan(waqts.isha.getTime());
  });

  it('activates Jummah (Surah Al-Kahf) strictly from Thursday Maghrib to Friday Maghrib', () => {
    const thuWaqts = computeDailyWaqtTimes(
      thursdayNoon,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
    const friWaqts = computeDailyWaqtTimes(
      fridayNoon,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );

    expect(JUMMAH_SURAH_ID).toBe(18);

    // 1 minute before Thursday Maghrib -> still Thursday (not Jummah)
    const beforeThuMaghrib = new Date(thuWaqts.maghrib.getTime() - 60_000);
    const ctxBeforeThu = resolveIslamicDayContext(
      beforeThuMaghrib,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
    expect(ctxBeforeThu.isJummah).toBe(false);
    expect(ctxBeforeThu.islamicWeekday).toBe(4);
    expect(ctxBeforeThu.islamicDayKey).toBe('2026-11-19');

    // 1 minute after Thursday Maghrib -> Islamic Friday starts (Jummah ON!)
    const afterThuMaghrib = new Date(thuWaqts.maghrib.getTime() + 60_000);
    const ctxAfterThu = resolveIslamicDayContext(
      afterThuMaghrib,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
    expect(ctxAfterThu.isJummah).toBe(true);
    expect(ctxAfterThu.isAfterMaghrib).toBe(true);
    expect(ctxAfterThu.islamicWeekday).toBe(5);
    expect(ctxAfterThu.islamicDayKey).toBe('2026-11-20');

    // 1 minute before Friday Maghrib -> still Jummah
    const beforeFriMaghrib = new Date(friWaqts.maghrib.getTime() - 60_000);
    const ctxBeforeFri = resolveIslamicDayContext(
      beforeFriMaghrib,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
    expect(ctxBeforeFri.isJummah).toBe(true);
    expect(ctxBeforeFri.islamicDayKey).toBe('2026-11-20');

    // 1 minute after Friday Maghrib -> Islamic Saturday starts (Jummah OFF + routine day key flips!)
    const afterFriMaghrib = new Date(friWaqts.maghrib.getTime() + 60_000);
    const ctxAfterFri = resolveIslamicDayContext(
      afterFriMaghrib,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
    expect(ctxAfterFri.isJummah).toBe(false);
    expect(ctxAfterFri.islamicWeekday).toBe(6);
    expect(ctxAfterFri.islamicDayKey).toBe('2026-11-21');
  });

  it('suggests the right Surah across all 5 waqts and pre-Fajr night', () => {
    const waqts = computeDailyWaqtTimes(
      thursdayNoon,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );

    const preFajr = new Date(waqts.fajr.getTime() - 10 * 60_000);
    const afterFajr = new Date(waqts.fajr.getTime() + 10 * 60_000);
    const afterDhuhr = new Date(waqts.dhuhr.getTime() + 10 * 60_000);
    const afterAsr = new Date(waqts.asr.getTime() + 10 * 60_000);
    const afterMaghrib = new Date(waqts.maghrib.getTime() + 10 * 60_000);
    const afterIsha = new Date(waqts.isha.getTime() + 10 * 60_000);

    expect(
      resolveIslamicDayContext(preFajr, DEFAULT_FASTING_LOCATION).waqtSuggestion
        .surahId
    ).toBe(67); // Al-Mulk
    expect(
      resolveIslamicDayContext(afterFajr, DEFAULT_FASTING_LOCATION)
        .waqtSuggestion.surahId
    ).toBe(36); // Yasin
    expect(
      resolveIslamicDayContext(afterDhuhr, DEFAULT_FASTING_LOCATION)
        .waqtSuggestion.surahId
    ).toBe(48); // Al-Fath
    expect(
      resolveIslamicDayContext(afterAsr, DEFAULT_FASTING_LOCATION)
        .waqtSuggestion.surahId
    ).toBe(78); // An-Naba
    expect(
      resolveIslamicDayContext(afterMaghrib, DEFAULT_FASTING_LOCATION)
        .waqtSuggestion.surahId
    ).toBe(56); // Al-Waqiah
    expect(
      resolveIslamicDayContext(afterIsha, DEFAULT_FASTING_LOCATION)
        .waqtSuggestion.surahId
    ).toBe(67); // Al-Mulk
  });

  it('rolls Islamic day key at Maghrib for daily routine resets', () => {
    const waqts = computeDailyWaqtTimes(
      thursdayNoon,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
    const keyBefore = getIslamicDayKeyForInstant(
      new Date(waqts.maghrib.getTime() - 1000),
      DEFAULT_FASTING_LOCATION
    );
    const keyAt = getIslamicDayKeyForInstant(
      new Date(waqts.maghrib.getTime() + 1000),
      DEFAULT_FASTING_LOCATION
    );
    expect(keyBefore).toBe('2026-11-19');
    expect(keyAt).toBe('2026-11-20');
  });

  it('formats Bangla reading durations cleanly', () => {
    expect(formatReadingDurationBn(0)).toBe('০ মি.');
    expect(formatReadingDurationBn(30)).toBe('<১ মি.');
    expect(formatReadingDurationBn(900)).toBe('১৫ মি.');
    expect(formatReadingDurationBn(3600)).toBe('১ ঘ.');
    expect(formatReadingDurationBn(4500)).toBe('১ ঘ. ১৫ মি.');
  });

  it('computes the 3 Bangladesh standard forbidden prayer windows', () => {
    const waqts = computeDailyWaqtTimes(
      thursdayNoon,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
    const windows = getDailyForbiddenPrayerWindows(
      waqts,
      '12h',
      DEFAULT_FASTING_LOCATION.timeZone
    );
    expect(windows.map((w) => w.id)).toEqual(['sunrise', 'zawal', 'sunset']);

    const [sunrise, zawal, sunset] = windows;
    expect(sunrise.start.getTime()).toBe(waqts.sunrise.getTime());
    expect(sunrise.end.getTime() - sunrise.start.getTime()).toBe(
      FORBIDDEN_SUNRISE_MINUTES * 60_000
    );

    expect(zawal.end.getTime()).toBe(waqts.dhuhr.getTime());
    expect(zawal.end.getTime() - zawal.start.getTime()).toBe(
      FORBIDDEN_ZAWAL_MINUTES * 60_000
    );

    expect(sunset.end.getTime()).toBe(waqts.maghrib.getTime());
    expect(sunset.end.getTime() - sunset.start.getTime()).toBe(
      FORBIDDEN_SUNSET_MINUTES * 60_000
    );
  });

  it('activates forbidden prayer notice strictly inside [start, end) and hides outside', () => {
    const waqts = computeDailyWaqtTimes(
      thursdayNoon,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
    const tz = DEFAULT_FASTING_LOCATION.timeZone;

    // 1. Sunrise: [sunrise, sunrise + 15m)
    expect(
      getActiveForbiddenPrayerWindow(
        new Date(waqts.sunrise.getTime() - 1000),
        waqts,
        '12h',
        tz
      )
    ).toBeNull();
    const atSunrise = getActiveForbiddenPrayerWindow(
      waqts.sunrise,
      waqts,
      '12h',
      tz
    );
    expect(atSunrise?.window.id).toBe('sunrise');
    expect(atSunrise?.remainingFormattedBn).toBe('১৫:০০');
    expect(
      getActiveForbiddenPrayerWindow(
        new Date(waqts.sunrise.getTime() + FORBIDDEN_SUNRISE_MINUTES * 60_000),
        waqts,
        '12h',
        tz
      )
    ).toBeNull();

    // 2. Zawal: [dhuhr - 6m, dhuhr)
    const zawalStart = new Date(
      waqts.dhuhr.getTime() - FORBIDDEN_ZAWAL_MINUTES * 60_000
    );
    expect(
      getActiveForbiddenPrayerWindow(
        new Date(zawalStart.getTime() - 1000),
        waqts,
        '12h',
        tz
      )
    ).toBeNull();
    const midZawal = getActiveForbiddenPrayerWindow(
      new Date(waqts.dhuhr.getTime() - 3 * 60_000),
      waqts,
      '12h',
      tz
    );
    expect(midZawal?.window.id).toBe('zawal');
    expect(midZawal?.remainingFormattedBn).toBe('০৩:০০');
    expect(midZawal?.progressPercent).toBe(50);
    expect(
      getActiveForbiddenPrayerWindow(waqts.dhuhr, waqts, '12h', tz)
    ).toBeNull();

    // 3. Sunset: [maghrib - 15m, maghrib)
    const sunsetStart = new Date(
      waqts.maghrib.getTime() - FORBIDDEN_SUNSET_MINUTES * 60_000
    );
    expect(
      getActiveForbiddenPrayerWindow(
        new Date(sunsetStart.getTime() - 1000),
        waqts,
        '12h',
        tz
      )
    ).toBeNull();
    const nearMaghrib = getActiveForbiddenPrayerWindow(
      new Date(waqts.maghrib.getTime() - 90_000),
      waqts,
      '12h',
      tz
    );
    expect(nearMaghrib?.window.id).toBe('sunset');
    expect(nearMaghrib?.remainingFormattedBn).toBe('০১:৩০');
    expect(
      getActiveForbiddenPrayerWindow(waqts.maghrib, waqts, '12h', tz)
    ).toBeNull();
  });

  it('schedules nextTransitionAt for upcoming forbidden window start and end', () => {
    const waqts = computeDailyWaqtTimes(
      thursdayNoon,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
    const zawalStart = new Date(
      waqts.dhuhr.getTime() - FORBIDDEN_ZAWAL_MINUTES * 60_000
    );
    const tenMinBeforeZawal = new Date(zawalStart.getTime() - 10 * 60_000);
    const ctxBeforeZawal = resolveIslamicDayContext(
      tenMinBeforeZawal,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
    expect(ctxBeforeZawal.nextTransitionAt.getTime()).toBe(
      zawalStart.getTime()
    );

    const fiveMinAfterSunrise = new Date(waqts.sunrise.getTime() + 5 * 60_000);
    const ctxDuringSunrise = resolveIslamicDayContext(
      fiveMinAfterSunrise,
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
    expect(ctxDuringSunrise.nextTransitionAt.getTime()).toBe(
      waqts.sunrise.getTime() + FORBIDDEN_SUNRISE_MINUTES * 60_000
    );
  });
});

describe('islamicTime — Prayer Times card state', () => {
  const day = (d: number) =>
    computeDailyWaqtTimes(
      new Date(2026, 10, d, 12, 0, 0, 0),
      DEFAULT_FASTING_LOCATION,
      'karachi'
    );
  const yesterday = day(18);
  const today = day(19);
  const tomorrow = day(20);
  const at = (base: Date, offsetMs: number) => new Date(base.getTime() + offsetMs);
  const state = (now: Date) =>
    resolvePrayerCardState(now, yesterday, today, tomorrow, '24h', 'Asia/Dhaka');

  it('shows yesterday Isha counting down to today Fajr before dawn', () => {
    const s = state(at(today.fajr, -60_000));
    expect(s.current?.id).toBe('isha');
    expect(s.current?.start.getTime()).toBe(yesterday.isha.getTime());
    expect(s.next.id).toBe('fajr');
    expect(s.countdownTarget.getTime()).toBe(today.fajr.getTime());
    expect(s.remainingMs).toBe(60_000);
  });

  it('ends Fajr at sunrise, then shows a gap until Dhuhr', () => {
    const fajr = state(at(today.fajr, 1_000));
    expect(fajr.current?.id).toBe('fajr');
    expect(fajr.countdownTarget.getTime()).toBe(today.sunrise.getTime());
    expect(fajr.countdownCaptionBn).toBe('সূর্যোদয় পর্যন্ত');

    const gap = state(at(today.sunrise, 1_000));
    expect(gap.current).toBeNull();
    expect(gap.next.id).toBe('dhuhr');
    expect(gap.countdownTarget.getTime()).toBe(today.dhuhr.getTime());
  });

  it('resolves Dhuhr, Asr, Maghrib, Isha windows with inclusive starts', () => {
    expect(state(today.dhuhr).current?.id).toBe('dhuhr');
    expect(state(today.dhuhr).countdownTarget.getTime()).toBe(today.asr.getTime());
    expect(state(today.asr).current?.id).toBe('asr');
    expect(state(today.maghrib).current?.id).toBe('maghrib');
    const isha = state(today.isha);
    expect(isha.current?.id).toBe('isha');
    expect(isha.countdownTarget.getTime()).toBe(tomorrow.fajr.getTime());
    expect(isha.next.id).toBe('fajr');
  });

  it('reports the active forbidden window with remaining time and progress', () => {
    const sunriseStart = today.sunrise;
    const info = getNextForbiddenPrayerWindow(
      at(sunriseStart, 5 * 60_000),
      today,
      tomorrow,
      '24h',
      'Asia/Dhaka'
    );
    expect(info?.isActive).toBe(true);
    expect(info?.window.id).toBe('sunrise');
    expect(info?.remainingMs).toBe((FORBIDDEN_SUNRISE_MINUTES - 5) * 60_000);
    expect(info?.progressPercent).toBe(
      Math.round((5 / FORBIDDEN_SUNRISE_MINUTES) * 100)
    );
    expect(info?.isTomorrow).toBe(false);
  });

  it('counts down to the next upcoming forbidden window and rolls over to tomorrow', () => {
    const beforeZawal = getNextForbiddenPrayerWindow(
      at(today.sunrise, 30 * 60_000),
      today,
      tomorrow,
      '24h',
      'Asia/Dhaka'
    );
    expect(beforeZawal?.isActive).toBe(false);
    expect(beforeZawal?.window.id).toBe('zawal');
    expect(beforeZawal?.remainingMs).toBe(
      beforeZawal!.window.start.getTime() - (today.sunrise.getTime() + 30 * 60_000)
    );

    const afterSunset = getNextForbiddenPrayerWindow(
      at(today.maghrib, 60_000),
      today,
      tomorrow,
      '24h',
      'Asia/Dhaka'
    );
    expect(afterSunset?.isActive).toBe(false);
    expect(afterSunset?.isTomorrow).toBe(true);
    expect(afterSunset?.window.id).toBe('sunrise');
    expect(afterSunset?.window.start.getTime()).toBe(tomorrow.sunrise.getTime());

    const exactEnd = getNextForbiddenPrayerWindow(
      at(today.sunrise, FORBIDDEN_SUNRISE_MINUTES * 60_000),
      today,
      tomorrow,
      '24h',
      'Asia/Dhaka'
    );
    expect(exactEnd?.isActive).toBe(false);
    expect(exactEnd?.window.id).toBe('zawal');
  });

  it('resolves the Islamic weekday across Maghrib (Thursday evening is Friday)', () => {
    // 2026-11-19 is Thursday
    expect(
      getIslamicWeekdayForInstant(at(today.maghrib, -60_000), DEFAULT_FASTING_LOCATION)
    ).toBe(4);
    expect(
      getIslamicWeekdayForInstant(at(today.maghrib, 60_000), DEFAULT_FASTING_LOCATION)
    ).toBe(5);
  });

  it('resolves contextual Nafl prayer windows for Ishraq/Chasht, Awwabin, and Tahajjud', () => {
    // Fajr -> null
    expect(
      resolveContextualNaflPrayerWindow(
        at(today.fajr, 15 * 60_000),
        yesterday,
        today,
        tomorrow,
        '12h',
        'Asia/Dhaka'
      )
    ).toBeNull();

    // Forbidden sunrise window -> null
    expect(
      resolveContextualNaflPrayerWindow(
        at(today.sunrise, 5 * 60_000),
        yesterday,
        today,
        tomorrow,
        '12h',
        'Asia/Dhaka'
      )
    ).toBeNull();

    // Morning gap after sunrise makruh -> Ishraq/Chasht
    const ishraq = resolveContextualNaflPrayerWindow(
      at(today.sunrise, 45 * 60_000),
      yesterday,
      today,
      tomorrow,
      '12h',
      'Asia/Dhaka'
    );
    expect(ishraq?.id).toBe('ishraq_chasht');
    expect(ishraq?.labelBn).toBe('নফল • ইশরাক/চাশত');
    expect(ishraq?.start.getTime()).toBe(
      today.sunrise.getTime() + ISHRAQ_START_AFTER_SUNRISE_MINUTES * 60_000
    );
    expect(ishraq?.end.getTime()).toBe(
      today.dhuhr.getTime() - DUHA_END_BEFORE_DHUHR_MINUTES * 60_000
    );
    expect(ishraq?.isActive).toBe(true);

    // Forbidden zawal -> null
    expect(
      resolveContextualNaflPrayerWindow(
        at(today.dhuhr, -2 * 60_000),
        yesterday,
        today,
        tomorrow,
        '12h',
        'Asia/Dhaka'
      )
    ).toBeNull();

    // Dhuhr & Asr -> null
    expect(
      resolveContextualNaflPrayerWindow(
        at(today.dhuhr, 30 * 60_000),
        yesterday,
        today,
        tomorrow,
        '12h',
        'Asia/Dhaka'
      )
    ).toBeNull();
    expect(
      resolveContextualNaflPrayerWindow(
        at(today.asr, 30 * 60_000),
        yesterday,
        today,
        tomorrow,
        '12h',
        'Asia/Dhaka'
      )
    ).toBeNull();

    // Forbidden sunset -> null
    expect(
      resolveContextualNaflPrayerWindow(
        at(today.maghrib, -5 * 60_000),
        yesterday,
        today,
        tomorrow,
        '12h',
        'Asia/Dhaka'
      )
    ).toBeNull();

    // Maghrib waqt -> Awwabin
    const awwabin = resolveContextualNaflPrayerWindow(
      at(today.maghrib, 10 * 60_000),
      yesterday,
      today,
      tomorrow,
      '12h',
      'Asia/Dhaka'
    );
    expect(awwabin?.id).toBe('awwabin');
    expect(awwabin?.labelBn).toBe('নফল • আওয়াবীন');
    expect(awwabin?.start.getTime()).toBe(today.maghrib.getTime());
    expect(awwabin?.end.getTime()).toBe(today.isha.getTime());
    expect(awwabin?.isActive).toBe(true);

    // Isha waqt before midnight -> Tahajjud (last third of today.maghrib -> tomorrow.fajr)
    const expectedTonightStart =
      today.maghrib.getTime() +
      Math.round(((tomorrow.fajr.getTime() - today.maghrib.getTime()) * 2) / 3);
    const tahajjudEvening = resolveContextualNaflPrayerWindow(
      at(today.isha, 30 * 60_000),
      yesterday,
      today,
      tomorrow,
      '12h',
      'Asia/Dhaka'
    );
    expect(tahajjudEvening?.id).toBe('tahajjud');
    expect(tahajjudEvening?.labelBn).toBe('নফল • তাহাজ্জুদ');
    expect(tahajjudEvening?.start.getTime()).toBe(expectedTonightStart);
    expect(tahajjudEvening?.end.getTime()).toBe(tomorrow.fajr.getTime());
    expect(tahajjudEvening?.isActive).toBe(false);

    // Isha waqt after midnight inside last third -> Tahajjud active (yesterday.maghrib -> today.fajr)
    const expectedPrevNightStart =
      yesterday.maghrib.getTime() +
      Math.round(((today.fajr.getTime() - yesterday.maghrib.getTime()) * 2) / 3);
    const tahajjudPreFajr = resolveContextualNaflPrayerWindow(
      at(today.fajr, -30 * 60_000),
      yesterday,
      today,
      tomorrow,
      '12h',
      'Asia/Dhaka'
    );
    expect(tahajjudPreFajr?.id).toBe('tahajjud');
    expect(tahajjudPreFajr?.start.getTime()).toBe(expectedPrevNightStart);
    expect(tahajjudPreFajr?.end.getTime()).toBe(today.fajr.getTime());
    expect(tahajjudPreFajr?.isActive).toBe(true);
  });

  it('detects approaching forbidden prayer windows within 15 minutes and returns null outside or during', () => {
    // 25 minutes before sunset makruh starts -> null
    const sunsetMakruhStart = at(today.maghrib, -FORBIDDEN_SUNSET_MINUTES * 60_000);
    expect(
      getApproachingForbiddenPrayerWindow(
        at(sunsetMakruhStart, -25 * 60_000),
        today,
        '12h',
        'Asia/Dhaka'
      )
    ).toBeNull();

    // 10 minutes before sunset makruh starts -> approaching sunset
    const approachingSunset = getApproachingForbiddenPrayerWindow(
      at(sunsetMakruhStart, -10 * 60_000),
      today,
      '12h',
      'Asia/Dhaka'
    );
    expect(approachingSunset?.window.id).toBe('sunset');
    expect(approachingSunset?.remainingMinutes).toBe(10);

    // Already inside sunset makruh -> null
    expect(
      getApproachingForbiddenPrayerWindow(
        at(sunsetMakruhStart, 2 * 60_000),
        today,
        '12h',
        'Asia/Dhaka'
      )
    ).toBeNull();
  });

  it('returns all 3 daily Nafl prayer windows for the expanded timetable', () => {
    const windows = getDailyNaflPrayerWindows(
      at(today.maghrib, 15 * 60_000),
      yesterday,
      today,
      tomorrow,
      '12h',
      'Asia/Dhaka'
    );
    expect(windows.map((w) => w.id)).toEqual([
      'ishraq_chasht',
      'awwabin',
      'tahajjud',
    ]);
    expect(windows[0].isActive).toBe(false);
    expect(windows[1].isActive).toBe(true);
    expect(windows[2].isActive).toBe(false);
  });
});

describe('Asr madhab preference', () => {
  const day = new Date(2026, 10, 19, 12, 0, 0, 0);

  it('auto keeps Hanafi for Karachi and Shafi for other methods', () => {
    expect(resolveAsrMadhab('karachi')).toBe('hanafi');
    expect(resolveAsrMadhab('mwl')).toBe('shafi');
    expect(resolveAsrMadhab('mwl', 'auto')).toBe('shafi');
  });

  it('an explicit choice wins over the calculation method', () => {
    expect(resolveAsrMadhab('mwl', 'hanafi')).toBe('hanafi');
    expect(resolveAsrMadhab('karachi', 'shafi')).toBe('shafi');
  });

  it('Hanafi Asr is later than Shafi Asr and only Asr changes', () => {
    const loc = DEFAULT_FASTING_LOCATION;
    const shafi = computeDailyWaqtTimes(day, loc, 'mwl', 'shafi');
    const hanafi = computeDailyWaqtTimes(day, loc, 'mwl', 'hanafi');
    expect(hanafi.asr.getTime()).toBeGreaterThan(shafi.asr.getTime());
    expect(hanafi.fajr.getTime()).toBe(shafi.fajr.getTime());
    expect(hanafi.maghrib.getTime()).toBe(shafi.maghrib.getTime());
    // default argument preserves previous behaviour
    expect(computeDailyWaqtTimes(day, loc, 'karachi').asr.getTime()).toBe(
      computeDailyWaqtTimes(day, loc, 'karachi', 'hanafi').asr.getTime()
    );
  });
});
