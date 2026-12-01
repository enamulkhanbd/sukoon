import { describe, expect, it } from 'vitest';
import {
  formatBanglaCalendarDateBn,
  getBanglaCalendarDate,
} from '../banglaCalendar';

describe('Bangladesh Revised Bangla Calendar (2019)', () => {
  it('maps 14 April to 1 Boishakh (Pohela Boishakh)', () => {
    const d = getBanglaCalendarDate(new Date(2026, 3, 14));
    expect(d).toEqual({
      day: 1,
      monthIndex: 0,
      monthNameBn: 'বৈশাখ',
      year: 1433,
    });
  });

  it('maps 13 April to 30 Chaitra of the previous Bangla year', () => {
    const d = getBanglaCalendarDate(new Date(2026, 3, 13));
    expect(d).toEqual({
      day: 30,
      monthIndex: 11,
      monthNameBn: 'চৈত্র',
      year: 1432,
    });
  });

  it('aligns 21 February with 8 Falgun and 26 March with 12 Chaitra', () => {
    const feb21 = getBanglaCalendarDate(new Date(2026, 1, 21));
    expect(feb21.day).toBe(8);
    expect(feb21.monthNameBn).toBe('ফাল্গুন');

    const mar26 = getBanglaCalendarDate(new Date(2026, 2, 26));
    expect(mar26.day).toBe(12);
    expect(mar26.monthNameBn).toBe('চৈত্র');
  });

  it('gives Falgun 30 days in a Gregorian leap year (2024)', () => {
    const mar14Leap = getBanglaCalendarDate(new Date(2024, 2, 14));
    expect(mar14Leap.day).toBe(30);
    expect(mar14Leap.monthNameBn).toBe('ফাল্গুন');
    expect(mar14Leap.year).toBe(1430);
  });

  it('formats 1 December 2026 in Bangla digits', () => {
    expect(formatBanglaCalendarDateBn(new Date(2026, 11, 1))).toBe(
      '১৬ অগ্রহায়ণ, ১৪৩৩ বঙ্গাব্দ'
    );
  });
});
