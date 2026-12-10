import { describe, expect, it } from 'vitest';
import { DUA_MAP, DUAS } from '../../data/duas';
import { SURAH_MAP } from '../../data/surahs';
import {
  formatDuaQuranLabel,
  formatQuranSegmentLabel,
  getDuaQuranAyahSpan,
  getDuaQuranSegments,
  isQuranicDua,
} from '../duaQuran';

describe('duaQuran helpers', () => {
  it('resolves single-surah and multi-surah (Three Quls) segments and spans', () => {
    const baqarahLast2 = DUA_MAP['ch3-baqarah-last-2'];
    expect(isQuranicDua(baqarahLast2)).toBe(true);
    expect(getDuaQuranSegments(baqarahLast2)).toEqual([
      { surahId: 2, startAyah: 285, endAyah: 286 },
    ]);
    expect(getDuaQuranAyahSpan(baqarahLast2)).toBe(2);
    expect(formatDuaQuranLabel(baqarahLast2)).toBe('সূরা আল-বাকারা ২৮৫–২৮৬');

    const threeQuls = DUA_MAP['ch1-three-quls'];
    expect(isQuranicDua(threeQuls)).toBe(true);
    expect(getDuaQuranSegments(threeQuls)).toEqual([
      { surahId: 112, startAyah: 1, endAyah: 4 },
      { surahId: 113, startAyah: 1, endAyah: 5 },
      { surahId: 114, startAyah: 1, endAyah: 6 },
    ]);
    expect(getDuaQuranAyahSpan(threeQuls)).toBe(15);
    expect(formatDuaQuranLabel(threeQuls)).toContain('আল-ইখলাস');
    expect(formatDuaQuranLabel(threeQuls)).toContain('আল-ফালাক');
    expect(formatDuaQuranLabel(threeQuls)).toContain('আন-নাস');
  });

  it('returns empty/false for non-Quranic duas and clamps/drops invalid refs', () => {
    const normalDua = DUA_MAP['ch3-bismika-allahumma'];
    expect(isQuranicDua(normalDua)).toBe(false);
    expect(getDuaQuranSegments(normalDua)).toEqual([]);
    expect(getDuaQuranAyahSpan(normalDua)).toBe(0);
    expect(formatDuaQuranLabel(normalDua)).toBe('');

    // Invalid surahId is dropped; out-of-range ayahs are clamped
    expect(
      getDuaQuranSegments({
        quranRef: { surahId: 999, startAyah: 1, endAyah: 5 },
      })
    ).toEqual([]);
    expect(
      getDuaQuranSegments({
        quranRef: { surahId: 112, startAyah: 0, endAyah: 99 },
      })
    ).toEqual([{ surahId: 112, startAyah: 1, endAyah: 4 }]);
    expect(
      formatQuranSegmentLabel({ surahId: 2, startAyah: 255, endAyah: 255 })
    ).toBe('সূরা আল-বাকারা ২৫৫');
  });

  it('verifies every built-in Quranic dua resolves to valid surah & ayah bounds', () => {
    const quranicDuas = DUAS.filter((d) => d.quranRef || d.quranSegments);
    expect(quranicDuas.length).toBeGreaterThanOrEqual(26);
    for (const dua of quranicDuas) {
      const segments = getDuaQuranSegments(dua);
      expect(segments.length, `dua ${dua.id}`).toBeGreaterThan(0);
      for (const seg of segments) {
        const meta = SURAH_MAP[seg.surahId];
        expect(meta, `surah ${seg.surahId} for ${dua.id}`).toBeDefined();
        expect(seg.startAyah).toBeGreaterThanOrEqual(1);
        expect(seg.endAyah).toBeLessThanOrEqual(meta.versesCount);
        expect(seg.startAyah).toBeLessThanOrEqual(seg.endAyah);
      }
    }
  });
});
