import { describe, expect, it } from 'vitest';
import { createStore } from '../src/state';
import {
  Clock,
  fromInputValue,
  fromSalernoTime,
  nightInstant,
  toInputValue,
  toSalernoTime,
  utcOffset,
} from '../src/time/clock';

const utc = (text: string) => Date.parse(text);
const HOUR = 3_600_000;

describe('Salerno time', () => {
  it('is UTC+1 in winter', () => {
    expect(toInputValue(utc('2026-01-15T12:00:00Z'))).toBe('2026-01-15T13:00');
    expect(utcOffset(utc('2026-01-15T12:00:00Z'))).toBe(HOUR);
  });

  it('is UTC+2 in summer', () => {
    expect(toInputValue(utc('2026-07-15T12:00:00Z'))).toBe('2026-07-15T14:00');
    expect(utcOffset(utc('2026-07-15T12:00:00Z'))).toBe(2 * HOUR);
  });

  it('changes at the exact moment (01:00 UTC)', () => {
    expect(toInputValue(utc('2026-03-29T00:59:00Z'))).toBe('2026-03-29T01:59');
    expect(toInputValue(utc('2026-03-29T01:00:00Z'))).toBe('2026-03-29T03:00');
    expect(toInputValue(utc('2026-10-25T00:59:00Z'))).toBe('2026-10-25T02:59');
    expect(toInputValue(utc('2026-10-25T01:00:00Z'))).toBe('2026-10-25T02:00');
  });

  it('shows midnight as 00, not 24', () => {
    expect(toSalernoTime(utc('2026-12-31T23:00:00Z'))).toEqual({
      year: 2027, month: 1, day: 1, hour: 0, minute: 0, second: 0,
    });
  });
});

describe('from Salerno time to UTC', () => {
  it('works in winter and summer', () => {
    expect(fromInputValue('2026-01-15T13:00')).toBe(utc('2026-01-15T12:00:00Z'));
    expect(fromInputValue('2026-07-15T14:00')).toBe(utc('2026-07-15T12:00:00Z'));
  });

  it('takes the first repeated hour, or the second on request', () => {
    const t = { year: 2026, month: 10, day: 25, hour: 2, minute: 30, second: 0 };
    expect(fromSalernoTime(t)).toBe(utc('2026-10-25T00:30:00Z'));
    expect(fromSalernoTime(t, true)).toBe(utc('2026-10-25T01:30:00Z'));
  });

  it('moves a missing hour one hour ahead', () => {
    expect(toInputValue(fromInputValue('2026-03-29T02:30')!)).toBe('2026-03-29T03:30');
  });

  it('round-trips every hour of 2026, except the repeated one', () => {
    const errors: string[] = [];
    for (let t = utc('2026-01-01T00:00:00Z'); t < utc('2027-01-01T00:00:00Z'); t += HOUR) {
      if (fromInputValue(toInputValue(t)) !== t) errors.push(new Date(t).toISOString());
    }
    expect(errors).toEqual(['2026-10-25T01:00:00.000Z']);
  });

  it('rejects dates that do not exist', () => {
    expect(fromInputValue('2026-02-30T10:00')).toBeNull();
    expect(fromInputValue('')).toBeNull();
  });
});

describe('night', () => {
  it('puts 02:00 on the night of 29 December on 30 December', () => {
    const night = { year: 2026, month: 12, day: 29 };
    expect(toInputValue(nightInstant(night, 2))).toBe('2026-12-30T02:00');
    expect(toInputValue(nightInstant(night, 22, 15))).toBe('2026-12-29T22:15');
  });

  it('crosses into the new year', () => {
    expect(toInputValue(nightInstant({ year: 2026, month: 12, day: 31 }, 1))).toBe('2027-01-01T01:00');
  });
});

describe('Clock', () => {
  function setup() {
    let real = utc('2026-12-29T20:00:00Z');
    const store = createStore(real);
    const clock = new Clock(store, () => real);
    const pass = (ms: number) => {
      real += ms;
      clock.tick();
    };
    return { store, clock, pass, real: () => real };
  }

  it('follows the present when live, even after a long pause', () => {
    const { store, pass, real } = setup();
    pass(5 * HOUR);
    expect(store.get().instant).toBe(real());
  });

  it.each([0, 1, 600, 3600] as const)('advances in proportion at %i×', (speed) => {
    const { store, clock, pass } = setup();
    const start = utc('2026-07-01T20:00:00Z');
    clock.goTo(start);
    clock.setSpeed(speed);
    pass(500);
    pass(500);
    expect(store.get().instant - start).toBe(1000 * speed);
  });

  it('pauses live time too, then resumes from there', () => {
    const { store, clock, pass, real } = setup();
    const stopped = real();
    clock.setSpeed(0);
    pass(1000);
    expect(store.get()).toMatchObject({ live: false, instant: stopped });
    clock.setSpeed(1);
    pass(1000);
    expect(store.get().instant).toBe(stopped + 1000);
  });

  it('does not jump when the tab has been hidden', () => {
    const { store, clock, pass } = setup();
    const start = utc('2026-07-01T20:00:00Z');
    clock.goTo(start);
    pass(5 * HOUR);
    expect(store.get().instant - start).toBe(1000);
  });

  it('leaves live mode when sped up, and goes back with goToNow', () => {
    const { store, clock, pass, real } = setup();
    clock.setSpeed(600);
    pass(1000);
    expect(store.get().live).toBe(false);
    expect(store.get().instant).toBeGreaterThan(real());
    clock.goToNow();
    expect(store.get()).toMatchObject({ live: true, speed: 1, instant: real() });
  });
});
