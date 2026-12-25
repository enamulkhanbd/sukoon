import { useRef, useState, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  Download,
  Loader2,
  LogOut,
  RefreshCw,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  GLASS_PRESET_OPACITY,
  exportUserData,
  importUserData,
  type Settings,
} from '../db/database';
import { usePwaInstall } from '../hooks/usePwaInstall';
import {
  deleteCloudDataForActiveUser,
  getCloudSyncState,
  signInWithGoogleForSync,
  signOutCloudSync,
  triggerManualCloudSync,
  useCloudSyncState,
} from '../services/cloudSyncService';
import {
  syncCmsFromFirestore,
  useCmsSyncStatus,
} from '../services/cmsSync';
import {
  cancelOfflineSync,
  startOfflineSync,
  useOfflineSync,
} from '../services/offlineSyncStore';
import {
  applyPwaUpdate,
  checkForPwaUpdate,
  getPwaUpdateSnapshot,
  subscribePwaUpdate,
} from '../services/pwaUpdate';
import {
  countCompleteCachedSurahs,
  countOutdatedCachedSurahs,
} from '../services/quranApi';
import {
  isTelemetryEnabled,
  setTelemetryEnabled,
} from '../services/userTelemetry';
import {
  AUTO_SCROLL_SPEEDS,
  formatRelativeTimeBn,
  toBanglaDigits,
} from '../utils/formatters';
import {
  FontSizeControl,
  GLASS_OPTIONS,
  GlassPicker,
  ModePicker,
  THEME_OPTIONS,
  ThemePicker,
  TopBar,
} from './NavigationChrome';
import { RamadanPrayerSettings } from './RamadanPrayerSettings';
import { useToast } from './ToastProvider';
import {
  Badge,
  Button,
  ConfirmDialog,
  SegmentedControl,
  Switch,
} from './ui';

interface SettingsViewProps {
  settings: Settings;
  onUpdateSettings: (patch: Partial<Settings>) => Promise<void>;
  onOpenFastingSchedule?: () => void;
  onBack: () => void;
}

