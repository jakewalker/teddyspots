/** Display helpers. Pure — no I/O, no bindings, no clock. */

const MONTHS = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
];

/**
 * '2026-08-08' -> '8 AUG 2026'.
 *
 * Deliberately plain string formatting rather than Date/Intl: spot_date is a
 * calendar date, so parsing it into an instant and formatting it back in some
 * timezone is exactly the round-trip that shifts dates by a day.
 */
export function fmtDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return '';
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return '';
  return `${Number(m[3])} ${month} ${m[1]}`;
}

/**
 * Lookbook numbering: 1 -> "001". Widens past 999 rather than truncating.
 * The oldest spot is 001 and the count climbs, so a post's number never
 * changes once it's published.
 */
export function fmtNum(n: number): string {
  return String(n).padStart(3, '0');
}

/** Today in UTC as 'YYYY-MM-DD'. Only a fallback — the admin sends its own. */
export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}
