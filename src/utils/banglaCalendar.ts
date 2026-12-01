import { toBanglaDigits } from './formatters';

export const BANGLA_MONTH_NAMES = [
  'বৈশাখ',
  'জ্যৈষ্ঠ',
  'আষাঢ়',
  'শ্রাবণ',
  'ভাদ্র',
  'আশ্বিন',
  'কার্তিক',
  'অগ্রহায়ণ',
  'পৌষ',
  'মাঘ',
  'ফাল্গুন',
  'চৈত্র',
] as const;

export interface BanglaCalendarDate {
  day: number;
  monthIndex: number; // 0 = বৈশাখ ... 11 = চৈত্র
  monthNameBn: string;
  year: number;
}

function isGregorianLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Converts a Gregorian calendar Date to the official Bangladesh Revised Bangla
 * Calendar (Bangla Academy 2019 revision):
 * - Year starts on 14 April (1 Boishakh).
 * - First 6 months (Boishakh–Ashwin) have 31 days.
 * - Kartik, Agrahayan, Poush, Magh, Chaitra have 30 days.
 * - Falgun has 29 days (30 days in a Gregorian leap year).
 */
export function getBanglaCalendarDate(date: Date): BanglaCalendarDate {
  const gYear = date.getFullYear();
  const gMonth = date.getMonth(); // 0..11
  const gDay = date.getDate();

  const isBeforePohelaBoishakh = gMonth < 3 || (gMonth === 3 && gDay < 14);
  const startGregorianYear = isBeforePohelaBoishakh ? gYear - 1 : gYear;
  const banglaYear = startGregorianYear - 593;

  // Compute day offset since 14 April of startGregorianYear using UTC midnight to avoid DST skew
  const startUtc = Date.UTC(startGregorianYear, 3, 14);
  const currentUtc = Date.UTC(gYear, gMonth, gDay);
  let remainingDays = Math.max(0, Math.round((currentUtc - startUtc) / 86_400_000));

  const falgunDays = isGregorianLeapYear(startGregorianYear + 1) ? 30 : 29;
  const monthLengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, falgunDays, 30];

  let monthIndex = 0;
  for (let i = 0; i < monthLengths.length; i++) {
    if (remainingDays < monthLengths[i]) {
      monthIndex = i;
      break;
    }
    remainingDays -= monthLengths[i];
    if (i === monthLengths.length - 1) {
      monthIndex = i;
    }
  }

  return {
    day: remainingDays + 1,
    monthIndex,
    monthNameBn: BANGLA_MONTH_NAMES[monthIndex],
    year: banglaYear,
  };
}

export function formatBanglaCalendarDateBn(date: Date): string {
  const bn = getBanglaCalendarDate(date);
  return `${toBanglaDigits(bn.day)} ${bn.monthNameBn}, ${toBanglaDigits(bn.year)} বঙ্গাব্দ`;
}
