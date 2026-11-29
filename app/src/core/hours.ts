// Öppettider (avsnitt 10, TID-01..05). Tid räknas i marknadsplatsens tidszon
// via Intl, så sommar- och vintertid hanteras automatiskt.
import type { Interval, Schedule } from './types';

export const ALWAYS: Schedule = { mode: 'always', week: {}, exceptions: [] };

export const DAY_NAMES = ['Söndag', 'Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag'];

interface LocalTime { date: string; weekday: number; minutes: number }

const fmtCache = new Map<string, Intl.DateTimeFormat>();
export function localTime(at: number, tz: string): LocalTime {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
    });
    fmtCache.set(tz, f);
  }
  const parts: Record<string, string> = {};
  for (const p of f.formatToParts(new Date(at))) parts[p.type] = p.value;
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: wd,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

const toMin = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + (m || 0);
};

function prevDate(date: string): string {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function intervalsFor(s: Schedule, date: string, weekday: number): Interval[] {
  const ex = s.exceptions.find((e) => e.date === date);
  if (ex) return ex.intervals;
  return s.week[weekday] ?? [];
}

/** Är just detta schema öppet vid tidpunkten? */
export function scheduleOpen(s: Schedule | undefined, at: number, tz: string): boolean {
  if (!s) return true;
  if (s.tempClosedUntil === 'manual') return false;
  if (typeof s.tempClosedUntil === 'number' && at < s.tempClosedUntil) return false;
  if (s.mode === 'always') return true;
  const lt = localTime(at, tz);
  for (const [a, b] of intervalsFor(s, lt.date, lt.weekday)) {
    const start = toMin(a), end = toMin(b);
    if (end > start ? lt.minutes >= start && lt.minutes < end : lt.minutes >= start) return true;
  }
  // Intervall från gårdagen som går över midnatt
  const yWeekday = (lt.weekday + 6) % 7;
  for (const [a, b] of intervalsFor(s, prevDate(lt.date), yWeekday)) {
    const start = toMin(a), end = toMin(b);
    if (end <= start && lt.minutes < end) return true;
  }
  return false;
}

/** Barn ärver förälderns tider och kan bara begränsa ytterligare (TID-02). */
export function effectiveOpen(chain: (Schedule | undefined)[], at: number, tz: string): boolean {
  return chain.every((s) => scheduleOpen(s, at, tz));
}

/** Nästa ändring (öppning eller stängning) inom 14 dagar, steg om 5 min. */
export function nextChange(chain: (Schedule | undefined)[], at: number, tz: string): { at: number; opens: boolean } | null {
  const step = 5 * 60_000;
  const now = effectiveOpen(chain, at, tz);
  let t = Math.ceil(at / step) * step;
  const end = at + 14 * 24 * 3600_000;
  for (; t < end; t += step) {
    if (effectiveOpen(chain, t, tz) !== now) return { at: t, opens: !now };
  }
  return null;
}

export function formatWhen(at: number, tz: string): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: tz, weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  }).format(new Date(at));
}

export function describeSchedule(s: Schedule | undefined): string {
  if (!s || s.mode === 'always') return 'Alltid öppet';
  const parts: string[] = [];
  for (let d = 1; d <= 7; d++) {
    const wd = d % 7;
    const iv = s.week[wd] ?? [];
    parts.push(`${DAY_NAMES[wd].slice(0, 3)} ${iv.length ? iv.map(([a, b]) => `${a}–${b}`).join(', ') : 'stängt'}`);
  }
  return parts.join(' · ');
}
