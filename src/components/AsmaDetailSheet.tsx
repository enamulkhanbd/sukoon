import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Sparkles,
} from 'lucide-react';
import { ASMA_UL_HUSNA, type AsmaName } from '../data/asmaUlHusna';
import { recordDhikirDelta } from '../db/database';
import { normalizeIndoPakText, toBanglaDigits } from '../utils/formatters';
import { TasbihCounterSheet } from './TasbihCounterSheet';
import { useToast } from './ToastProvider';
import {
  Badge,
  BottomSheet,
  Button,
  Callout,
  Chip,
  Divider,
  IconButton,
  PillButton,
} from './ui';

const DHIKIR_TARGETS = [33, 99, 100] as const;

interface AsmaDetailSheetProps {
  name: AsmaName | null;
  onClose: () => void;
  onSelectName: (name: AsmaName) => void;
  bookmarkedIds: string[];
  memorizedIds: string[];
  onToggleBookmark: (id: string) => void | Promise<void>;
  onToggleMemorized: (id: string) => void | Promise<void>;
  onOpenSurah: (surahId: number, ayah: number) => void;
  /** Optional CTA to jump to the full 99 Names page (used when opened from Home or Global Search). */
  onOpenAllNames?: () => void;
  onDhikirOpenChange?: (open: boolean) => void;
}

