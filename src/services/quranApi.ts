import { SURAH_MAP, SURAHS } from '../data/surahs';
import {
  DEFAULT_SETTINGS,
  db,
  type CachedSurah,
  type CachedVerse,
} from '../db/database';

const QURAN_API_BASE = 'https://api.qurancdn.com/api/qdc';
const QURAN_COM_MUSHAF_ID = 1; // Quran.com standard King Fahd V2 604-page Mushaf
const REQUEST_TIMEOUT_MS = 20000;
const INDOPAK_SCRIPT_VERSION = 3; // v3: synced to Quran.com QDC mushaf=1 (v2_page) boundaries
export const TOTAL_QURAN_PAGES = 604;

export interface PageVerse extends CachedVerse {
  surahId: number;
  verse_key: string;
}

export interface QuranPageData {
  pageNumber: number;
  juzNumbers: number[];
  surahIds: number[];
  verses: PageVerse[];
}

interface ApiVerseResponse {
  verses: Array<{
    id: number;
    verse_number: number;
    verse_key?: string;
    text_indopak_nastaleeq?: string;
    text_indopak?: string;
    page_number: number;
    juz_number: number;
  }>;
  pagination: {
    current_page: number;
    next_page: number | null;
    total_pages: number;
    total_records: number;
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchWithTimeout(
  url: string,
  externalSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export function isSurahFullyCached(
  cached: CachedSurah | undefined,
  surahId: number
): boolean {
  if (!cached) return false;
  const expected = SURAH_MAP[surahId]?.versesCount ?? 1;
  return Array.isArray(cached.verses) && cached.verses.length >= expected;
}

const inFlightSurahFetches = new Map<number, Promise<CachedSurah>>();

async function fetchSurahFromNetwork(
  surahId: number,
  signal?: AbortSignal
): Promise<CachedSurah> {
  if (!signal) {
    const existing = inFlightSurahFetches.get(surahId);
    if (existing) return existing;
  }

  const run = (async (): Promise<CachedSurah> => {
  const meta = SURAH_MAP[surahId];
  if (!meta) {
    throw new Error(`সূরা #${surahId} পাওয়া যায়নি।`);
  }

  const allVerses: CachedVerse[] = [];
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    const url = `${QURAN_API_BASE}/verses/by_chapter/${surahId}?mushaf=${QURAN_COM_MUSHAF_ID}&fields=text_indopak_nastaleeq,text_indopak,page_number,juz_number&per_page=300&page=${page}`;
    const res = await fetchWithTimeout(url, signal);
    if (!res.ok) {
      throw new Error(`কুরআন এপিআই ত্রুটি (${res.status})`);
    }
    const data = (await res.json()) as ApiVerseResponse;
    if (!Array.isArray(data.verses)) {
      throw new Error('অবৈধ এপিআই উত্তর পাওয়া গেছে।');
    }
    for (const v of data.verses) {
      allVerses.push({
        id: v.id,
        verse_number: v.verse_number,
        text_indopak: v.text_indopak_nastaleeq ?? v.text_indopak ?? '',
        page_number: v.page_number,
        juz_number: v.juz_number,
      });
    }
    if (data.pagination?.next_page) {
      page = data.pagination.next_page;
    } else {
      hasMore = false;
    }
  }

  if (allVerses.length < meta.versesCount) {
    throw new Error(`সূরা ${meta.nameBangla}-এর সব আয়াত পাওয়া যায়নি।`);
  }

  const cached: CachedSurah = {
    surahId,
    nameArabic: meta.nameArabic,
    nameBangla: meta.nameBangla,
    totalVerses: meta.versesCount,
    verses: allVerses,
    scriptVersion: INDOPAK_SCRIPT_VERSION,
  };

  await db.cachedSurahs.put(cached);
  return cached;
  })();

  if (!signal) {
    inFlightSurahFetches.set(surahId, run);
    void run.finally(() => {
      if (inFlightSurahFetches.get(surahId) === run) {
        inFlightSurahFetches.delete(surahId);
      }
    });
  }

  return run;
}

export async function getSurahOfflineFirst(
  surahId: number,
  signal?: AbortSignal
): Promise<CachedSurah> {
  const cached = await db.cachedSurahs.get(surahId);
  if (isSurahFullyCached(cached, surahId)) {
    if (
      cached!.scriptVersion !== INDOPAK_SCRIPT_VERSION &&
      typeof navigator !== 'undefined' &&
      navigator.onLine
    ) {
      fetchSurahFromNetwork(surahId, signal).catch(() => {});
    }
    return cached!;
  }
  return fetchSurahFromNetwork(surahId, signal);
}

export interface OfflineDownloadProgress {
  completed: number;
  total: number;
  currentSurahId: number;
  currentSurahName: string;
}

export async function countCompleteCachedSurahs(): Promise<number> {
  const all = await db.cachedSurahs.toArray();
  return all.filter((c) => isSurahFullyCached(c, c.surahId)).length;
}

export async function countOutdatedCachedSurahs(): Promise<number> {
  const all = await db.cachedSurahs.toArray();
  return all.filter(
    (c) =>
      isSurahFullyCached(c, c.surahId) &&
      c.scriptVersion !== INDOPAK_SCRIPT_VERSION
  ).length;
}

export async function downloadAllSurahsForOffline(
  onProgress: (progress: OfflineDownloadProgress) => void,
  signal?: AbortSignal
): Promise<{ totalCached: number; failedIds: number[] }> {
  const existingRows = await db.cachedSurahs.toArray();
  const upToDateIds = new Set(
    existingRows
      .filter(
        (c) =>
          isSurahFullyCached(c, c.surahId) &&
          c.scriptVersion === INDOPAK_SCRIPT_VERSION
      )
      .map((c) => c.surahId)
  );
  const missing = SURAHS.filter((s) => !upToDateIds.has(s.id));

  let completed = upToDateIds.size;
  const total = SURAHS.length;
  const failedIds: number[] = [];

  onProgress({
    completed,
    total,
    currentSurahId: missing[0]?.id ?? 114,
    currentSurahName: missing[0]?.nameBangla ?? 'সম্পন্ন',
  });

  if (missing.length === 0) {
    const cur = (await db.settings.get('app')) ?? DEFAULT_SETTINGS;
    await db.settings.put({ ...cur, key: 'app', offlineDownloaded: true });
    return { totalCached: total, failedIds: [] };
  }

  // Request persistent storage so mobile OS does not evict offline Quran cache
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    navigator.storage.persist().catch(() => {});
  }

  const CONCURRENCY = 2;
  const MAX_ATTEMPTS = 3;
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < missing.length) {
      if (signal?.aborted) return;
      const idx = cursor++;
      const surah = missing[idx];

      let success = false;
      for (let attempt = 0; attempt < MAX_ATTEMPTS && !success; attempt++) {
        if (signal?.aborted) return;
        if (attempt > 0) {
          try {
            await sleep(attempt === 1 ? 600 : 1600, signal);
          } catch {
            return;
          }
        }
        try {
          await fetchSurahFromNetwork(surah.id, signal);
          success = true;
        } catch {
          if (signal?.aborted) return;
          if (attempt === MAX_ATTEMPTS - 1) {
            failedIds.push(surah.id);
          }
        }
      }

      if (success) {
        completed++;
      }

      onProgress({
        completed,
        total,
        currentSurahId: surah.id,
        currentSurahName: surah.nameBangla,
      });
    }
  }

  const workers = Array.from(
    { length: Math.min(CONCURRENCY, missing.length) },
    () => worker()
  );
  await Promise.all(workers);

  const totalCached = await countCompleteCachedSurahs();
  const cur = (await db.settings.get('app')) ?? DEFAULT_SETTINGS;
  await db.settings.put({
    ...cur,
    key: 'app',
    offlineDownloaded: totalCached >= 114,
  });

  return { totalCached, failedIds };
}

