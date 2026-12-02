import { useEffect, useState } from 'react';
import { Minus, Plus, PlusCircle, X } from 'lucide-react';
import { addMissedQaza } from '../db/database';
import { toBanglaDigits } from '../utils/formatters';
import {
  createEmptyWaqtCounts,
  getActiveWaqtMeta,
  type QazaWaqtCounts,
  type QazaWaqtKey,
} from '../utils/qaza';
import { useBottomSheet } from './NavigationChrome';
import { useToast } from './ToastProvider';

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
  const sheet = useBottomSheet(open, onClose);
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

  if (!sheet.mounted) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      style={{
        backgroundColor: sheet.visible ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0)',
        transition: 'background-color 280ms ease',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet.panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="নতুন কাজা নামাজ যোগ করুন"
        className="w-full max-w-md max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          transform: sheet.panelTransform,
          transition: sheet.dragging
            ? 'none'
            : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <div
          className="px-5 pt-3 pb-3.5 border-b flex items-center justify-between gap-3 touch-none"
          style={{ borderColor: 'var(--border-subtle)' }}
          {...sheet.dragHandleProps}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--gold-soft)',
                color: 'var(--gold)',
              }}
            >
              <PlusCircle className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold">নতুন কাজা যোগ করুন</h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                আজকের বা সাম্প্রতিক মিস হওয়া ওয়াক্ত বেছে নিন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={addFullDay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer transition-opacity active:opacity-75"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Plus className="w-3 h-3" />
              পুরো ১ দিন যোগ (+{toBanglaDigits(activeWaqts.length)})
            </button>
          </div>

          <div className="space-y-2">
            {activeWaqts.map((w) => {
              const count = deltas[w.key] ?? 0;
              return (
                <div
                  key={w.key}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl"
                  style={{
                    backgroundColor:
                      count > 0 ? 'var(--gold-soft)' : 'var(--bg-surface)',
                  }}
                >
                  <div>
                    <div className="text-xs font-semibold">{w.labelBn}</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {toBanglaDigits(w.rakat)} রাকাত
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={count === 0}
                      onClick={() => adjust(w.key, -1)}
                      aria-label={`${w.labelBn} কমান`}
                      className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer disabled:opacity-35"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center text-sm font-bold tabular-nums">
                      {toBanglaDigits(count)}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjust(w.key, 1)}
                      aria-label={`${w.labelBn} বাড়ান`}
                      className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-text)',
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div
          className="px-5 py-3.5 border-t flex items-center gap-2.5 safe-bottom"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
            }}
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={saving || totalSelected <= 0}
            onClick={() => void handleSave()}
            className="flex-[2] py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
            }}
          >
            {totalSelected > 0
              ? `${toBanglaDigits(totalSelected)} ওয়াক্ত যোগ করুন`
              : 'ওয়াক্ত বেছে নিন'}
          </button>
        </div>
      </div>
    </div>
  );
}
