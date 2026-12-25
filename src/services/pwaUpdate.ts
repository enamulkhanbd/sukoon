import { registerSW } from 'virtual:pwa-register';

export interface PwaUpdateSnapshot {
  needRefresh: boolean;
  dismissed: boolean;
  checking: boolean;
  updating: boolean;
}

export type PwaUpdateCheckResult =
  | 'update-found'
  | 'up-to-date'
  | 'offline'
  | 'unsupported';

export interface UpdateCheckGuardInput {
  now: number;
  lastCheckedAt: number;
  minIntervalMs: number;
  isOnline: boolean;
  isVisible: boolean;
  force?: boolean;
}

const AUTO_CHECK_COOLDOWN_MS = 60_000; // 1 minute throttle on app resume/online
const PERIODIC_CHECK_INTERVAL_MS = 30 * 60_000; // 30 minutes while open

/**
 * Pure guard deciding whether an automatic or manual Service Worker update check
 * should run right now.
 */
export function shouldRunUpdateCheck({
  now,
  lastCheckedAt,
  minIntervalMs,
  isOnline,
  isVisible,
  force = false,
}: UpdateCheckGuardInput): boolean {
  if (!isOnline) return false;
  if (force) return true;
  if (!isVisible) return false;
  if (lastCheckedAt > 0 && now - lastCheckedAt < minIntervalMs) {
    return false;
  }
  return true;
}

let state: PwaUpdateSnapshot = {
  needRefresh: false,
  dismissed: false,
  checking: false,
  updating: false,
};

let initialized = false;
let swRegistration: ServiceWorkerRegistration | null = null;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let lastCheckedAt = 0;

const listeners = new Set<() => void>();

function setState(patch: Partial<PwaUpdateSnapshot>) {
  state = { ...state, ...patch };
  for (const listener of listeners) {
    listener();
  }
}

export function subscribePwaUpdate(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPwaUpdateSnapshot(): PwaUpdateSnapshot {
  return state;
}

export function dismissPwaUpdatePrompt(): void {
  setState({ dismissed: true });
}

/**
 * Checks for a newer Service Worker build.
 * Automatically throttled when called from resume/online listeners;
 * pass `{ force: true }` for explicit manual checks (e.g. Settings button).
 */
export async function checkForPwaUpdate(options?: {
  force?: boolean;
}): Promise<PwaUpdateCheckResult> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }
  if (navigator.onLine === false) {
    return 'offline';
  }

  const registration =
    swRegistration ?? (await navigator.serviceWorker.getRegistration()) ?? null;
  if (!registration) {
    return 'unsupported';
  }
  swRegistration = registration;

  if (registration.waiting) {
    setState({ needRefresh: true, dismissed: false });
    return 'update-found';
  }

  const now = Date.now();
  const allowed = shouldRunUpdateCheck({
    now,
    lastCheckedAt,
    minIntervalMs: AUTO_CHECK_COOLDOWN_MS,
    isOnline: true,
    isVisible:
      typeof document === 'undefined' || document.visibilityState === 'visible',
    force: options?.force,
  });
  if (!allowed) {
    return state.needRefresh ? 'update-found' : 'up-to-date';
  }

  lastCheckedAt = now;
  if (options?.force) {
    setState({ checking: true });
  }

  try {
    await registration.update();

    if (registration.waiting) {
      setState({ needRefresh: true, dismissed: false, checking: false });
      return 'update-found';
    }

    // If a new SW just started installing, wait briefly for it to reach 'installed'
    const installing = registration.installing;
    if (installing) {
      const becameWaiting = await new Promise<boolean>((resolve) => {
        const timeout = window.setTimeout(() => resolve(false), 8_000);
        const onStateChange = () => {
          if (installing.state === 'installed') {
            window.clearTimeout(timeout);
            installing.removeEventListener('statechange', onStateChange);
            resolve(Boolean(navigator.serviceWorker.controller));
          } else if (installing.state === 'redundant') {
            window.clearTimeout(timeout);
            installing.removeEventListener('statechange', onStateChange);
            resolve(false);
          }
        };
        installing.addEventListener('statechange', onStateChange);
      });

      if (becameWaiting || registration.waiting) {
        setState({ needRefresh: true, dismissed: false, checking: false });
        return 'update-found';
      }
    }

    if (options?.force) {
      setState({ checking: false });
    }
    return state.needRefresh ? 'update-found' : 'up-to-date';
  } catch {
    if (options?.force) {
      setState({ checking: false });
    }
    return 'up-to-date';
  }
}

/**
 * Activates the waiting Service Worker and reloads into the fresh build.
 */
export async function applyPwaUpdate(): Promise<void> {
  if (state.updating) return;
  setState({ updating: true });

  try {
    if (updateSWFn) {
      await updateSWFn(true);
    } else if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      window.location.reload();
    } else {
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
}

/**
 * Registers the PWA Service Worker once and wires foreground/online update
 * checks so installed PWAs discover new deployments promptly.
 */
export function initPwaUpdateService(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      setState({ needRefresh: true, dismissed: false });
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      swRegistration = registration;

      if (registration.waiting) {
        setState({ needRefresh: true, dismissed: false });
      }

      const handleResumeCheck = () => {
        if (document.visibilityState === 'visible') {
          void checkForPwaUpdate();
        }
      };

      const handleOnlineCheck = () => {
        void checkForPwaUpdate();
      };

      document.addEventListener('visibilitychange', handleResumeCheck);
      window.addEventListener('online', handleOnlineCheck);
      window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          void checkForPwaUpdate();
        }
      }, PERIODIC_CHECK_INTERVAL_MS);
    },
  });
}
