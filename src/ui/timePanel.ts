import { SPEEDS, TIME_ZONE } from '../config';
import type { Texts } from '../i18n/it';
import type { Store } from '../state';
import { fromInputValue, toInputValue, utcOffset, type Clock } from '../time/clock';

function create<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.textContent = text;
  return e;
}

export function createTimePanel(store: Store, clock: Clock, t: Texts): HTMLElement {
  const timeFormat = new Intl.DateTimeFormat(t.locale, { timeZone: TIME_ZONE, timeStyle: 'medium' });
  const dateFormat = new Intl.DateTimeFormat(t.locale, { timeZone: TIME_ZONE, dateStyle: 'full' });

  const panel = create('section', 'panel');
  panel.setAttribute('aria-label', t.salernoTime);
  const time = create('p', 'time');
  const date = create('p', 'date');
  const details = create('p', 'details');

  const label = create('label', 'field', t.dateAndTime);
  const input = create('input');
  input.type = 'datetime-local';
  input.min = '1900-01-01T00:00';
  input.max = '2100-12-31T23:59';
  input.addEventListener('change', () => {
    const instant = input.validity.valid ? fromInputValue(input.value) : null;
    if (instant !== null) clock.goTo(instant);
  });
  label.append(input);

  const nowButton = create('button', '', t.now);
  nowButton.type = 'button';
  nowButton.addEventListener('click', () => clock.goToNow());

  const controls = create('div', 'controls');
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', t.speed);
  const buttons = SPEEDS.map((speed) => {
    const { name, icon } = t.speeds[speed];
    const button = create('button');
    const symbol = create('span', 'icon', icon);
    symbol.setAttribute('aria-hidden', 'true');
    button.type = 'button';
    button.append(symbol, name);
    button.addEventListener('click', () => clock.setSpeed(speed));
    controls.append(button);
    return [speed, button] as const;
  });
  const effect = create('p', 'details effect');

  panel.append(create('h2', '', t.salernoTime), time, date, details, label, nowButton, controls, effect);

  store.subscribe(({ instant, live, speed }) => {
    const value = toInputValue(instant);
    const summer = utcOffset(instant) === 7_200_000;
    time.textContent = timeFormat.format(instant);
    date.textContent = dateFormat.format(instant);
    details.textContent = `${live ? t.live : t.chosenTime} · ${summer ? t.summerTime : t.standardTime}`;
    // Leave the field alone while the user is editing it
    if (document.activeElement !== input && input.value !== value) input.value = value;
    effect.textContent = t.speeds[speed].effect;
    for (const [s, button] of buttons) button.setAttribute('aria-pressed', String(s === speed));
  });

  return panel;
}