export function AsmaDetailSheet({
  name,
  onClose,
  onSelectName,
  bookmarkedIds,
  memorizedIds,
  onToggleBookmark,
  onToggleMemorized,
  onOpenSurah,
  onOpenAllNames,
  onDhikirOpenChange,
}: AsmaDetailSheetProps) {
  const toast = useToast();
  const lastRenderedNameRef = useRef<AsmaName | null>(null);
  if (name) {
    lastRenderedNameRef.current = name;
  }

  const [copied, setCopied] = useState(false);
  const [dhikirTargetCount, setDhikirTargetCount] = useState<number>(33);
  const [dhikirName, setDhikirName] = useState<AsmaName | null>(null);
  const [dhikirCount, setDhikirCount] = useState(0);
  const dhikirCountRef = useRef(0);

  useEffect(() => {
    if (name) {
      setDhikirName(null);
      setCopied(false);
    }
  }, [name]);

  useEffect(() => {
    onDhikirOpenChange?.(Boolean(dhikirName));
  }, [dhikirName, onDhikirOpenChange]);

  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);
  const memorizedSet = useMemo(() => new Set(memorizedIds), [memorizedIds]);

  const displayName = name ?? lastRenderedNameRef.current;
  const selectedIndex = displayName
    ? ASMA_UL_HUSNA.findIndex((n) => n.id === displayName.id)
    : -1;
  const prevName = selectedIndex > 0 ? ASMA_UL_HUSNA[selectedIndex - 1] : null;
  const nextName =
    selectedIndex >= 0 && selectedIndex < ASMA_UL_HUSNA.length - 1
      ? ASMA_UL_HUSNA[selectedIndex + 1]
      : null;

  const isSelectedSaved = displayName ? bookmarkedSet.has(displayName.id) : false;
  const isSelectedMemorized = displayName ? memorizedSet.has(displayName.id) : false;

  const handleCopy = async (item: AsmaName) => {
    const lines = [
      `${toBanglaDigits(item.order)}. ${item.arabic} (${item.transliterationBn})`,
      `অর্থ: ${item.meaningBn}`,
      item.explanationBn,
      item.quranRef ? `সূত্র: ${item.quranRef.labelBn}` : '',
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      toast.success('নাম ও বিবরণ কপি করা হয়েছে');
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.warning('কপি করা যায়নি');
    }
  };

  const handleOpenDhikir = (item: AsmaName) => {
    onClose();
    dhikirCountRef.current = 0;
    setDhikirCount(0);
    setDhikirName(item);
  };

  const handleDhikirIncrement = () => {
    if (!dhikirName) return;
    const next = dhikirCountRef.current + 1;
    dhikirCountRef.current = next;
    setDhikirCount(next);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(next === dhikirTargetCount ? [20, 40, 20] : 12);
    }
    void recordDhikirDelta({ duaId: dhikirName.id, delta: 1 });
  };

  const handleDhikirDecrement = () => {
    if (!dhikirName || dhikirCountRef.current <= 0) return;
    const next = dhikirCountRef.current - 1;
    dhikirCountRef.current = next;
    setDhikirCount(next);
    void recordDhikirDelta({ duaId: dhikirName.id, delta: -1 });
  };

  const handleDhikirReset = () => {
    dhikirCountRef.current = 0;
    setDhikirCount(0);
  };

  return (
    <>
      <BottomSheet
        open={Boolean(name)}
        onClose={onClose}
        title={displayName ? displayName.transliterationBn : ''}
        subtitle={
          displayName
            ? `নাম ${toBanglaDigits(displayName.order)} / ৯৯ • ${displayName.meaningBn}`
            : undefined
        }
        icon={<Sparkles className="w-4 h-4" />}
        footer={
          displayName ? (
            <>
              <Button
                variant="subtle"
                size="md"
                shape="compact"
                disabled={!prevName}
                onClick={() => prevName && onSelectName(prevName)}
                className="flex-1"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>পূর্ববর্তী</span>
              </Button>
              <Button
                variant="subtle"
                size="md"
                shape="compact"
                disabled={!nextName}
                onClick={() => nextName && onSelectName(nextName)}
                className="flex-1"
              >
                <span>পরবর্তী</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </>
          ) : undefined
        }
      >
        {displayName && (
          <div className="space-y-5">
            {/* Calligraphic Hero */}
            <div className="text-center py-2 space-y-2">
              <div className="flex items-center justify-center gap-2">
                <Badge variant="accent">
                  নাম {toBanglaDigits(displayName.order)} / ৯৯
                </Badge>
                {isSelectedMemorized && (
                  <Badge variant="gold">
                    <Check className="w-3 h-3 stroke-[2.8]" />
                    মুখস্থ
                  </Badge>
                )}
              </div>

              <p
                dir="rtl"
                lang="ar"
                className="font-indopak text-4xl sm:text-[2.75rem] leading-[1.7] pt-1"
                style={{ color: 'var(--text-primary)' }}
              >
                {normalizeIndoPakText(displayName.arabic)}
              </p>

              <div className="space-y-0.5">
                <h3 className="text-lg font-semibold text-primary">
                  {displayName.transliterationBn}
                </h3>
                <p className="text-sm font-medium text-accent">
                  {displayName.meaningBn}
                </p>
              </div>
            </div>

            {/* Quick Actions: Memorize, Bookmark, Copy */}
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <PillButton
                variant={isSelectedMemorized ? 'soft' : 'subtle'}
                size="sm"
                onClick={() => void onToggleMemorized(displayName.id)}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isSelectedMemorized ? 'মুখস্থ হয়েছে' : 'মুখস্থ মার্ক করুন'}</span>
              </PillButton>

              <IconButton
                variant="surface"
                active={isSelectedSaved}
                label={isSelectedSaved ? 'সংরক্ষণ সরান' : 'সংরক্ষণ করুন'}
                onClick={() => void onToggleBookmark(displayName.id)}
              >
                <Bookmark
                  className="w-4 h-4"
                  fill={isSelectedSaved ? 'currentColor' : 'none'}
                />
              </IconButton>

              <IconButton
                variant="surface"
                active={copied}
                label="কপি করুন"
                onClick={() => void handleCopy(displayName)}
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </IconButton>
            </div>

            <Divider variant="section" />

            {/* Explanation */}
            <div className="space-y-1.5">
              <h4 className="text-sm sm:text-xs font-semibold text-primary">
                সংক্ষিপ্ত ব্যাখ্যা
              </h4>
              <p className="text-sm leading-relaxed text-secondary">
                {displayName.explanationBn}
              </p>
            </div>

            {/* Practical Dua / Reflection Benefit */}
            <Callout variant="accent" title="আমল ও দুআয় ব্যবহার">
              {displayName.benefitBn}
            </Callout>

            {/* Dhikir / Tasbih Trigger Strip */}
            <div className="rounded-2xl p-4 bg-surface space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-sm sm:text-xs font-semibold text-primary">
                    এই নামের জিকির করুন
                  </div>
                  <div className="text-[13px] sm:text-[11px] text-muted mt-0.5">
                    {displayName.yaTransliterationBn} •{' '}
                    <span dir="rtl" lang="ar" className="font-indopak text-sm">
                      {normalizeIndoPakText(displayName.yaArabic)}
                    </span>
                  </div>
                </div>
                <PillButton
                  variant="primary"
                  size="sm"
                  onClick={() => handleOpenDhikir(displayName)}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>জিকির শুরু ({toBanglaDigits(dhikirTargetCount)})</span>
                </PillButton>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-muted mr-1">লক্ষ্য:</span>
                {DHIKIR_TARGETS.map((n) => (
                  <Chip
                    key={n}
                    size="sm"
                    surface="elevated"
                    selected={dhikirTargetCount === n}
                    onClick={() => setDhikirTargetCount(n)}
                    className="tabular-nums"
                  >
                    {toBanglaDigits(n)} বার
                  </Chip>
                ))}
              </div>
            </div>

            {/* Quran Reference Jump */}
            {displayName.quranRef && (
              <button
                type="button"
                onClick={() => {
                  const ref = displayName.quranRef!;
                  onClose();
                  onOpenSurah(ref.surahId, ref.ayah);
                }}
                className="w-full min-h-[46px] px-4 py-3 rounded-2xl bg-surface flex items-center justify-between gap-3 text-left cursor-pointer transition-opacity active:opacity-75"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <BookOpen className="w-4 h-4 shrink-0 text-accent" />
                  <div className="min-w-0">
                    <div className="text-xs text-muted">কুরআনের সূত্র</div>
                    <div className="text-sm font-medium text-primary truncate">
                      {displayName.quranRef.labelBn}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-accent shrink-0">
                  পড়ুন →
                </span>
              </button>
            )}

            {/* Optional link to full 99 Names page when opened in-place from Home or Search */}
            {onOpenAllNames && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAllNames();
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-surface flex items-center justify-between gap-3 text-left cursor-pointer transition-opacity active:opacity-75"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Sparkles className="w-4 h-4 shrink-0 text-accent" />
                  <span className="text-sm font-medium text-primary">
                    আল্লাহর সব ৯৯ নাম দেখুন
                  </span>
                </div>
                <span className="text-xs font-semibold text-accent shrink-0">
                  সব নাম →
                </span>
              </button>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Non-blocking Tasbih Counter Sheet for Dhikir */}
      <TasbihCounterSheet
        open={Boolean(dhikirName)}
        onClose={() => setDhikirName(null)}
        title={
          dhikirName
            ? `${dhikirName.yaTransliterationBn} • ${normalizeIndoPakText(dhikirName.yaArabic)}`
            : 'জিকির গণনা'
        }
        count={dhikirCount}
        target={dhikirTargetCount}
        onIncrement={handleDhikirIncrement}
        onDecrement={handleDhikirDecrement}
        onReset={handleDhikirReset}
      />
    </>
  );
}
