import { describe, expect, it } from 'vitest';
import { creaStato } from '../src/stato';
import {
  daCampo,
  daOraDiSalerno,
  istanteDellaNotte,
  oraDiSalerno,
  Orologio,
  perCampo,
  scartoDaUtc,
} from '../src/tempo/orologio';

const utc = (testo: string) => Date.parse(testo);
const ORA = 3_600_000;

describe('ora di Salerno', () => {
  it("d'inverno è UTC+1", () => {
    expect(perCampo(utc('2026-01-15T12:00:00Z'))).toBe('2026-01-15T13:00');
    expect(scartoDaUtc(utc('2026-01-15T12:00:00Z'))).toBe(ORA);
  });

  it("d'estate è UTC+2", () => {
    expect(perCampo(utc('2026-07-15T12:00:00Z'))).toBe('2026-07-15T14:00');
    expect(scartoDaUtc(utc('2026-07-15T12:00:00Z'))).toBe(2 * ORA);
  });

  it('cambia nel momento esatto del passaggio (01:00 UTC)', () => {
    expect(perCampo(utc('2026-03-29T00:59:00Z'))).toBe('2026-03-29T01:59');
    expect(perCampo(utc('2026-03-29T01:00:00Z'))).toBe('2026-03-29T03:00');
    expect(perCampo(utc('2026-10-25T00:59:00Z'))).toBe('2026-10-25T02:59');
    expect(perCampo(utc('2026-10-25T01:00:00Z'))).toBe('2026-10-25T02:00');
  });

  it('mezzanotte è 00 e non 24', () => {
    expect(oraDiSalerno(utc('2026-12-31T23:00:00Z'))).toEqual({
      anno: 2027, mese: 1, giorno: 1, ora: 0, minuto: 0, secondo: 0,
    });
  });
});

describe('da ora di Salerno a UTC', () => {
  it('inverno ed estate', () => {
    expect(daCampo('2026-01-15T13:00')).toBe(utc('2026-01-15T12:00:00Z'));
    expect(daCampo('2026-07-15T14:00')).toBe(utc('2026-07-15T12:00:00Z'));
  });

  it("l'ora ripetuta vale la prima volta, o la seconda su richiesta", () => {
    const o = { anno: 2026, mese: 10, giorno: 25, ora: 2, minuto: 30, secondo: 0 };
    expect(daOraDiSalerno(o)).toBe(utc('2026-10-25T00:30:00Z'));
    expect(daOraDiSalerno(o, true)).toBe(utc('2026-10-25T01:30:00Z'));
  });

  it("l'ora inesistente va avanti di un'ora", () => {
    expect(perCampo(daCampo('2026-03-29T02:30')!)).toBe('2026-03-29T03:30');
  });

  it('andata e ritorno per ogni ora del 2026, tranne quella ripetuta', () => {
    const errori: string[] = [];
    for (let t = utc('2026-01-01T00:00:00Z'); t < utc('2027-01-01T00:00:00Z'); t += ORA) {
      if (daCampo(perCampo(t)) !== t) errori.push(new Date(t).toISOString());
    }
    expect(errori).toEqual(['2026-10-25T01:00:00.000Z']);
  });

  it('rifiuta date inesistenti', () => {
    expect(daCampo('2026-02-30T10:00')).toBeNull();
    expect(daCampo('')).toBeNull();
  });
});

describe('notte', () => {
  it('le 02:00 della notte del 29 dicembre sono il 30 dicembre', () => {
    const notte = { anno: 2026, mese: 12, giorno: 29 };
    expect(perCampo(istanteDellaNotte(notte, 2))).toBe('2026-12-30T02:00');
    expect(perCampo(istanteDellaNotte(notte, 22, 15))).toBe('2026-12-29T22:15');
  });

  it("passa all'anno nuovo", () => {
    expect(perCampo(istanteDellaNotte({ anno: 2026, mese: 12, giorno: 31 }, 1))).toBe('2027-01-01T01:00');
  });
});

describe('Orologio', () => {
  function prepara() {
    let reale = utc('2026-12-29T20:00:00Z');
    const stato = creaStato(reale);
    const orologio = new Orologio(stato, () => reale);
    const passano = (ms: number) => {
      reale += ms;
      orologio.avanza();
    };
    return { stato, orologio, passano, reale: () => reale };
  }

  it('in diretta segue il presente, anche dopo una lunga pausa', () => {
    const { stato, passano, reale } = prepara();
    passano(5 * ORA);
    expect(stato.leggi().istante).toBe(reale());
  });

  it.each([0, 1, 600, 3600] as const)('a %i× avanza in proporzione', (v) => {
    const { stato, orologio, passano } = prepara();
    const inizio = utc('2026-07-01T20:00:00Z');
    orologio.vaiA(inizio);
    orologio.cambiaVelocita(v);
    passano(500);
    passano(500);
    expect(stato.leggi().istante - inizio).toBe(1000 * v);
  });

  it('la pausa ferma anche la diretta, poi si riparte da lì', () => {
    const { stato, orologio, passano, reale } = prepara();
    const fermo = reale();
    orologio.cambiaVelocita(0);
    passano(1000);
    expect(stato.leggi()).toMatchObject({ inDiretta: false, istante: fermo });
    orologio.cambiaVelocita(1);
    passano(1000);
    expect(stato.leggi().istante).toBe(fermo + 1000);
  });

  it('il tempo simulato non salta se la scheda resta nascosta', () => {
    const { stato, orologio, passano } = prepara();
    const inizio = utc('2026-07-01T20:00:00Z');
    orologio.vaiA(inizio);
    passano(5 * ORA);
    expect(stato.leggi().istante - inizio).toBe(1000);
  });

  it('accelerare esce dalla diretta, "Adesso" ci torna', () => {
    const { stato, orologio, passano, reale } = prepara();
    orologio.cambiaVelocita(600);
    passano(1000);
    expect(stato.leggi().inDiretta).toBe(false);
    expect(stato.leggi().istante).toBeGreaterThan(reale());
    orologio.vaiAdesso();
    expect(stato.leggi()).toMatchObject({ inDiretta: true, velocita: 1, istante: reale() });
  });
});
