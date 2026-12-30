import { en } from './en';
import { it, type Texts } from './it';

export const LANGUAGES = { it, en } satisfies Record<string, Texts>;
export type Language = keyof typeof LANGUAGES;

const isLanguage = (l: string | null | undefined): l is Language => !!l && Object.hasOwn(LANGUAGES, l);

// The link first (?lang=en), then the saved choice, then the browser. English for everyone else
export function chooseLanguage(query: string, saved: string | null, preferred: readonly string[]): Language {
  const candidates = [new URLSearchParams(query).get('lang'), saved, ...preferred.map((p) => p.slice(0, 2).toLowerCase())];
  return candidates.find(isLanguage) ?? 'en';
}
