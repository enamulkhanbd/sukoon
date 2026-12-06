import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaInstallSnapshot {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isIos: boolean;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((navigator as unknown as { standalone?: boolean }).standalone)
  );
}

function detectIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIosDevice = /iPad|iPhone|iPod/.test(ua);
  const isIpadOs =
    navigator.platform === 'MacIntel' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1;
  return isIosDevice || isIpadOs;
}

// Module-level singleton store so `beforeinstallprompt` is never missed
// regardless of which component mounts first (PwaInstallPrompt or SettingsView).
let snapshot: PwaInstallSnapshot = {
  deferredPrompt: null,
  isInstalled: detectStandalone(),
  isIos: detectIos(),
};

const listeners = new Set<() => void>();
let initialized = false;

function notify() {
  for (const fn of listeners) fn();
}

function ensurePwaListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  snapshot = {
    ...snapshot,
    isInstalled: detectStandalone(),
    isIos: detectIos(),
  };

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    snapshot = {
      ...snapshot,
      deferredPrompt: e as BeforeInstallPromptEvent,
    };
    notify();
  });

  window.addEventListener('appinstalled', () => {
    snapshot = {
      ...snapshot,
      isInstalled: true,
      deferredPrompt: null,
    };
    notify();
  });
}

// Register immediately on module load so early `beforeinstallprompt` events are captured
ensurePwaListeners();

export function usePwaInstall() {
  const [state, setState] = useState<PwaInstallSnapshot>(() => {
    ensurePwaListeners();
    return snapshot;
  });

  useEffect(() => {
    ensurePwaListeners();
    const sync = () => setState(snapshot);
    listeners.add(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const promptInstall = async (): Promise<boolean> => {
    const promptEvent = snapshot.deferredPrompt;
    if (!promptEvent) return false;
    // A BeforeInstallPromptEvent can only be prompted once per Chromium spec.
    snapshot = {
      ...snapshot,
      deferredPrompt: null,
    };
    notify();
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      return outcome === 'accepted';
    } catch {
      return false;
    }
  };

  return {
    canInstall: Boolean(state.deferredPrompt) && !state.isInstalled,
    isInstalled: state.isInstalled,
    isIos: state.isIos,
    promptInstall,
  };
}
