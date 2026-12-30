import type { Language } from '../i18n/language';
import { suspend } from '../resume';
import type { Store } from '../state';
import { safeStorage } from '../storage';

// Changing language reloads the page, but keeps the chosen time and view
export function setupLanguageLink(link: HTMLAnchorElement, current: Language, store: Store): void {
  const other = current === 'it' ? 'en' : 'it';
  link.textContent = other === 'en' ? 'English' : 'Italiano';
  link.lang = link.hreflang = other;
  link.href = `?lang=${other}`;
  link.addEventListener('click', () => {
    suspend(store.get());
    try {
      safeStorage()?.setItem('language', other);
    } catch {
      // storage full: the link is enough
    }
  });
}
