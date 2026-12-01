import { PRESET_FASTING_LOCATIONS } from './fasting';

interface GeoPlace {
  nameBn: string;
  latitude: number;
  longitude: number;
}

/**
 * All 64 districts of Bangladesh for 100% offline nearest-place resolution.
 */
const BD_DISTRICTS: readonly GeoPlace[] = [
  { nameBn: 'ঢাকা', latitude: 23.8103, longitude: 90.4125 },
  { nameBn: 'গাজীপুর', latitude: 23.9999, longitude: 90.4203 },
  { nameBn: 'নারায়ণগঞ্জ', latitude: 23.6238, longitude: 90.5 },
  { nameBn: 'নরসিংদী', latitude: 23.9322, longitude: 90.7151 },
  { nameBn: 'মানিকগঞ্জ', latitude: 23.8644, longitude: 90.0047 },
  { nameBn: 'মুন্সীগঞ্জ', latitude: 23.5422, longitude: 90.5305 },
  { nameBn: 'টাঙ্গাইল', latitude: 24.2513, longitude: 89.9167 },
  { nameBn: 'কিশোরগঞ্জ', latitude: 24.4449, longitude: 90.7766 },
  { nameBn: 'ফরিদপুর', latitude: 23.607, longitude: 89.8429 },
  { nameBn: 'মাদারীপুর', latitude: 23.1641, longitude: 90.1897 },
  { nameBn: 'শরীয়তপুর', latitude: 23.2423, longitude: 90.4348 },
  { nameBn: 'গোপালগঞ্জ', latitude: 23.005, longitude: 89.8266 },
  { nameBn: 'রাজবাড়ী', latitude: 23.7574, longitude: 89.6445 },
  { nameBn: 'চট্টগ্রাম', latitude: 22.3569, longitude: 91.7832 },
  { nameBn: 'কক্সবাজার', latitude: 21.4272, longitude: 92.0058 },
  { nameBn: 'কুমিল্লা', latitude: 23.4607, longitude: 91.1809 },
  { nameBn: 'ব্রাহ্মণবাড়িয়া', latitude: 23.9571, longitude: 91.1119 },
  { nameBn: 'চাঁদপুর', latitude: 23.2333, longitude: 90.6713 },
  { nameBn: 'নোয়াখালী', latitude: 22.8696, longitude: 91.0994 },
  { nameBn: 'ফেনী', latitude: 23.0159, longitude: 91.3976 },
  { nameBn: 'লক্ষ্মীপুর', latitude: 22.9425, longitude: 90.8412 },
  { nameBn: 'রাঙ্গামাটি', latitude: 22.7324, longitude: 92.2985 },
  { nameBn: 'বান্দরবান', latitude: 22.1953, longitude: 92.2184 },
  { nameBn: 'খাগড়াছড়ি', latitude: 23.1193, longitude: 91.9847 },
  { nameBn: 'সিলেট', latitude: 24.8949, longitude: 91.8687 },
  { nameBn: 'মৌলভীবাজার', latitude: 24.4829, longitude: 91.7774 },
  { nameBn: 'হবিগঞ্জ', latitude: 24.3745, longitude: 91.4155 },
  { nameBn: 'সুনামগঞ্জ', latitude: 25.0658, longitude: 91.395 },
  { nameBn: 'রাজশাহী', latitude: 24.3745, longitude: 88.6042 },
  { nameBn: 'বগুড়া', latitude: 24.8465, longitude: 89.3773 },
  { nameBn: 'পাবনা', latitude: 24.0064, longitude: 89.2372 },
  { nameBn: 'সিরাজগঞ্জ', latitude: 24.4534, longitude: 89.7007 },
  { nameBn: 'নাটোর', latitude: 24.4206, longitude: 89.0003 },
  { nameBn: 'নওগাঁ', latitude: 24.7936, longitude: 88.9318 },
  { nameBn: 'চাঁপাইনবাবগঞ্জ', latitude: 24.5965, longitude: 88.2775 },
  { nameBn: 'জয়পুরহাট', latitude: 25.0968, longitude: 89.0227 },
  { nameBn: 'খুলনা', latitude: 22.8456, longitude: 89.5403 },
  { nameBn: 'যশোর', latitude: 23.1634, longitude: 89.2182 },
  { nameBn: 'সাতক্ষীরা', latitude: 22.7185, longitude: 89.0705 },
  { nameBn: 'বাগেরহাট', latitude: 22.6516, longitude: 89.7859 },
  { nameBn: 'কুষ্টিয়া', latitude: 23.9013, longitude: 89.1205 },
  { nameBn: 'ঝিনাইদহ', latitude: 23.5448, longitude: 89.1539 },
  { nameBn: 'চুয়াডাঙ্গা', latitude: 23.6402, longitude: 88.8418 },
  { nameBn: 'মেহেরপুর', latitude: 23.7622, longitude: 88.6318 },
  { nameBn: 'মাগুরা', latitude: 23.4873, longitude: 89.4199 },
  { nameBn: 'নড়াইল', latitude: 23.1725, longitude: 89.5127 },
  { nameBn: 'বরিশাল', latitude: 22.701, longitude: 90.3535 },
  { nameBn: 'পটুয়াখালী', latitude: 22.3596, longitude: 90.3299 },
  { nameBn: 'ভোলা', latitude: 22.6859, longitude: 90.6482 },
  { nameBn: 'পিরোজপুর', latitude: 22.5841, longitude: 89.972 },
  { nameBn: 'ঝালকাঠি', latitude: 22.6406, longitude: 90.1987 },
  { nameBn: 'বরগুনা', latitude: 22.1592, longitude: 90.1256 },
  { nameBn: 'রংপুর', latitude: 25.7439, longitude: 89.2752 },
  { nameBn: 'দিনাজপুর', latitude: 25.6217, longitude: 88.6355 },
  { nameBn: 'ঠাকুরগাঁও', latitude: 26.0337, longitude: 88.4617 },
  { nameBn: 'পঞ্চগড়', latitude: 26.3411, longitude: 88.5542 },
  { nameBn: 'নীলফামারী', latitude: 25.9318, longitude: 88.8561 },
  { nameBn: 'লালমনিরহাট', latitude: 25.9923, longitude: 89.2847 },
  { nameBn: 'কুড়িগ্রাম', latitude: 25.8054, longitude: 89.6362 },
  { nameBn: 'গাইবান্ধা', latitude: 25.3288, longitude: 89.5281 },
  { nameBn: 'ময়মনসিংহ', latitude: 24.7471, longitude: 90.4203 },
  { nameBn: 'জামালপুর', latitude: 24.9375, longitude: 89.9378 },
  { nameBn: 'নেত্রকোণা', latitude: 24.8709, longitude: 90.7279 },
  { nameBn: 'শেরপুর', latitude: 25.0205, longitude: 90.0153 },
];

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isGenericLocationName(nameBn?: string): boolean {
  const trimmed = (nameBn ?? '').trim();
  return !trimmed || trimmed === 'বর্তমান অবস্থান';
}

