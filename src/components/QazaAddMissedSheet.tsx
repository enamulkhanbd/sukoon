import { useEffect, useState } from 'react';
import { Minus, Plus, PlusCircle } from 'lucide-react';
import { addMissedQaza } from '../db/database';
import { toBanglaDigits } from '../utils/formatters';
import {
  createEmptyWaqtCounts,
  getActiveWaqtMeta,
  type QazaWaqtCounts,
  type QazaWaqtKey,
} from '../utils/qaza';
import { useToast } from './ToastProvider';
import { BottomSheet } from './ui';

interface QazaAddMissedSheetProps {
  open: boolean;
  includeWitr: boolean;
  includeFajrSunnat?: boolean;
  onClose: () => void;
}

export function QazaAddMissedSheet({
  open,
  includeWitr,
  includeFajrSunnat = false,
  onClose,
}: QazaAddMissedSheetProps) {
  const toast = useToast();
  const [deltas, setDeltas] = useState<QazaWaqtCounts>(createEmptyWaqtCounts());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDeltas(createEmptyWaqtCounts());
    }
  }, [open]);

  const activeWaqts = getActiveWaqtMeta(includeWitr, includeFajrSunnat);
  const totalSelected = activeWaqts.reduce((sum, w) => sum + (deltas[w.key] ?? 0), 0);

  const adjust = (key: QazaWaqtKey, delta: number) => {
    setDeltas((prev) => ({
      ...prev,
      [key]: Math.max(0, Math.min(365, (prev[key] ?? 0) + delta)),
    }));
  };

  const addFullDay = () => {
    setDeltas((prev) => {
      const next = { ...prev };
      for (const w of activeWaqts) {
        next[w.key] = Math.min(365, (next[w.key] ?? 0) + 1);
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (totalSelected <= 0) return;
    setSaving(true);
    try {
      const res = await addMissedQaza(deltas);
      if (res.addedTotal > 0) {
        toast.info(`${toBanglaDigits(res.addedTotal)} ওয়াক্ত নতুন কাজা যোগ হয়েছে`);
      }
      onClose();
    } catch {
      toast.error('যোগ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="নতুন কাজা যোগ করুন"
      subtitle="আজকের বা সাম্প্রতিক মিস হওয়া ওয়াক্ত বেছে নিন"
      icon={<PlusCircle className="w-4 h-4" />}
      iconBgClass="bg-gold-soft text-gold"
      maxWidthClass="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[46px] sm:min-h-0 py-3 sm:py-2.5 rounded-xl text-sm sm:text-xs font-semibold cursor-pointer bg-surface text-secondary"
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={saving || totalSelected <= 0}
            onClick={() => void handleSave()}
            className="flex-[2] min-h-[46px] sm:min-h-0 py-3 sm:py-2.5 rounded-xl text-sm sm:text-xs font-semibold cursor-pointer disabled:opacity-50 bg-accent text-accent-text"
          >
            {totalSelected > 0
              ? `${toBanglaDigits(totalSelected)} ওয়াক্ত যোগ করুন`
              : 'ওয়াক্ত বেছে নিন'}
          </button>
        </>
      }
    >
      <div className="flex justify-end">
        <button
          type="button"
          onClick={addFullDay}
          className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-full text-[13px] sm:text-[11px] font-semibold cursor-pointer transition-opacity active:opacity-75 bg-surface text-primary border border-subtle"
        >
          <Plus className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          পুরো ১ দিন যোগ (+{toBanglaDigits(activeWaqts.length)})
        </button>
      </div>

      <div className="space-y-2">
        {activeWaqts.map((w) => {
          const count = deltas[w.key] ?? 0;
          return (
            <div
              key={w.key}
              className={`flex items-center justify-between px-3.5 py-3 sm:py-2.5 rounded-2xl ${
                count > 0 ? 'bg-gold-soft' : 'bg-surface'
              }`}
            >
              <div>
                <div className="text-sm sm:text-xs font-semibold">{w.labelBn}</div>
                <div className="text-[13px] sm:text-[11px] text-muted">
                  {toBanglaDigits(w.rakat)} রাকাত
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={count === 0}
                  onClick={() => adjust(w.key, -1)}
                  aria-label={`${w.labelBn} কমান`}
                  className="w-10 h-10 sm:w-8 sm:h-8 rounded-full flex items-center justify-center cursor-pointer disabled:opacity-35 bg-elevated text-primary"
                >
                  <Minus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                </button>
                <span className="w-7 text-center text-base sm:text-sm font-bold tabular-nums">
                  {toBanglaDigits(count)}
                </span>
                <button
                  type="button"
                  onClick={() => adjust(w.key, 1)}
                  aria-label={`${w.labelBn} বাড়ান`}
                  className="w-10 h-10 sm:w-8 sm:h-8 rounded-full flex items-center justify-center cursor-pointer bg-accent text-accent-text"
                >
                  <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </BottomSheet>
  );
}
