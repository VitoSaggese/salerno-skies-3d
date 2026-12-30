import { TIME_ZONE, type Speed } from '../config';
import type { Store } from '../state';

export interface LocalTime {
  year: number;
  month: number; // 1 to 12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export type Day = Pick<LocalTime, 'year' | 'month' | 'day'>;

const DAY_MS = 86_400_000;
const MAX_STEP_MS = 1000; // simulated time stops while the tab is hidden

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

// The only place that reads the device clock
export function now(): number {
  return Date.now();
}

export function toSalernoTime(instant: number): LocalTime {
  const fields: Record<string, number> = {};
  for (const { type, value } of formatter.formatToParts(instant)) fields[type] = Number(value);
  return {
    year: fields.year!,
    month: fields.month!,
    day: fields.day!,
    hour: fields.hour!,
    minute: fields.minute!,
    second: fields.second!,
  };
}

function asUtc(t: LocalTime): number {
  return Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
}

// Offset from UTC in ms
export function utcOffset(instant: number): number {
  return asUtc(toSalernoTime(instant)) - Math.floor(instant / 1000) * 1000;
}

// Clock changes: a repeated hour means the first one (or the second on request), a missing hour moves one hour ahead
export function fromSalernoTime(t: LocalTime, second = false): number {
  const utc = asUtc(t);
  const read = new Date(utc);
  if (
    read.getUTCFullYear() !== t.year ||
    read.getUTCMonth() !== t.month - 1 ||
    read.getUTCDate() !== t.day ||
    read.getUTCHours() !== t.hour ||
    read.getUTCMinutes() !== t.minute ||
    read.getUTCSeconds() !== t.second
  ) {
    throw new RangeError('Invalid date or time');
  }
  const before = utcOffset(utc - DAY_MS);
  const after = utcOffset(utc + DAY_MS);
  const candidates = [utc - before, utc - after].filter((i) => i + utcOffset(i) === utc);
  return (second ? candidates.at(-1) : candidates[0]) ?? utc - before;
}

// 02:00 on the night of 29 December is already 30 December
export function nightInstant(night: Day, hour: number, minute = 0): number {
  const d = new Date(Date.UTC(night.year, night.month - 1, night.day + (hour < 12 ? 1 : 0)));
  return fromSalernoTime({
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour,
    minute,
    second: 0,
  });
}

const pad = (n: number, length = 2) => String(n).padStart(length, '0');

// To and from <input type="datetime-local">
export function toInputValue(instant: number): string {
  const t = toSalernoTime(instant);
  return `${pad(t.year, 4)}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(t.minute)}`;
}

export function fromInputValue(text: string): number | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d))?/.exec(text);
  if (!m) return null;
  const [year, month, day, hour, minute, second] = m.slice(1).map((v) => Number(v ?? 0));
  try {
    return fromSalernoTime({
      year: year!,
      month: month!,
      day: day!,
      hour: hour!,
      minute: minute!,
      second: second!,
    });
  } catch {
    return null;
  }
}

export class Clock {
  private last: number;

  constructor(
    private readonly store: Store,
    private readonly read: () => number = now, // replaced in tests
  ) {
    this.last = read();
  }

  // On every frame
  tick(): void {
    const time = this.read();
    const elapsed = Math.min(Math.max(time - this.last, 0), MAX_STEP_MS);
    this.last = time;
    const { live, instant, speed } = this.store.get();
    this.store.update({ instant: live ? time : instant + elapsed * speed });
  }

  goToNow(): void {
    this.last = this.read();
    this.store.update({ instant: this.last, live: true, speed: 1 });
  }

  goTo(instant: number): void {
    this.last = this.read();
    this.store.update({ instant, live: false });
  }

  setSpeed(speed: Speed): void {
    const { live } = this.store.get();
    this.store.update({ speed, live: live && speed === 1 });
  }
}
