import { Copy, Share2 } from 'lucide-react';
import { BottomSheet } from './ui';
import { Button } from './ui';
import { useToast } from './ToastProvider';
import { toBanglaDigits } from '../utils/formatters';

export interface AyahActionTarget {
  surahName: string;
  surahId: number;
  ayahNumber: number;
  arabicText: string;
}

export function formatAyahShareText(t: AyahActionTarget): string {
  return `${t.arabicText}\n\n— সূরা ${t.surahName}, আয়াত ${toBanglaDigits(t.ayahNumber)} (${t.surahId}:${t.ayahNumber})`;
}

interface AyahActionSheetProps {
  target: AyahActionTarget | null;
  onClose: () => void;
}

export function AyahActionSheet({ target, onClose }: AyahActionSheetProps) {
  const toast = useToast();
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    if (!target) return;
    try {
      await navigator.clipboard.writeText(formatAyahShareText(target));
      toast.success('আয়াত কপি করা হয়েছে');
      onClose();
    } catch {
      toast.warning('কপি করা যায়নি');
    }
  };

  const handleShare = async () => {
    if (!target) return;
    try {
      await navigator.share({ text: formatAyahShareText(target) });
      onClose();
    } catch (err) {
      // User dismissing the native share sheet is not an error.
      if ((err as DOMException)?.name !== 'AbortError') {
        toast.warning('শেয়ার করা যায়নি');
      }
    }
  };

  return (
    <BottomSheet
      open={target !== null}
      onClose={onClose}
      title={target ? `সূরা ${target.surahName}, আয়াত ${toBanglaDigits(target.ayahNumber)}` : 'আয়াত'}
      ariaLabel="আয়াতের অপশন"
    >
      {target && (
        <div className="space-y-4 pb-2">
          <p
            className="font-indopak text-right select-text text-2xl"
            style={{ lineHeight: 1.95, color: 'var(--text-primary)' }}
          >
            {target.arabicText}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="primary" fullWidth onClick={() => void handleCopy()}>
              <Copy className="w-4 h-4" />
              <span>কপি</span>
            </Button>
            {canShare && (
              <Button type="button" variant="soft" fullWidth onClick={() => void handleShare()}>
                <Share2 className="w-4 h-4" />
                <span>শেয়ার</span>
              </Button>
            )}
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
