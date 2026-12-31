import './style.css';
import { chooseLanguage, LANGUAGES } from './i18n/language';
import { resume } from './resume';
import { createScene3d, NoWebgl, type Scene3d } from './scene3d';
import { createStore } from './state';
import { safeStorage } from './storage';
import { Clock, now } from './time/clock';
import { createLabels } from './ui/labels';
import { setupLanguageLink } from './ui/languageLink';
import { createTimePanel } from './ui/timePanel';
import { createViewButtons } from './ui/viewButtons';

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
find('otherSources').textContent = t.otherSources;
// On phones the panel starts closed, to show the city
if (matchMedia('(max-width: 40rem)').matches) find('cityBox').removeAttribute('open');
find('cityContent').append(createTimePanel(store, clock, t));
setupLanguageLink(find('language') as HTMLAnchorElement, language, store);

const container = find('scene');
const message = find('message');
message.textContent = t.loading;
let world: Scene3d | null = null;
let moveLabels: ReturnType<typeof createLabels> | null = null;

createScene3d(container).then(
  (scene) => {
    scene.canvas.tabIndex = 0;
    scene.canvas.setAttribute('role', 'application');
    scene.canvas.setAttribute('aria-label', t.scene);
    moveLabels = createLabels(find('labels'), scene.places);
    createViewButtons(find('views'), t, scene.goTo);
    message.hidden = true;
    world = scene;
  },
  (e: unknown) => {
    console.error(e);
    message.textContent = e instanceof NoWebgl ? t.noWebgl : t.dataError;
  },
);

function frame(time: number): void {
  clock.tick();
  if (world) {
    world.draw(time);
    moveLabels?.(world.camera, container.clientWidth, container.clientHeight);
    document.documentElement.dataset.ready = 'yes';
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
