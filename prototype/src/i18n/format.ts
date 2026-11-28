/**
 * Locale-aware formatting for dates, relative times, durations, numbers and percentage points.
 * Every helper reads the active locale, so a language switch re-renders with new formats.
 */
import { getIntl } from './intl';

const MIN_PER_HOUR = 60;
const MIN_PER_DAY = 1440;

const tm = (id: string, values?: Record<string, string | number>) => getIntl().formatMessage({ id }, values);

export function formatRate(rate: number | null | undefined, digits = 1): string {
  if (rate === null || rate === undefined) return '—';
  const pct = rate * 100;
  const factor = 10 ** digits;
  // Never round 99.96 % up to a misleading 100.0 %: anything short of 100 is floored at the limit.
  const shown = pct < 100 && Math.round(pct * factor) / factor >= 100 ? Math.floor(pct * factor) / factor : pct;
  return getIntl().formatNumber(shown / 100, { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Number part of a percentage-point value, with an explicit sign when `signed`. */
export function formatPpNumber(pp: number, digits = 1, signed = true): string {
  const v = Math.abs(pp) < 0.5 * 10 ** -digits ? 0 : pp;
  const n = getIntl().formatNumber(Math.abs(v), { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (!signed) return n;
  return v > 0 ? `+${n}` : v < 0 ? `−${n}` : `±${n}`;
}

export function formatPp(pp: number, digits = 1): string {
  return tm('unit.ppValue', { value: formatPpNumber(pp, digits, false) });
}

export function formatSignedPp(pp: number, digits = 2): string {
  return tm('unit.ppValue', { value: formatPpNumber(pp, digits, true) });
}

export function formatDurationMinutes(min: number): string {
  if (min < 1) return tm('duration.lessThanMinute');
  if (min < MIN_PER_HOUR) return tm('duration.minutes', { n: Math.round(min) });
  if (min < 2 * MIN_PER_DAY) return tm('duration.hours', { n: Math.round(min / MIN_PER_HOUR) });
  return tm('duration.days', { n: Math.round(min / MIN_PER_DAY) });
}

/** Compact age, e.g. "35m", "38h", "9d" (matches formatDurationMinutes/formatAgo 48h threshold). */
export function formatAgeShort(min: number | null): string {
  if (min === null) return '—';
  if (min < 1) return tm('age.now');
  if (min < MIN_PER_HOUR) return tm('age.minutes', { n: Math.round(min) });
  if (min < 2 * MIN_PER_DAY) return tm('age.hours', { n: Math.round(min / MIN_PER_HOUR) });
  return tm('age.days', { n: Math.round(min / MIN_PER_DAY) });
}

/** Locale-aware relative time: "2 hours ago", "2小时前", "2 小時前". */
export function formatAgo(from: Date | null, now: Date): string {
  if (!from) return '—';
  const min = (now.getTime() - from.getTime()) / 60000;
  if (min < 1) return tm('time.justNow');
  const intl = getIntl();
  if (min < MIN_PER_HOUR) return intl.formatRelativeTime(-Math.round(min), 'minute');
  if (min < 2 * MIN_PER_DAY) return intl.formatRelativeTime(-Math.round(min / MIN_PER_HOUR), 'hour');
  return intl.formatRelativeTime(-Math.round(min / MIN_PER_DAY), 'day');
}

export function formatTime(d: Date | null): string {
  return d ? getIntl().formatTime(d, { hour: '2-digit', minute: '2-digit', hour12: false }) : '—';
}

/** "Today 18:00", "Yesterday 02:10", "Mon 16 Nov 18:00" (localized). */
export function formatWhen(d: Date | null, now: Date): string {
  if (!d) return '—';
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const diffDays = Math.floor((startOfToday.getTime() - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  const t = formatTime(d);
  if (diffDays <= 0) return tm('time.today', { time: t });
  if (diffDays === 1) return tm('time.yesterday', { time: t });
  const date = getIntl().formatDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
  return tm('time.dateTime', { date, time: t });
}

export function formatFull(d: Date | null): string {
  return d
    ? getIntl().formatDate(d, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZoneName: 'short',
      })
    : '—';
}

/** Short calendar date, e.g. "24 Nov" / "11月24日". */
export function formatDay(d: Date): string {
  return getIntl().formatDate(d, { day: 'numeric', month: 'short' });
}

/** Business dates are calendar dates (no time zone), formatted without conversion. */
export function formatBusinessDate(iso: string | null): string {
  if (!iso) return '—';
  const [y, m, day] = iso.split('-').map(Number);
  return formatDay(new Date(y, m - 1, day));
}

export function formatInt(n: number): string {
  return getIntl().formatNumber(n);
}

export function formatRunDuration(start: Date, end: Date | null): string {
  if (!end) return '—';
  const min = (end.getTime() - start.getTime()) / 60000;
  if (min < 1) return tm('runDuration.seconds', { n: Math.max(1, Math.round(min * 60)) });
  if (min < 60) return tm('runDuration.minutes', { n: Math.round(min) });
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? tm('runDuration.hoursMinutes', { h, m }) : tm('runDuration.hours', { h });
}
