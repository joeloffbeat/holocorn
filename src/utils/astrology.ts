export type ZodiacSign =
  | 'aries' | 'taurus' | 'gemini' | 'cancer'
  | 'leo' | 'virgo' | 'libra' | 'scorpio'
  | 'sagittarius' | 'capricorn' | 'aquarius' | 'pisces';

export const ZODIAC_SIGNS: ZodiacSign[] = [
  'aries','taurus','gemini','cancer','leo','virgo',
  'libra','scorpio','sagittarius','capricorn','aquarius','pisces',
];

export const SIGN_LABEL: Record<ZodiacSign, string> = {
  aries: 'Aries', taurus: 'Taurus', gemini: 'Gemini', cancer: 'Cancer',
  leo: 'Leo', virgo: 'Virgo', libra: 'Libra', scorpio: 'Scorpio',
  sagittarius: 'Sagittarius', capricorn: 'Capricorn', aquarius: 'Aquarius', pisces: 'Pisces',
};

export const SIGN_GLYPH: Record<ZodiacSign, string> = {
  aries: '♈', taurus: '♉', gemini: '♊', cancer: '♋',
  leo: '♌', virgo: '♍', libra: '♎', scorpio: '♏',
  sagittarius: '♐', capricorn: '♑', aquarius: '♒', pisces: '♓',
};

/**
 * Derives sun sign from an ISO birth date string.
 * Requires at least YYYY-MM-DD. Returns null for year-only or month-only dates.
 */
export function getSunSign(birthDate: string): ZodiacSign | null {
  const parts = birthDate.split('-');
  if (parts.length < 3) return null;
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(month) || isNaN(day)) return null;

  if ((month === 3 && day >= 21) || (month === 4 && day <= 19)) return 'aries';
  if ((month === 4 && day >= 20) || (month === 5 && day <= 20)) return 'taurus';
  if ((month === 5 && day >= 21) || (month === 6 && day <= 20)) return 'gemini';
  if ((month === 6 && day >= 21) || (month === 7 && day <= 22)) return 'cancer';
  if ((month === 7 && day >= 23) || (month === 8 && day <= 22)) return 'leo';
  if ((month === 8 && day >= 23) || (month === 9 && day <= 22)) return 'virgo';
  if ((month === 9 && day >= 23) || (month === 10 && day <= 22)) return 'libra';
  if ((month === 10 && day >= 23) || (month === 11 && day <= 21)) return 'scorpio';
  if ((month === 11 && day >= 22) || (month === 12 && day <= 21)) return 'sagittarius';
  return 'capricorn'; // Dec 22–Jan 19 — everything else
}

/** Julian Day Number for a calendar date at a given UT hour. */
function julianDay(year: number, month: number, day: number, hour = 12): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const jdn =
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;
  return jdn + (hour - 12) / 24;
}

/**
 * Approximates moon sign from a full ISO birth date + optional birth time ("HH:MM").
 * Uses simplified Meeus algorithm (Ch. 47); accurate to ±2° for most dates.
 * Returns null if birth date doesn't include day.
 */
export function getMoonSign(birthDate: string, birthTime?: string): ZodiacSign | null {
  const parts = birthDate.split('-');
  if (parts.length < 3) return null;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return null;

  let hour = 12;
  if (birthTime) {
    const tp = birthTime.split(':');
    const h = parseInt(tp[0], 10);
    const m = parseInt(tp[1] ?? '0', 10);
    if (!isNaN(h)) hour = h + m / 60;
  }

  const jd = julianDay(year, month, day, hour);
  const D = jd - 2451545.0; // days from J2000.0

  const Lrad = ((218.3164477 + 13.17639648 * D) % 360) * Math.PI / 180;
  const Mrad = ((134.9633964 + 13.06499295 * D) % 360) * Math.PI / 180;
  const Frad = ((93.2720950  + 13.22935024 * D) % 360) * Math.PI / 180;

  const longitude =
    (((218.3164477 + 13.17639648 * D) +
      6.289 * Math.sin(Mrad) -
      1.274 * Math.sin(2 * Lrad - Mrad) +
      0.658 * Math.sin(2 * Lrad) -
      0.214 * Math.sin(2 * Mrad) -
      0.110 * Math.sin(Lrad)) % 360 + 360) % 360;

  const signIndex = Math.floor(longitude / 30) % 12;
  return ZODIAC_SIGNS[signIndex] ?? null;
}
