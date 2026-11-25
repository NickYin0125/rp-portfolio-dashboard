/**
 * Language-independent message descriptors.
 *
 * The domain layer never produces display text. It returns `{ id, values }`; the UI resolves the
 * id against the active locale (src/i18n) and formats typed values (durations, percentages,
 * times, dates) at render time, so switching language never leaves stale strings behind.
 */

export type MsgValue =
  | string
  | number
  | { kind: 'dur'; minutes: number }
  | { kind: 'pct'; rate: number | null; digits?: number }
  | { kind: 'pp'; value: number; digits?: number; signed?: boolean }
  | { kind: 'time'; date: Date }
  | { kind: 'when'; date: Date | null }
  | { kind: 'bdate'; iso: string | null }
  | { kind: 'msg'; msg: Msg };

export interface Msg {
  id: string;
  values?: Record<string, MsgValue>;
}

export const msg = (id: string, values?: Record<string, MsgValue>): Msg => ({ id, values });

/** Duration in minutes, e.g. "18 min" / "18 分钟". */
export const dur = (minutes: number): MsgValue => ({ kind: 'dur', minutes });
/** Ratio 0..1 shown as a percentage (never rounded up to 100 %). */
export const pct = (rate: number | null, digits = 1): MsgValue => ({ kind: 'pct', rate, digits });
/** Percentage points. */
export const pp = (value: number, digits = 1, signed = false): MsgValue => ({ kind: 'pp', value, digits, signed });
/** Clock time, e.g. "18:57". */
export const time = (date: Date): MsgValue => ({ kind: 'time', date });
/** "Today 18:00", "Yesterday 02:10", "Mon 16 Nov 18:00". */
export const when = (date: Date | null): MsgValue => ({ kind: 'when', date });
/** Business date (calendar date, no time zone). */
export const bdate = (iso: string | null): MsgValue => ({ kind: 'bdate', iso });
/** A nested message. */
export const nested = (m: Msg): MsgValue => ({ kind: 'msg', msg: m });
