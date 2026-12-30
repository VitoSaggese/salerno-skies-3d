import { expect, it } from 'vitest';
import { chooseLanguage, LANGUAGES } from '../src/i18n/language';

it('takes the link, then the saved choice, then the browser, otherwise English', () => {
  expect(chooseLanguage('?lang=en', 'it', ['it-IT'])).toBe('en');
  expect(chooseLanguage('', 'it', ['en-US'])).toBe('it');
  expect(chooseLanguage('', null, ['fr-FR', 'it-IT', 'en'])).toBe('it');
  expect(chooseLanguage('?lang=xx', 'toString', ['de'])).toBe('en');
});

it('has the same texts in both languages, none empty', () => {
  const keys = (o: object, path = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${path}${k}.`) : [`${path}${k}${v === '' ? ' empty' : ''}`]));
  expect(keys(LANGUAGES.en).sort()).toEqual(keys(LANGUAGES.it).sort());
});
