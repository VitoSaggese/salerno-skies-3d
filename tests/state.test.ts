import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/state';

describe('store', () => {
  it('notifies at once and on every real change, until unsubscribed', () => {
    const store = createStore(0);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.update({ instant: 0 });
    expect(listener).toHaveBeenCalledTimes(1);
    store.update({ instant: 5 });
    expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ instant: 5 }));
    unsubscribe();
    store.update({ instant: 6 });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('rejects an invalid instant', () => {
    expect(() => createStore(0).update({ instant: NaN })).toThrow(RangeError);
  });
});

it('only time/clock.ts reads the device clock', () => {
  const files = import.meta.glob<string>('../src/**/*.ts', {
    query: '?raw', import: 'default', eager: true,
  });
  const offenders = Object.entries(files)
    .filter(([, text]) => /Date\.now|new Date\(\s*\)|performance\.now/.test(text))
    .map(([name]) => name);
  expect(offenders).toEqual(['../src/time/clock.ts']);
});
