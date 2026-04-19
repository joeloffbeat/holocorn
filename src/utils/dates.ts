const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONTHS_GEDCOM = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];

/**
 * Format an ISO date string for display.
 * "1990-03-15" → "15 Mar 1990"
 * "1990-03"    → "Mar 1990"
 * "1990"       → "1990"
 */
export function formatDateShort(iso: string): string {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length === 1) return parts[0];
  const month = MONTHS_SHORT[parseInt(parts[1], 10) - 1] ?? '';
  if (parts.length === 2) return `${month} ${parts[0]}`;
  return `${parseInt(parts[2], 10)} ${month} ${parts[0]}`;
}

/**
 * Given an ISO birthDate string (needs at least month), returns
 * { daysUntil, displayDate } for the next occurrence of that birthday.
 * Returns null if the date is year-only (no month).
 */
export function getNextBirthday(birthDate: string): { daysUntil: number; displayDate: string; turningAge: number | null } | null {
  const parts = birthDate.split('-');
  if (parts.length < 2) return null;
  const birthYear = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parts.length >= 3 ? parseInt(parts[2], 10) : 1;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let next = new Date(today.getFullYear(), month, day);
  if (next < today) next = new Date(today.getFullYear() + 1, month, day);

  const daysUntil = Math.ceil((next.getTime() - today.getTime()) / 86_400_000);
  const turningAge = !isNaN(birthYear) ? next.getFullYear() - birthYear : null;
  const displayDate = parts.length >= 3
    ? `${parseInt(parts[2], 10)} ${MONTHS_SHORT[month]}`
    : MONTHS_SHORT[month];

  return { daysUntil, displayDate, turningAge };
}

/**
 * Given a YYYY-MM-DD anniversary date, returns the next occurrence with years count.
 */
export function getNextAnniversary(anniversaryDate: string): { daysUntil: number; displayDate: string; years: number } | null {
  if (!anniversaryDate) return null;
  const parts = anniversaryDate.split('-');
  if (parts.length < 3) return null;
  const startYear = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let next = new Date(today.getFullYear(), month, day);
  if (next < today) next = new Date(today.getFullYear() + 1, month, day);

  const daysUntil = Math.ceil((next.getTime() - today.getTime()) / 86_400_000);
  const years = next.getFullYear() - startYear;
  const displayDate = `${day} ${MONTHS_SHORT[month]}`;

  return { daysUntil, displayDate, years };
}

/**
 * Days since an ISO date string. Returns null for empty/invalid string.
 */
export function daysSince(iso: string): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return Math.floor((Date.now() - d.getTime()) / 86_400_000);
}

/**
 * Convert ISO date to GEDCOM date format.
 * "1990-03-15" → "15 MAR 1990"
 * "1990-03"    → "MAR 1990"
 * "1990"       → "1990"
 */
export function isoToGedcomDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length === 1) return parts[0];
  const month = MONTHS_GEDCOM[parseInt(parts[1], 10) - 1] ?? '';
  if (parts.length === 2) return `${month} ${parts[0]}`;
  return `${parseInt(parts[2], 10)} ${month} ${parts[0]}`;
}

/**
 * Parse a GEDCOM date string to ISO.
 * "15 MAR 1990" → "1990-03-15"
 * "MAR 1990"    → "1990-03"
 * "1990"        → "1990"
 */
export function gedcomDateToIso(gedDate: string): string {
  const MONTHS: Record<string, string> = {
    JAN:'01',FEB:'02',MAR:'03',APR:'04',MAY:'05',JUN:'06',
    JUL:'07',AUG:'08',SEP:'09',OCT:'10',NOV:'11',DEC:'12',
  };
  const parts = gedDate.trim().toUpperCase().split(/\s+/);
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) {
    const [mon, yr] = parts;
    const m = MONTHS[mon];
    return m ? `${yr}-${m}` : yr;
  }
  const [day, mon, yr] = parts;
  const m = MONTHS[mon];
  return m ? `${yr}-${m}-${day.padStart(2, '0')}` : yr;
}
