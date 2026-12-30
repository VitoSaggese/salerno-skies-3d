import { describe, expect, it, vi } from 'vitest';
import { creaStato } from '../src/stato';

describe('stato', () => {
  it('avvisa subito e a ogni vera modifica, finché si ascolta', () => {
    const stato = creaStato(0);
    const ascoltatore = vi.fn();
    const smetti = stato.ascolta(ascoltatore);
    stato.aggiorna({ istante: 0 });
    expect(ascoltatore).toHaveBeenCalledTimes(1);
    stato.aggiorna({ istante: 5 });
    expect(ascoltatore).toHaveBeenLastCalledWith(expect.objectContaining({ istante: 5 }));
    smetti();
    stato.aggiorna({ istante: 6 });
    expect(ascoltatore).toHaveBeenCalledTimes(2);
  });

  it('rifiuta un istante non valido', () => {
    expect(() => creaStato(0).aggiorna({ istante: NaN })).toThrow(RangeError);
  });
});

it("solo tempo/orologio.ts legge l'orologio del dispositivo", () => {
  const file = import.meta.glob<string>('../src/**/*.ts', {
    query: '?raw', import: 'default', eager: true,
  });
  const colpevoli = Object.entries(file)
    .filter(([, testo]) => /Date\.now|new Date\(\s*\)|performance\.now/.test(testo))
    .map(([nome]) => nome);
  expect(colpevoli).toEqual(['../src/tempo/orologio.ts']);
});
