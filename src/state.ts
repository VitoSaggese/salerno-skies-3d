import type { Quality, Speed } from './config';

export interface State {
  instant: number; // UTC ms, the only source of time
  live: boolean; // follows the present
  speed: Speed;
  view: 'city' | 'sky';
  skyMode: 'real' | 'planetarium';
  lightPollution: number; // 1 = city, 0 = pristine sky
  quality: Quality;
  autoQuality: boolean; // drops by itself when rendering is slow
  layers: Readonly<Record<Layer, boolean>>;
}

export type Layer =
  | 'lines'
  | 'names'
  | 'boundaries'
  | 'nebulae'
  | 'planets'
  | 'milkyWay'
  | 'cardinalPoints'
  | 'grid';

// Planetarium mode only applies while looking at the sky
export const inPlanetarium = (s: Readonly<State>): boolean => s.view === 'sky' && s.skyMode === 'planetarium';

export type Listener = (state: Readonly<State>) => void;

export interface Store {
  get(): Readonly<State>;
  update(changes: Partial<State>): void;
  subscribe(listener: Listener): () => void; // returns the function to unsubscribe
}

export function createStore(instant: number): Store {
  let state: Readonly<State> = {
    instant,
    live: true,
    speed: 1,
    view: 'city',
    skyMode: 'real',
    lightPollution: 1,
    quality: 'medium',
    autoQuality: true,
    layers: {
      lines: true,
      names: true,
      boundaries: false,
      nebulae: true,
      planets: true,
      milkyWay: true,
      cardinalPoints: true,
      grid: false,
    },
  };
  const listeners = new Set<Listener>();

  return {
    get: () => state,
    update(changes) {
      if (changes.instant !== undefined && !Number.isFinite(changes.instant)) {
        throw new RangeError('Invalid instant');
      }
      const keys = Object.keys(changes) as (keyof State)[];
      if (keys.every((k) => Object.is(state[k], changes[k]))) return;
      state = { ...state, ...changes };
      for (const listener of listeners) listener(state);
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
  };
}