const memoryPageCache = new Map<number, QuranPageData>();
const inFlightPageFetches = new Map<number, Promise<QuranPageData>>();

function buildPageData(pageNumber: number, verses: PageVerse[]): QuranPageData {
  const juzSet = new Set<number>();
  const surahSet = new Set<number>();
  for (const v of verses) {
    if (v.juz_number) juzSet.add(v.juz_number);
    if (v.surahId) surahSet.add(v.surahId);
  }
  return {
    pageNumber,
    juzNumbers: Array.from(juzSet).sort((a, b) => a - b),
    surahIds: Array.from(surahSet),
    verses,
  };
}

async function getPageFromCachedSurahs(
  pageNumber: number,
  requireAllUpToDate: boolean
): Promise<QuranPageData | null> {
  const expectedSurahs = SURAHS.filter(
    (s) => pageNumber >= s.pages[0] && pageNumber <= s.pages[1]
  );
  if (expectedSurahs.length === 0) return null;

  const cachedList = await Promise.all(
    expectedSurahs.map((s) => db.cachedSurahs.get(s.id))
  );

  if (requireAllUpToDate) {
    const allReady = expectedSurahs.every((s, idx) => {
      const c = cachedList[idx];
      return (
        isSurahFullyCached(c, s.id) &&
        c!.scriptVersion === INDOPAK_SCRIPT_VERSION
      );
    });
    if (!allReady) return null;
  }

  const verses: PageVerse[] = [];
  for (let i = 0; i < expectedSurahs.length; i++) {
    const surah = expectedSurahs[i];
    const cached = cachedList[i];
    if (!isSurahFullyCached(cached, surah.id)) continue;
    for (const v of cached!.verses) {
      if (v.page_number === pageNumber) {
        verses.push({
          ...v,
          surahId: surah.id,
          verse_key: `${surah.id}:${v.verse_number}`,
        });
      }
    }
  }

  if (verses.length === 0) return null;
  return buildPageData(pageNumber, verses);
}

