import { useEffect, useState } from 'react';
import { HeartHandshake, X } from 'lucide-react';
import {
  createCustomDua,
  updateCustomDua,
  validateCustomDuaInput,
  type CustomDua,
} from '../services/customDuas';
import { toBanglaDigits } from '../utils/formatters';
import { useBottomSheet } from './NavigationChrome';
import { Button, Callout, Chip, IconButton, Input, Textarea } from './ui';
import { useToast } from './ToastProvider';

const BANGLA_DIGIT_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function parseRepeatInput(raw: string): number | null {
  const trimmed = raw
    .trim()
    .replace(/[০-৯]/g, (ch) => BANGLA_DIGIT_MAP[ch] ?? ch);
  if (!trimmed) return 1;
  if (!/^\d+$/.test(trimmed)) return null;
  return Number.parseInt(trimmed, 10);
}

const REPEAT_PRESETS = [1, 3, 7, 33, 100] as const;

interface CustomDuaFormSheetProps {
  open: boolean;
  editingDua?: CustomDua | null;
  onClose: () => void;
  onSaved?: (saved: CustomDua) => void;
}

export function CustomDuaFormSheet({
  open,
  editingDua = null,
  onClose,
  onSaved,
}: CustomDuaFormSheetProps) {
  const toast = useToast();
  const [titleBangla, setTitleBangla] = useState('');
  const [arabic, setArabic] = useState('');
  const [transliteration, setTransliteration] = useState('');
  const [translationBangla, setTranslationBangla] = useState('');
  const [repeatText, setRepeatText] = useState('1');
  const [reference, setReference] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const {
    mounted,
    visible,
    dragging,
    panelRef,
    backdropStyle,
    panelTransform,
    dragHandleProps,
  } = useBottomSheet(open, onClose);

  useEffect(() => {
    if (!open) return;
    if (editingDua) {
      setTitleBangla(editingDua.titleBangla);
      setArabic(editingDua.arabic);
      setTransliteration(editingDua.transliteration ?? '');
      setTranslationBangla(editingDua.translationBangla);
      setRepeatText(String(editingDua.repeatCount || 1));
      setReference(editingDua.reference ?? '');
    } else {
      setTitleBangla('');
      setArabic('');
      setTransliteration('');
      setTranslationBangla('');
      setRepeatText('1');
      setReference('');
    }
    setError(null);
  }, [open, editingDua]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedRepeat = parseRepeatInput(repeatText);
    if (parsedRepeat === null || parsedRepeat < 1 || parsedRepeat > 10000) {
      const msg = 'তাসবিহ সংখ্যা ১ থেকে ১০,০০০ এর মধ্যে দিন।';
      setError(msg);
      toast.warning(msg);
      return;
    }

    const input = {
      titleBangla,
      arabic,
      transliteration,
      translationBangla,
      repeatCount: parsedRepeat,
      reference,
    };

    const validation = validateCustomDuaInput(input);
    if (!validation.ok) {
      setError(validation.error);
      toast.warning(validation.error);
      return;
    }

    setSaving(true);
    try {
      const saved = editingDua
        ? await updateCustomDua(editingDua.id, input)
        : await createCustomDua(input);
      toast.success(
        editingDua
          ? 'আপনার দুআ আপডেট হয়েছে'
          : '“আমার দুআ”-তে নতুন দুআ যুক্ত হয়েছে'
      );
      onSaved?.(saved);
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'দুআ সংরক্ষণ করা যায়নি।';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (!mounted) return null;

  const activeRepeatNum = parseRepeatInput(repeatText);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center backdrop-blur-[2px] sm:px-4 sukoon-sheet-backdrop ${
        visible ? '' : 'pointer-events-none'
      }`}
      style={{
        ...backdropStyle,
        backgroundColor: 'var(--backdrop-scrim)',
      }}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={editingDua ? 'দুআ সম্পাদনা করুন' : 'নতুন দুআ যুক্ত করুন'}
        onClick={(e) => e.stopPropagation()}
        className={`w-full sm:max-w-2xl h-[90dvh] max-h-[92dvh] rounded-t-[28px] flex flex-col overflow-hidden sukoon-sheet-panel sukoon-glass-sheet ${
          dragging ? 'sukoon-sheet-panel--dragging' : ''
        }`}
        style={{ transform: panelTransform }}
      >
        {/* Drag Handle & Sheet Header */}
        <div
          {...dragHandleProps}
          className="px-5 pt-2.5 pb-3.5 border-b select-none shrink-0"
          style={{ borderColor: 'var(--border-subtle)', touchAction: 'none' }}
        >
          <div
            className="w-9 h-1 rounded-full mx-auto mb-3 opacity-45"
            style={{ backgroundColor: 'var(--text-muted)' }}
          />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <HeartHandshake className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="font-semibold text-base leading-tight">
                  {editingDua ? 'দুআ সম্পাদনা' : 'নতুন ব্যক্তিগত দুআ'}
                </h2>
                <p
                  className="text-[11px] truncate mt-0.5"
                  style={{ color: 'var(--text-muted)' }}
                >
                  শুধু “আমার দুআ” ট্যাবে আলাদাভাবে সংরক্ষিত থাকবে
                </p>
              </div>
            </div>
            <IconButton label="বন্ধ করুন" onClick={onClose}>
              <X className="w-4 h-4" />
            </IconButton>
          </div>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 flex flex-col min-h-0 overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 space-y-4">
            <Input
              id="custom-dua-title"
              label="শিরোনাম"
              requiredMark
              type="text"
              value={titleBangla}
              onChange={(e) => setTitleBangla(e.target.value)}
              placeholder="যেমন: পিতামাতার জন্য দুআ, ব্যক্তিগত মোনাজাত..."
              maxLength={300}
            />

            <Callout variant="accent">
              আরবি পাঠ, বাংলা উচ্চারণ অথবা বাংলা অর্থ/মোনাজাতের মধ্যে <strong>অন্তত যেকোনো একটি</strong> পূরণ করুন।
            </Callout>

            <Textarea
              id="custom-dua-arabic"
              label="আরবি পাঠ (ঐচ্ছিক)"
              arabic
              rows={3}
              value={arabic}
              onChange={(e) => setArabic(e.target.value)}
              placeholder="رَبِّ ارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا"
            />

            <Textarea
              id="custom-dua-translit"
              label="বাংলা উচ্চারণ (ঐচ্ছিক)"
              rows={2}
              value={transliteration}
              onChange={(e) => setTransliteration(e.target.value)}
              placeholder="রাব্বির হামহুমা কামা রাব্বায়ানি সাগীরা..."
            />

            <Textarea
              id="custom-dua-meaning"
              label="বাংলা অর্থ / ব্যক্তিগত মোনাজাত (ঐচ্ছিক)"
              rows={3}
              value={translationBangla}
              onChange={(e) => setTranslationBangla(e.target.value)}
              placeholder="হে আমার রব! তাদের উভয়ের প্রতি রহম করুন..."
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              <div className="space-y-2">
                <Input
                  id="custom-dua-repeat"
                  label="তাসবিহ সংখ্যা (ডিফল্ট ১ বার)"
                  type="text"
                  inputMode="numeric"
                  size="sm"
                  value={repeatText}
                  onChange={(e) => setRepeatText(e.target.value)}
                  placeholder="১"
                  className="tabular-nums"
                />
                <div className="flex items-center gap-2 sm:gap-1.5 flex-wrap">
                  {REPEAT_PRESETS.map((n) => (
                    <Chip
                      key={n}
                      size="sm"
                      selected={activeRepeatNum === n}
                      onClick={() => setRepeatText(String(n))}
                      className="tabular-nums"
                    >
                      {toBanglaDigits(n)} বার
                    </Chip>
                  ))}
                </div>
              </div>

              <Input
                id="custom-dua-ref"
                label="নোট বা রেফারেন্স (ঐচ্ছিক)"
                type="text"
                size="sm"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                maxLength={500}
                placeholder="যেমন: ফজরের পর, সূরা বনী ইসরাঈল ২৪..."
              />
            </div>

            {error && (
              <Callout variant="danger" className="font-medium">
                {error}
              </Callout>
            )}
          </div>

          {/* Sticky Footer */}
          <div
            className="shrink-0 px-5 py-3 border-t flex gap-2.5 safe-bottom"
            style={{
              borderColor: 'var(--glass-border)',
              backgroundColor:
                'color-mix(in srgb, var(--bg-page) 55%, transparent)',
            }}
          >
            <Button
              variant="subtle"
              size="lg"
              disabled={saving}
              onClick={onClose}
              className="flex-1"
            >
              বাতিল
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={saving}
              className="flex-1"
            >
              {saving
                ? 'সংরক্ষণ হচ্ছে...'
                : editingDua
                  ? 'আপডেট সংরক্ষণ করুন'
                  : 'সংরক্ষণ করুন'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
