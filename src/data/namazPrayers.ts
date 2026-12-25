import type { NamazSpecialPrayerId } from './namazGuideIds';
import { NAMAZ_PRAYERS_CORE } from './namazPrayersCore';
import { NAMAZ_PRAYERS_SPECIAL } from './namazPrayersSpecial';
import type { NamazSpecialPrayerGuide } from './namazPrayersTypes';

export {
  DAILY_FIVE_WAQT_SUMMARY,
  type DailyWaqtRakatRow,
  type NamazPrayerDuaItem,
  type NamazPrayerRelatedAction,
  type NamazPrayerStepItem,
  type NamazSpecialPrayerGuide,
} from './namazPrayersTypes';
export {
  NAMAZ_PRAYER_CATEGORY_LIST,
  NAMAZ_PRAYER_META_LIST,
  NAMAZ_PRAYER_META_MAP,
  type NamazPrayerCategoryMeta,
  type NamazPrayerSearchMeta,
} from './namazPrayersMeta';

export const NAMAZ_SPECIAL_PRAYERS: readonly NamazSpecialPrayerGuide[] = [
  ...NAMAZ_PRAYERS_CORE,
  ...NAMAZ_PRAYERS_SPECIAL,
];

export const NAMAZ_SPECIAL_PRAYER_MAP: Record<
  NamazSpecialPrayerId,
  NamazSpecialPrayerGuide
> = NAMAZ_SPECIAL_PRAYERS.reduce(
  (acc, guide) => {
    acc[guide.id] = guide;
    return acc;
  },
  {} as Record<NamazSpecialPrayerId, NamazSpecialPrayerGuide>
);
