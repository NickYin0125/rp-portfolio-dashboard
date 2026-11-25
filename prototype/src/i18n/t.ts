/**
 * t(): render a message id or a domain message descriptor in the active locale.
 * Typed values from the domain (durations, rates, times, dates, nested messages) are formatted here.
 */
import type { Msg, MsgValue } from '../domain/messages';
import { getIntl } from './intl';
import { formatBusinessDate, formatDurationMinutes, formatPp, formatRate, formatSignedPp, formatTime, formatWhen } from './format';

function resolve(v: MsgValue): string | number {
  if (typeof v !== 'object' || v === null) return v;
  switch (v.kind) {
    case 'dur':
      return formatDurationMinutes(v.minutes);
    case 'pct':
      return formatRate(v.rate, v.digits ?? 1);
    case 'pp':
      return v.signed ? formatSignedPp(v.value, v.digits ?? 1) : formatPp(v.value, v.digits ?? 1);
    case 'time':
      return formatTime(v.date);
    case 'when':
      return formatWhen(v.date, new Date());
    case 'bdate':
      return formatBusinessDate(v.iso);
    case 'msg':
      return t(v.msg);
    default:
      return '';
  }
}

export function t(m: Msg | string, values?: Record<string, MsgValue>): string {
  const id = typeof m === 'string' ? m : m.id;
  const raw = typeof m === 'string' ? values : { ...(m.values ?? {}), ...(values ?? {}) };
  const resolved: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(raw ?? {})) resolved[k] = resolve(v);
  return getIntl().formatMessage({ id }, resolved);
}
