import { ChevronRight } from 'lucide-react';
import { SURAH_MAP } from '../data/surahs';
import type { GlobalLastRead } from '../db/database';
import { toBanglaDigits } from '../utils/formatters';
import { ProgressBar, Surface } from './ui';

interface LastReadSurahCardProps {
  lastRead: GlobalLastRead;
  onOpenSurah: (surahId: number, targetAyah?: number) => void;
}

export function LastReadSurahCard({
  lastRead,
  onOpenSurah,
}: LastReadSurahCardProps) {
  const surah = SURAH_MAP[lastRead.surahId];
  if (!surah) return null;

  const clampedAyah = Math.min(Math.max(lastRead.ayahNumber, 1), surah.versesCount);
  const isCompleted = clampedAyah >= surah.versesCount;
  const resumeAyah = isCompleted ? 1 : clampedAyah;
  const progressPercent = Math.min(
    100,
    Math.round((clampedAyah / surah.versesCount) * 100)
  );

  const handleOpen = () => {
    onOpenSurah(surah.id, resumeAyah);
  };

  return (
    <Surface
      variant="surface"
      onClick={handleOpen}
      ariaLabel={`${surah.nameBangla} তিলাওয়াত চালু করুন`}
      className="px-5 py-4 space-y-3.5"
    >
      {/* Top row: Calligraphic Surah glyph left + Ayah resume cue right (Quran.com editorial layout) */}
      <div className="flex items-start justify-between gap-4">
        <span
          className="font-surah-names font-surah-names-start text-[2.75rem] leading-none select-none"
          style={{ color: 'var(--text-primary)' }}
          aria-hidden="true"
        >
          {String(surah.id).padStart(3, '0')}
        </span>

        <span
          className="inline-flex items-center gap-0.5 text-sm sm:text-xs font-medium tabular-nums pt-1 shrink-0"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span>
            {isCompleted
              ? 'সম্পন্ন'
              : `আয়াত ${toBanglaDigits(clampedAyah)}`}
          </span>
          <ChevronRight className="w-4 h-4 sm:w-3.5 sm:h-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>

      {/* Bottom row: Bold Surah title + muted meaning + slim progress bar */}
      <div className="space-y-2.5">
        <div>
          <h2 className="text-[17px] sm:text-base font-semibold leading-snug">
            সূরা {toBanglaDigits(surah.id)} • {surah.nameBangla}
          </h2>
          <p className="text-[13px] sm:text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {surah.meaningBangla} • {surah.revelationPlace === 'makkah' ? 'মাক্কী' : 'মাদানী'} ({toBanglaDigits(surah.versesCount)} আয়াত)
          </p>
        </div>

        <ProgressBar value={progressPercent} />
      </div>
    </Surface>
  );
}
