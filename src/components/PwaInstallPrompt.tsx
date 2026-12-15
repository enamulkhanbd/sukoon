import { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useToast } from './ToastProvider';
import { IconButton, PillButton } from './ui';

const DISMISS_STORAGE_KEY = 'sukoon-pwa-prompt-dismissed';
const SHOW_DELAY_MS = 2200;
const VISIT_COUNT_KEY = 'sukoon-visit-count';
const VISIT_MARK_KEY = 'sukoon-visit-counted';
/** Let people use the app a few times before suggesting installation. */
const MIN_VISITS_BEFORE_PROMPT = 3;

/** Counts one visit per browser session (reloads do not add to it). */
function recordVisit(): number {
  try {
    let count = Number(localStorage.getItem(VISIT_COUNT_KEY)) || 0;
    if (!sessionStorage.getItem(VISIT_MARK_KEY)) {
      count += 1;
      localStorage.setItem(VISIT_COUNT_KEY, String(count));
      sessionStorage.setItem(VISIT_MARK_KEY, '1');
    }
    return count;
  } catch {
    return 0;
  }
}

function isPromptDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markPromptDismissed() {
  try {
    localStorage.setItem(DISMISS_STORAGE_KEY, '1');
  } catch {
    // Non-fatal in private browsing
  }
}

interface PwaInstallPromptProps {
  hasBottomNav?: boolean;
}

/**
 * Calm first-visit floating glass prompt inviting users to install Sukoon as an offline PWA.
 * Supports native Android/Desktop `beforeinstallprompt` as well as iOS "Add to Home Screen" guidance.
 */
export function PwaInstallPrompt({ hasBottomNav = true }: PwaInstallPromptProps) {
  const toast = useToast();
  const { canInstall, isInstalled, isIos, promptInstall } = usePwaInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => isPromptDismissed());
  const [ready, setReady] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [visits] = useState(recordVisit);

  const showIosHint = isIos && !canInstall && !isInstalled;
  const eligible =
    visits >= MIN_VISITS_BEFORE_PROMPT &&
    !dismissed &&
    !isInstalled &&
    (canInstall || showIosHint);

  useEffect(() => {
    if (!eligible) return;
    const timer = window.setTimeout(() => setReady(true), SHOW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [eligible]);

  if (!eligible || !ready) return null;

  const handleDismiss = () => {
    markPromptDismissed();
    setDismissed(true);
  };

  const handleInstall = async () => {
    if (installing) return;
    setInstalling(true);
    try {
      const ok = await promptInstall();
      if (ok) {
        markPromptDismissed();
        setDismissed(true);
        toast.success('সুকূন অ্যাপ ইনস্টল হয়েছে।');
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      role="region"
      aria-label="সুকূন অ্যাপ ইনস্টল পরামর্শ"
      className={`fixed inset-x-0 z-40 px-3 pointer-events-none transition-all duration-300 ${
        hasBottomNav
          ? 'bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] sm:bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))]'
          : 'bottom-4 safe-bottom'
      }`}
    >
      <div className="max-w-md mx-auto pointer-events-auto rounded-2xl px-3.5 py-3 sukoon-glass-pill flex items-center gap-3">
        <span className="w-10 h-10 rounded-full bg-accent-soft text-accent flex items-center justify-center shrink-0">
          <Smartphone className="w-5 h-5" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-sm sm:text-xs font-semibold leading-snug text-primary">
            {canInstall ? 'সুকূন অ্যাপ ইনস্টল করুন' : 'হোম স্ক্রিনে যোগ করুন'}
          </p>
          <p className="text-[13px] sm:text-[11px] leading-snug text-secondary mt-0.5">
            {canInstall ? (
              'হোম স্ক্রিন থেকে সম্পূর্ণ অফলাইনে দ্রুত ব্যবহার করুন'
            ) : (
              <span className="inline-flex items-center gap-1 flex-wrap">
                <span>ব্রাউজারের</span>
                <Share className="w-3.5 h-3.5 inline text-accent" />
                <span>শেয়ার থেকে “Add to Home Screen” দিন</span>
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {canInstall && (
            <PillButton
              variant="primary"
              size="sm"
              disabled={installing}
              onClick={() => void handleInstall()}
            >
              <Download className="w-3.5 h-3.5" />
              <span>ইনস্টল</span>
            </PillButton>
          )}
          <IconButton
            variant="ghost"
            size="sm"
            label="বন্ধ করুন"
            onClick={handleDismiss}
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
