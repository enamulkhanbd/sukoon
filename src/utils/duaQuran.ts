import type { DuaItem, QuranRef } from '../data/duas/types';
import { SURAH_MAP } from '../data/surahs';
import { toBanglaDigits } from './formatters';

/**
 * Quranic duas (those with `quranRef` / `quranSegments`) are read inside the
 * Surah reader so their ayahs also count as tilawat.
 */

function clampSegment(ref: QuranRef | undefined | null): QuranRef | null {
  if (!ref) return null;
  const meta = SURAH_MAP[ref.surahId];
  if (!meta) return null;
  const total = meta.versesCount;
  const start = Math.min(Math.max(Math.floor(ref.startAyah) || 1, 1), total);
  const end = Math.min(Math.max(Math.floor(ref.endAyah) || start, start), total);
  return { surahId: ref.surahId, startAyah: start, endAyah: end };
}

export function getDuaQuranSegments(
  dua?: Pick<DuaItem, 'quranRef' | 'quranSegments'> | null
): QuranRef[] {
  if (!dua) return [];
  const raw =
    dua.quranSegments && dua.quranSegments.length > 0
      ? dua.quranSegments
      : dua.quranRef
        ? [dua.quranRef]
        : [];
  return raw
    .map((seg) => clampSegment(seg))
    .filter((seg): seg is QuranRef => seg !== null);
}

export function isQuranicDua(
  dua?: Pick<DuaItem, 'quranRef' | 'quranSegments'> | null
): boolean {
  return getDuaQuranSegments(dua).length > 0;
}

export function getDuaQuranAyahSpan(
  dua?: Pick<DuaItem, 'quranRef' | 'quranSegments'> | null
): number {
  return getDuaQuranSegments(dua).reduce(
    (sum, seg) => sum + (seg.endAyah - seg.startAyah + 1),
    0
  );
}

export function formatQuranSegmentLabel(seg: QuranRef): string {
  const meta = SURAH_MAP[seg.surahId];
  if (!meta) return '';
  if (seg.startAyah === 1 && seg.endAyah === meta.versesCount) {
    return `সূরা ${meta.nameBangla}`;
  }
  const range =
    seg.startAyah === seg.endAyah
      ? toBanglaDigits(seg.startAyah)
      : `${toBanglaDigits(seg.startAyah)}–${toBanglaDigits(seg.endAyah)}`;
  return `সূরা ${meta.nameBangla} ${range}`;
}

/** e.g. "সূরা আল-বাকারা ২৮৫–২৮৬" or "সূরা আল-ইখলাস, আল-ফালাক ও আন-নাস". */
export function formatDuaQuranLabel(
  dua?: Pick<DuaItem, 'quranRef' | 'quranSegments'> | null
): string {
  const segments = getDuaQuranSegments(dua);
  if (segments.length === 0) return '';
  if (segments.length === 1) return formatQuranSegmentLabel(segments[0]);
  const names = segments.map((seg) => {
    const meta = SURAH_MAP[seg.surahId];
    const full = meta && seg.startAyah === 1 && seg.endAyah === meta.versesCount;
    const name = meta?.nameBangla ?? '';
    return full ? name : formatQuranSegmentLabel(seg).replace(/^সূরা /, '');
  });
  const head = names.slice(0, -1).join(', ');
  return `সূরা ${head} ও ${names[names.length - 1]}`;
}