/**
 * 100% offline nearest-place lookup across all 64 Bangladesh districts
 * and preset global cities.
 */
export function findNearestPlaceNameBn(
  latitude: number,
  longitude: number,
  maxDistanceKm = 150
): string {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return 'বর্তমান অবস্থান';
  }
  const candidates: GeoPlace[] = [
    ...BD_DISTRICTS,
    ...PRESET_FASTING_LOCATIONS.map((loc) => ({
      nameBn: loc.nameBn,
      latitude: loc.latitude,
      longitude: loc.longitude,
    })),
  ];

  let bestName: string | null = null;
  let bestDist = Infinity;
  for (const place of candidates) {
    const dist = haversineKm(latitude, longitude, place.latitude, place.longitude);
    if (dist < bestDist) {
      bestDist = dist;
      bestName = place.nameBn;
    }
  }

  return bestName && bestDist <= maxDistanceKm ? bestName : 'বর্তমান অবস্থান';
}

interface BigDataCloudResponse {
  latitude?: number;
  longitude?: number;
  city?: string;
  locality?: string;
  principalSubdivision?: string;
}

function extractBanglaPlaceFromBigDataCloud(
  data: BigDataCloudResponse
): string | null {
  const locality = (data.locality ?? '').trim();
  const city = (data.city ?? '').trim();
  const subdivision = (data.principalSubdivision ?? '')
    .replace(/\s*বিভাগ$/u, '')
    .trim();

  if (locality && city && locality !== city) {
    return `${locality}, ${city}`.slice(0, 120);
  }
  if (city) return city.slice(0, 120);
  if (locality) return locality.slice(0, 120);
  if (subdivision) return subdivision.slice(0, 120);
  return null;
}

/**
 * Fallback IP-based approximate city detection when browser GPS is unavailable
 * or timed out (common on desktop browsers / Windows without OS location).
 */
export async function detectLocationByIpBn(): Promise<{
  nameBn: string;
  latitude: number;
  longitude: number;
} | null> {
  if (
    typeof fetch === 'undefined' ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      'https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=bn',
      { signal: controller.signal }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as BigDataCloudResponse;
    if (
      typeof data.latitude !== 'number' ||
      !Number.isFinite(data.latitude) ||
      typeof data.longitude !== 'number' ||
      !Number.isFinite(data.longitude)
    ) {
      return null;
    }
    const lat = Number(data.latitude.toFixed(4));
    const lng = Number(data.longitude.toFixed(4));
    const nameBn =
      extractBanglaPlaceFromBigDataCloud(data) ??
      findNearestPlaceNameBn(lat, lng);
    return { nameBn, latitude: lat, longitude: lng };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

const resolvedNameCache = new Map<string, string>();
const inFlightLocationLookups = new Map<string, Promise<string>>();

/**
 * Hybrid location name resolver with in-memory cache & in-flight deduplication:
 * 1. Tries free client-side Reverse Geocoding in Bangla (no API key).
 * 2. Falls back cleanly to 100% offline nearest-district/city lookup.
 */
export async function resolveLocationNameBn(
  latitude: number,
  longitude: number
): Promise<string> {
  const offlineFallback = findNearestPlaceNameBn(latitude, longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return offlineFallback;
  }

  const cacheKey = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  const cached = resolvedNameCache.get(cacheKey);
  if (cached) return cached;

  if (
    typeof fetch === 'undefined' ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    return offlineFallback;
  }

  const existingInFlight = inFlightLocationLookups.get(cacheKey);
  if (existingInFlight) return existingInFlight;

  const lookupPromise = (async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    try {
      const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        latitude
      )}&longitude=${encodeURIComponent(longitude)}&localityLanguage=bn`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return offlineFallback;
      const data = (await res.json()) as BigDataCloudResponse;
      const resolved = extractBanglaPlaceFromBigDataCloud(data) ?? offlineFallback;
      resolvedNameCache.set(cacheKey, resolved);
      return resolved;
    } catch {
      return offlineFallback;
    } finally {
      clearTimeout(timeoutId);
      inFlightLocationLookups.delete(cacheKey);
    }
  })();

  inFlightLocationLookups.set(cacheKey, lookupPromise);
  return lookupPromise;
}
