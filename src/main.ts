import './style.css';
import { chooseLanguage, LANGUAGES } from './i18n/language';
import { resume } from './resume';
import { createStore } from './state';
import { safeStorage } from './storage';
import { Clock, now } from './time/clock';
import { setupLanguageLink } from './ui/languageLink';
import { createTimePanel } from './ui/timePanel';

const store = createStore(now());
const clock = new Clock(store);
resume(store);

const language = chooseLanguage(location.search, safeStorage()?.getItem('language') ?? null, navigator.languages);
const t = LANGUAGES[language];
document.documentElement.lang = language;
document.title = t.pageTitle;

const find = (id: string) => document.getElementById(id)!;
find('title').textContent = t.title;
find('subtitle').textContent = t.subtitle;
find('cityContent').append(createTimePanel(store, clock, t));
setupLanguageLink(find('language') as HTMLAnchorElement, language, store);

function frame(): void {
  clock.tick();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