export function SettingsView({
  settings,
  onUpdateSettings,
  onOpenFastingSchedule,
  onBack,
}: SettingsViewProps) {
  const toast = useToast();
  const cachedCount = useLiveQuery(() => countCompleteCachedSurahs(), []) ?? 0;
  const outdatedCount = useLiveQuery(() => countOutdatedCachedSurahs(), []) ?? 0;
  const { canInstall, isInstalled, promptInstall } = usePwaInstall();
  const pwaUpdate = useSyncExternalStore(
    subscribePwaUpdate,
    getPwaUpdateSnapshot
  );
  const { downloading, progress: downloadProgress } = useOfflineSync();
  const cmsSync = useCmsSyncStatus();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cloud = useCloudSyncState();
  const [telemetryOn, setTelemetryOn] = useState(isTelemetryEnabled);
  const [confirmDeleteCloud, setConfirmDeleteCloud] = useState(false);
  const [deletingCloud, setDeletingCloud] = useState(false);

  const handleGoogleSignIn = async () => {
    const res = await signInWithGoogleForSync();
    if (res.ok) {
      toast.success('Gmail সংযুক্ত হয়েছে • অটো সিংক চালু হয়েছে');
    } else if (!res.cancelled && res.error) {
      toast.error(res.error);
    }
  };

  const handleManualSync = async () => {
    const ok = await triggerManualCloudSync();
    if (ok) {
      toast.success('ক্লাউড সিংক সম্পন্ন হয়েছে');
    } else {
      const latestError = getCloudSyncState().error;
      if (latestError) toast.warning(latestError);
    }
  };

  const handleSignOut = async () => {
    await signOutCloudSync();
    toast.info('লগআউট করা হয়েছে • আপনার লোকাল ডেটা ডিভাইসে সুরক্ষিত আছে');
  };

  const handleDeleteCloud = async () => {
    setDeletingCloud(true);
    const res = await deleteCloudDataForActiveUser();
    setDeletingCloud(false);
    setConfirmDeleteCloud(false);
    if (res.ok) {
      toast.success(
        'ক্লাউড ডেটা মুছে ফেলা হয়েছে • এই ডিভাইসের ডেটা অক্ষত আছে, সিংক বন্ধ হয়েছে'
      );
    } else if (res.error) {
      toast.error(res.error);
    }
  };

  const handleDownloadAll = () => {
    void startOfflineSync(toast);
  };

  const handleCancelDownload = () => {
    cancelOfflineSync();
  };

  const handleExportJson = async () => {
    try {
      const payload = await exportUserData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `sukoon-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('ব্যাকআপ ফাইল সফলভাবে এক্সপোর্ট হয়েছে।');
    } catch {
      toast.error('ব্যাকআপ এক্সপোর্ট করা যায়নি।');
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const res = await importUserData(parsed);
      const customNote =
        res.customDuasCount > 0
          ? `, ${toBanglaDigits(res.customDuasCount)}টি ব্যক্তিগত দুআ`
          : '';
      toast.success(
        `সফলভাবে রিস্টোর হয়েছে (${toBanglaDigits(
          res.routinesCount
        )}টি রুটিন, ${toBanglaDigits(res.historyDays)} দিনের ইতিহাস${customNote})।`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'ব্যাকআপ ফাইল ইমপোর্ট করা যায়নি।'
      );
    } finally {
      e.target.value = '';
    }
  };

  const offlinePercent = Math.round((cachedCount / 114) * 100);

  return (
    <div className="min-h-dvh paper-frame pb-16">
      <TopBar
        mode="sticky"
        surface="tinted"
        onBack={onBack}
        backLabel="ফিরে যান"
        title="সেটিংস"
        subtitle="থিম, পড়ার পরিবেশ, অফলাইন ও ডেটা ব্যাকআপ"
      />

      <main className="max-w-2xl mx-auto px-5 py-6 space-y-7 safe-bottom">
        {/* 1. Appearance, Theme & Glass Effect */}
        <section className="space-y-5">
          <h3 className="text-base sm:text-sm font-semibold">থিম ও দৃশ্যমানতা</h3>

          <div className="space-y-2">
            <span className="text-sm sm:text-xs font-medium block">মোড</span>
            <ModePicker
              value={settings.colorMode ?? 'light'}
              onSelect={async (colorMode, label) => {
                await onUpdateSettings({ colorMode });
                toast.success(`মোড পরিবর্তন হয়েছে: ${label}`);
              }}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm sm:text-xs font-medium">থিম</span>
              <span
                className="text-[13px] sm:text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                {(() => {
                  const activeThemeOpt = THEME_OPTIONS.find(
                    (t) => t.id === settings.theme
                  );
                  if (!activeThemeOpt) return '';
                  return (settings.colorMode ?? 'light') === 'dark'
                    ? activeThemeOpt.descDark
                    : activeThemeOpt.descLight;
                })()}
              </span>
            </div>
            <ThemePicker
              value={settings.theme}
              mode={settings.colorMode ?? 'light'}
              onSelect={async (theme, label) => {
                await onUpdateSettings({ theme });
                toast.success(`থিম পরিবর্তন হয়েছে: ${label}`);
              }}
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm sm:text-xs font-medium">গ্লাস ইফেক্ট</span>
              <span
                className="text-[13px] sm:text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                {
                  GLASS_OPTIONS.find(
                    (o) => o.id === (settings.glassMode ?? 'frosted')
                  )?.desc
                }
              </span>
            </div>
            <GlassPicker
              value={settings.glassMode ?? 'frosted'}
              onSelect={async (glassMode, label) => {
                await onUpdateSettings({
                  glassMode,
                  glassOpacity: GLASS_PRESET_OPACITY[glassMode],
                });
                toast.info(`গ্লাস ইফেক্ট: ${label}`);
              }}
            />
          </div>
        </section>

        {/* 2. Reading Environment & Typography */}
        <section
          className="pt-6 border-t space-y-5"
          style={{
            borderColor:
              'color-mix(in srgb, var(--border-subtle) 70%, transparent)',
          }}
        >
          <h3 className="text-base sm:text-sm font-semibold">পড়ার পরিবেশ</h3>

          <FontSizeControl
            value={settings.fontSize}
            onChange={(fontSize) => onUpdateSettings({ fontSize })}
          />

          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm sm:text-xs font-medium">
                তিলাওয়াতের সময় স্ক্রিন চালু রাখুন
              </div>
              <div
                className="text-[13px] sm:text-[11px] mt-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Screen Wake Lock ব্যবহার করে স্ক্রিন বন্ধ হওয়া রোধ করে
              </div>
            </div>
            <Switch
              checked={settings.keepScreenAwake}
              ariaLabel="তিলাওয়াতের সময় স্ক্রিন চালু রাখুন"
              onChange={async () => {
                const next = !settings.keepScreenAwake;
                await onUpdateSettings({ keepScreenAwake: next });
                toast.info(
                  next
                    ? 'তিলাওয়াতের সময় স্ক্রিন চালু থাকবে'
                    : 'স্ক্রিন চালু রাখা বন্ধ করা হয়েছে'
                );
              }}
            />
          </div>

          {/* Auto-Scroll Speed */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm sm:text-xs font-medium">অটো-স্ক্রল গতি</span>
              <span
                className="text-[13px] sm:text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                স্পর্শ করলে স্বয়ংক্রিয়ভাবে বিরতি নেয়
              </span>
            </div>
            <SegmentedControl
              size="sm"
              ariaLabel="অটো-স্ক্রল গতি"
              value={settings.autoScrollSpeed}
              options={AUTO_SCROLL_SPEEDS.map((sp) => ({
                value: sp.value,
                label: sp.label,
              }))}
              onChange={async (speed) => {
                const sp = AUTO_SCROLL_SPEEDS.find((s) => s.value === speed);
                await onUpdateSettings({ autoScrollSpeed: speed });
                toast.info(
                  speed === 0
                    ? 'অটো-স্ক্রল বন্ধ করা হয়েছে'
                    : `অটো-স্ক্রল গতি: ${sp?.label ?? ''}`
                );
              }}
            />
          </div>
        </section>

        {/* 3. Location, Prayer Times, Hijri & Fasting Schedule */}
        <section
          className="pt-6 border-t space-y-4"
          style={{
            borderColor:
              'color-mix(in srgb, var(--border-subtle) 70%, transparent)',
          }}
        >
          <div>
            <h3 className="text-base sm:text-sm font-semibold">অবস্থান, হিজরি ও রোজার সময়সূচি</h3>
            <p
              className="text-sm sm:text-xs mt-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              আপনার শহর, হিসাবের পদ্ধতি, সময়ের ফরম্যাট ও হিজরি তারিখ সমন্বয় করুন
            </p>
          </div>
          <RamadanPrayerSettings
            settings={settings}
            onUpdateSettings={onUpdateSettings}
            onOpenFastingSchedule={onOpenFastingSchedule ?? (() => {})}
          />
        </section>

        {/* 4. Offline Quran Storage */}
        <section
          className="pt-6 border-t space-y-4"
          style={{
            borderColor:
              'color-mix(in srgb, var(--border-subtle) 70%, transparent)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-sm font-semibold">অফলাইন কুরআন সংরক্ষণ</h3>
              <p
                className="text-sm sm:text-xs mt-1 tabular-nums"
                style={{ color: 'var(--text-secondary)' }}
              >
                {toBanglaDigits(cachedCount)} / ১১৪ সূরা সংরক্ষিত (
                {toBanglaDigits(offlinePercent)}%)
              </p>
            </div>
            {cachedCount >= 114 && (
              <Badge variant="accent" className="py-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                সম্পূর্ণ অফলাইন
              </Badge>
            )}
          </div>

          <div
            className="h-[3px] rounded-full overflow-hidden"
            style={{
              backgroundColor:
                'color-mix(in srgb, var(--text-primary) 10%, transparent)',
            }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${
                  downloading && downloadProgress
                    ? Math.round((downloadProgress.completed / 114) * 100)
                    : offlinePercent
                }%`,
                backgroundColor: 'var(--accent)',
              }}
            />
          </div>

          {downloading && downloadProgress && (
            <p
              className="text-xs flex items-center gap-2"
              style={{ color: 'var(--accent)' }}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                ডাউনলোড হচ্ছে: {toBanglaDigits(downloadProgress.completed)}/১১৪ •{' '}
                {downloadProgress.currentSurahName}
              </span>
            </p>
          )}

          {(downloading || cachedCount < 114 || outdatedCount > 0) && (
            <div className="flex flex-wrap gap-2">
              {downloading ? (
                <Button variant="outline" shape="pill" onClick={handleCancelDownload}>
                  <X className="w-4 h-4" />
                  স্থগিত করুন
                </Button>
              ) : (
                <Button variant="primary" shape="pill" onClick={handleDownloadAll}>
                  <CloudDownload className="w-4 h-4" />
                  {cachedCount >= 114
                    ? 'কুরআন টেক্সট আপডেট করুন'
                    : cachedCount > 0
                      ? 'বাকি সূরা ডাউনলোড করুন'
                      : 'সম্পূর্ণ কুরআন ডাউনলোড করুন'}
                </Button>
              )}
            </div>
          )}
        </section>

        {/* 3b. Cloud CMS Content Sync (Duas, Surahs & Routines) */}
        {cmsSync.configured && (
          <section
            className="pt-6 border-t space-y-2.5"
            style={{
              borderColor:
                'color-mix(in srgb, var(--border-subtle) 70%, transparent)',
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base sm:text-sm font-semibold">
                  কন্টেন্ট আপডেট (দুআ ও রুটিন)
                </h3>
                {cmsSync.lastCheckedAt && (
                  <p
                    className="text-[13px] sm:text-xs mt-1 leading-relaxed"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    সর্বশেষ যাচাই: {formatRelativeTimeBn(cmsSync.lastCheckedAt)}
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                shape="pill"
                disabled={cmsSync.syncing}
                className="shrink-0"
                onClick={() => {
                  void syncCmsFromFirestore({
                    force: true,
                    toast,
                    showNoChangeToast: true,
                  });
                }}
              >
                <RefreshCw
                  className={`w-4 h-4 sm:w-3.5 sm:h-3.5 text-accent ${cmsSync.syncing ? 'animate-spin' : ''}`}
                />
                {cmsSync.syncing ? 'যাচাই হচ্ছে...' : 'আপডেট চেক'}
              </Button>
            </div>
            <p
              className="text-[13px] sm:text-xs leading-relaxed"
              style={{ color: 'var(--text-muted)' }}
            >
              নতুন দুআ, সূরা তথ্য, সাজেস্টেড রুটিন ও হিজরি ক্যালেন্ডার আপডেট স্বয়ংক্রিয়ভাবে সিংক হয়; চাইলে এখনই যাচাই করতে পারেন।
            </p>
          </section>
        )}

        {/* Account & cloud sync */}
        {cloud.configured && (
          <section
            className="pt-6 border-t space-y-4"
            style={{
              borderColor:
                'color-mix(in srgb, var(--border-subtle) 70%, transparent)',
            }}
          >
            <div className="flex items-start gap-3">
              <span
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <Cloud className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-base sm:text-sm font-semibold">
                  অ্যাকাউন্ট ও ক্লাউড সিংক
                </h3>
                <p
                  className="text-[13px] sm:text-xs mt-1 leading-relaxed"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {cloud.user
                    ? `${cloud.user.email ?? 'Gmail'} দিয়ে যুক্ত • ${
                        cloud.syncing
                          ? 'সিংক হচ্ছে...'
                          : cloud.lastSyncedAt
                            ? `অটো-সিংক চালু • সর্বশেষ: ${formatRelativeTimeBn(cloud.lastSyncedAt)}`
                            : 'ব্যাকগ্রাউন্ড অটো-সিংক চালু আছে'
                      }`
                    : 'ঐচ্ছিক। Gmail যুক্ত করলে রুটিন, ইতিহাস, কাজা, বুকমার্ক ও সেটিংস ব্যাকগ্রাউন্ডে নীরবে ক্লাউডে সংরক্ষিত হয় এবং অন্য ডিভাইসেও পাবেন। যুক্ত না করলে সব ডেটা শুধু এই ডিভাইসে থাকবে।'}
                </p>
              </div>
            </div>

            {cloud.error && (
              <p
                className="text-[13px] sm:text-xs leading-snug"
                style={{ color: 'var(--danger)' }}
              >
                {cloud.error}
              </p>
            )}

            {cloud.user ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    shape="pill"
                    disabled={cloud.syncing}
                    onClick={() => void handleManualSync()}
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${cloud.syncing ? 'animate-spin' : ''}`}
                    />
                    এখনই সিংক করুন
                  </Button>
                  <Button
                    variant="outline"
                    shape="pill"
                    onClick={() => void handleSignOut()}
                  >
                    <LogOut className="w-4 h-4" />
                    লগআউট
                  </Button>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteCloud(true)}
                  disabled={cloud.syncing}
                  className="inline-flex items-center gap-1.5 min-h-[40px] text-[13px] sm:text-xs font-medium cursor-pointer disabled:opacity-50"
                  style={{ color: 'var(--danger)' }}
                >
                  <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  ক্লাউডে রাখা আমার ডেটা মুছে ফেলুন
                </button>
              </div>
            ) : (
              <Button
                variant="outline"
                shape="pill"
                disabled={cloud.signingIn}
                onClick={() => void handleGoogleSignIn()}
              >
                {cloud.signingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Cloud className="w-4 h-4 text-accent" />
                )}
                {cloud.signingIn ? 'সংযুক্ত হচ্ছে...' : 'Gmail অ্যাকাউন্ট যুক্ত করুন'}
              </Button>
            )}
          </section>
        )}

        {/* 4. Data Portability & Backup */}
        <section
          className="pt-6 border-t space-y-4"
          style={{
            borderColor:
              'color-mix(in srgb, var(--border-subtle) 70%, transparent)',
          }}
        >
          <div>
            <h3 className="text-base sm:text-sm font-semibold">ডেটা পোর্টেবিলিটি ও ব্যাকআপ</h3>
            <p
              className="text-[13px] sm:text-xs mt-1 leading-relaxed"
              style={{ color: 'var(--text-muted)' }}
            >
              {cloud.user
                ? 'আপনার ডেটা এই ডিভাইসে এবং সিংক করা Gmail অ্যাকাউন্টের ক্লাউডে সংরক্ষিত আছে। এর বাইরে চাইলে JSON ফাইল হিসেবেও ব্যাকআপ বা রিস্টোর করতে পারেন।'
                : 'আপনার রুটিন, পরিসংখ্যান ও সব ডেটা এই ডিভাইসেই সুরক্ষিত। চাইলে JSON ফাইল হিসেবে ব্যাকআপ বা রিস্টোর করুন।'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Button
              variant="outline"
              size="lg"
              shape="compact"
              onClick={handleExportJson}
              className="gap-2 px-3"
            >
              <Download className="w-4 h-4 text-accent" />
              ব্যাকআপ এক্সপোর্ট
            </Button>

            <Button
              variant="outline"
              size="lg"
              shape="compact"
              onClick={() => fileInputRef.current?.click()}
              className="gap-2 px-3"
            >
              <Upload className="w-4 h-4 text-accent" />
              ব্যাকআপ ইমপোর্ট
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="hidden"
            />
          </div>
        </section>

        {/* Privacy */}
        <section
          className="pt-6 border-t space-y-3"
          style={{
            borderColor:
              'color-mix(in srgb, var(--border-subtle) 70%, transparent)',
          }}
        >
          <h3 className="text-base sm:text-sm font-semibold">গোপনীয়তা</h3>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm sm:text-xs font-medium">
                বেনামী ব্যবহার-পরিসংখ্যান পাঠান
              </div>
              <div
                className="text-[13px] sm:text-[11px] mt-0.5 leading-relaxed"
                style={{ color: 'var(--text-muted)' }}
              >
                দিনে একবার একটি এলোমেলো ইনস্টল আইডি, প্ল্যাটফর্ম (Android, iOS বা
                ডেস্কটপ), থিম ও অ্যাপ ইনস্টল করা আছে কিনা পাঠানো হয়। নাম, ইমেইল,
                অবস্থান বা আপনার আমলের কোনো তথ্য নয়। শুধু কতজন অ্যাপ ব্যবহার করছেন তা
                বুঝতে কাজে লাগে।
              </div>
            </div>
            <Switch
              checked={telemetryOn}
              ariaLabel="বেনামী ব্যবহার-পরিসংখ্যান পাঠান"
              onChange={() => {
                const next = !telemetryOn;
                setTelemetryEnabled(next);
                setTelemetryOn(next);
                toast.info(
                  next
                    ? 'বেনামী পরিসংখ্যান চালু হয়েছে'
                    : 'বেনামী পরিসংখ্যান বন্ধ করা হয়েছে'
                );
              }}
            />
          </div>
        </section>

        {/* 5. PWA Install */}
        <section
          className="pt-6 border-t flex items-center justify-between gap-4 pb-2"
          style={{
            borderColor:
              'color-mix(in srgb, var(--border-subtle) 70%, transparent)',
          }}
        >
          <div className="flex items-start gap-3 min-w-0">
            <span
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <Smartphone className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-[15px] sm:text-sm font-medium leading-snug">
                অ্যাপ হিসেবে ইনস্টল করুন
              </h3>
              <p
                className="text-[13px] sm:text-xs mt-0.5 leading-relaxed"
                style={{ color: 'var(--text-muted)' }}
              >
                {isInstalled
                  ? 'সুকূন আপনার ডিভাইসে ইনস্টল করা আছে।'
                  : canInstall
                    ? 'হোম স্ক্রিনে যুক্ত করে সম্পূর্ণ অফলাইনে দ্রুত ব্যবহার করুন।'
                    : 'ব্রাউজার মেনু থেকে "Add to Home Screen" নির্বাচন করে ইনস্টল করতে পারেন।'}
              </p>
            </div>
          </div>
          {canInstall && (
            <Button
              variant="primary"
              shape="pill"
              className="shrink-0"
              onClick={async () => {
                const ok = await promptInstall();
                if (ok) toast.success('সুকূন অ্যাপ ইনস্টল হয়েছে।');
              }}
            >
              ইনস্টল
            </Button>
          )}
        </section>

        {/* Manual PWA Update Check */}
        <section
          className="pt-6 border-t flex items-center justify-between gap-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-start gap-3 min-w-0">
            <span
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <RefreshCw
                className={`w-4 h-4 ${
                  pwaUpdate.checking || pwaUpdate.updating ? 'animate-spin' : ''
                }`}
              />
            </span>
            <div>
              <h3 className="text-[15px] sm:text-sm font-medium leading-snug">
                অ্যাপ আপডেট
              </h3>
              <p
                className="text-[13px] sm:text-xs mt-0.5 leading-relaxed"
                style={{ color: 'var(--text-muted)' }}
              >
                {pwaUpdate.needRefresh
                  ? 'নতুন সংস্করণ প্রস্তুত আছে — ট্যাপ করলেই আপডেট হবে।'
                  : 'নতুন সংস্করণ এলে এখানে ট্যাপ করেই আপডেট করে নিন।'}
              </p>
            </div>
          </div>

          <Button
            variant={pwaUpdate.needRefresh ? 'primary' : 'soft'}
            shape="pill"
            className="shrink-0"
            disabled={pwaUpdate.checking || pwaUpdate.updating}
            onClick={async () => {
              if (pwaUpdate.needRefresh) {
                await applyPwaUpdate();
                return;
              }
              const result = await checkForPwaUpdate({ force: true });
              if (result === 'update-found') {
                toast.success('নতুন আপডেট পাওয়া গেছে, আপডেট হচ্ছে...');
                await applyPwaUpdate();
              } else if (result === 'offline') {
                toast.info('ইন্টারনেট সংযোগ নেই। অনলাইনে এসে আবার চেষ্টা করুন।');
              } else if (result === 'unsupported') {
                toast.info('এই ব্রাউজারে অফলাইন সার্ভিস ওয়ার্কার সক্রিয় নয়।');
              } else {
                toast.info('আপনি সর্বশেষ সংস্করণ ব্যবহার করছেন।');
              }
            }}
          >
            {pwaUpdate.updating
              ? 'আপডেট হচ্ছে...'
              : pwaUpdate.checking
                ? 'যাচাই হচ্ছে...'
                : 'আপডেট করুন'}
          </Button>
        </section>
      </main>

      <ConfirmDialog
        open={confirmDeleteCloud}
        title="ক্লাউডের ডেটা মুছে ফেলবেন?"
        description="সিংক করা আপনার রুটিন, ইতিহাস, কাজা, বুকমার্ক ও সেটিংসের ক্লাউড কপি স্থায়ীভাবে মুছে যাবে এবং এই ডিভাইসে সিংক বন্ধ হয়ে যাবে। এই ডিভাইসের ডেটা মুছবে না। অন্য ডিভাইসে লগইন থাকলে সেখান থেকে আবার আপলোড হতে পারে, তাই সেগুলোতেও লগআউট করুন।"
        confirmLabel="হ্যাঁ, ক্লাউড ডেটা মুছুন"
        busy={deletingCloud}
        busyLabel="মোছা হচ্ছে..."
        onConfirm={handleDeleteCloud}
        onCancel={() => setConfirmDeleteCloud(false)}
      />
    </div>
  );
}
