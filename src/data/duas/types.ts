export interface QuranRef {
  surahId: number;
  startAyah: number;
  endAyah: number;
}

export interface DuaPart {
  id: string;
  labelBangla?: string;
  arabic: string;
  transliteration?: string;
  translationBangla: string;
  repeatCount?: number;
}

export interface DuaChapter {
  id: number;
  titleBangla: string;
  subtitleBangla: string;
}

export interface DuaItem {
  id: string;
  chapterId: number;
  order: number;
  titleBangla: string;
  repeatCount?: number;
  occasionNote?: string;
  groupKey?: string;
  groupTitleBangla?: string;
  arabic: string;
  transliteration?: string;
  translationBangla: string;
  reference?: string;
  quranRef?: QuranRef;
  /** Multi-surah passages (e.g. Three Quls). When set, overrides quranRef for reading in the Surah view. */
  quranSegments?: QuranRef[];
  parts?: DuaPart[];
}
