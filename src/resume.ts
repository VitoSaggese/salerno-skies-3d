import type { State, Store } from './state';

const KEY = 'resume';

export function suspend(state: Readonly<State>): void {
  const { instant, live, speed, view, skyMode, lightPollution, layers } = state;
  const choices = { speed, skyMode, lightPollution, layers, live, ...(live ? {} : { instant }) };
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ choices, view }));
  } catch {
    // storage blocked: start again from now
  }
}

// Works only once. The view is returned: the sky opens when it has loaded
export function resume(store: Store): State['view'] | null {
  try {
    const { choices, view } = JSON.parse(sessionStorage.getItem(KEY) ?? '') as { choices: Partial<State>; view: State['view'] };
    sessionStorage.removeItem(KEY);
    store.update(choices);
    return view;
  } catch {
    return null;
  }
}
