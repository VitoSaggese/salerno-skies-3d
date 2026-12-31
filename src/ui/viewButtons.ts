import type { ViewName } from '../camera/views';
import type { Texts } from '../i18n/it';

export function createViewButtons(container: HTMLElement, t: Texts, goTo: (view: ViewName) => void): void {
  container.setAttribute('aria-label', t.goTo);
  for (const [view, name] of Object.entries(t.views) as [ViewName, string][]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.addEventListener('click', () => goTo(view));
    container.append(button);
  }
}