async function fetchPageFromQuranComNetwork(
  pageNumber: number,
  signal?: AbortSignal
): Promise<QuranPageData> {
  if (!signal) {
    const existing = inFlightPageFetches.get(pageNumber);
    if (existing) return existing;
  }

  const run = (async (): Promise<QuranPageData> => {
    const allVerses: PageVerse[] = [];
    let apiPage = 1;
    let hasMore = true;

    while (hasMore) {
      const url = `${QURAN_API_BASE}/verses/by_page/${pageNumber}?mushaf=${QURAN_COM_MUSHAF_ID}&fields=text_indopak_nastaleeq,text_indopak,page_number,juz_number,verse_key&per_page=50&page=${apiPage}`;
      const res = await fetchWithTimeout(url, signal);
      if (!res.ok) {
        throw new Error(`কুরআন এপিআই ত্রুটি (${res.status})`);
      }
      const data = (await res.json()) as ApiVerseResponse;
      if (!Array.isArray(data.verses)) {
        throw new Error('অবৈধ এপিআই উত্তর পাওয়া গেছে।');
      }
      for (const v of data.verses) {
        const key = v.verse_key ?? '';
        const surahId = Number.parseInt(key.split(':')[0] ?? '', 10);
        allVerses.push({
          id: v.id,
          surahId: Number.isFinite(surahId) ? surahId : 1,
          verse_key: key || `1:${v.verse_number}`,
          verse_number: v.verse_number,
          text_indopak: v.text_indopak_nastaleeq ?? v.text_indopak ?? '',
          page_number: v.page_number || pageNumber,
          juz_number: v.juz_number,
        });
      }
      if (data.pagination?.next_page) {
        apiPage = data.pagination.next_page;
      } else {
        hasMore = false;
      }
    }

    if (allVerses.length === 0) {
      throw new Error(`পৃষ্ঠা ${pageNumber}-এর আয়াত পাওয়া যায়নি।`);
    }

    const result = buildPageData(pageNumber, allVerses);
    memoryPageCache.set(pageNumber, result);
    return result;
  })();

  if (!signal) {
    inFlightPageFetches.set(pageNumber, run);
    void run.finally(() => {
      if (inFlightPageFetches.get(pageNumber) === run) {
        inFlightPageFetches.delete(pageNumber);
      }
    });
  }

  return run;
}

/**
 * Loads an exact Quran.com Mushaf page (1–604):
 * - Uses IndexedDB cached surahs immediately when all surahs on the page are cached & up-to-date.
 * - Otherwise fetches `/verses/by_page/{pageNumber}` directly from api.quran.com.
 * - Falls back to partial local cache when offline.
 */
export async function getPageFromQuranCom(
  pageNumber: number,
  signal?: AbortSignal
): Promise<QuranPageData> {
  if (
    !Number.isInteger(pageNumber) ||
    pageNumber < 1 ||
    pageNumber > TOTAL_QURAN_PAGES
  ) {
    throw new Error('অবৈধ পৃষ্ঠা নম্বর।');
  }

  const offlineComplete = await getPageFromCachedSurahs(pageNumber, true);
  if (offlineComplete) {
    memoryPageCache.set(pageNumber, offlineComplete);
    return offlineComplete;
  }

  const mem = memoryPageCache.get(pageNumber);
  if (mem) return mem;

  try {
    return await fetchPageFromQuranComNetwork(pageNumber, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    const offlineFallback = await getPageFromCachedSurahs(pageNumber, false);
    if (offlineFallback) return offlineFallback;
    throw err;
  }
}
