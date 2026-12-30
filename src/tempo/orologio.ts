import { FUSO, type Velocita } from '../config';
import type { ArchivioStato } from '../stato';

export interface OraLocale {
  anno: number;
  mese: number; // da 1 a 12
  giorno: number;
  ora: number;
  minuto: number;
  secondo: number;
}

export type Giorno = Pick<OraLocale, 'anno' | 'mese' | 'giorno'>;

const GIORNO_MS = 86_400_000;
const PASSO_MASSIMO_MS = 1000; // con la scheda nascosta il tempo simulato si ferma

const lettore = new Intl.DateTimeFormat('en-GB', {
  timeZone: FUSO,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

// Unico punto che legge l'orologio del dispositivo
export function adesso(): number {
  return Date.now();
}

export function oraDiSalerno(istante: number): OraLocale {
  const campi: Record<string, number> = {};
  for (const { type, value } of lettore.formatToParts(istante)) campi[type] = Number(value);
  return {
    anno: campi.year!,
    mese: campi.month!,
    giorno: campi.day!,
    ora: campi.hour!,
    minuto: campi.minute!,
    secondo: campi.second!,
  };
}

function comeUtc(o: OraLocale): number {
  return Date.UTC(o.anno, o.mese - 1, o.giorno, o.ora, o.minuto, o.secondo);
}

// Differenza da UTC in ms
export function scartoDaUtc(istante: number): number {
  return comeUtc(oraDiSalerno(istante)) - Math.floor(istante / 1000) * 1000;
}

// Cambi d'ora: se è ripetuta vale la prima (o la seconda su richiesta), se non esiste si va avanti di un'ora
export function daOraDiSalerno(o: OraLocale, seconda = false): number {
  const utc = comeUtc(o);
  const letto = new Date(utc);
  if (
    letto.getUTCFullYear() !== o.anno ||
    letto.getUTCMonth() !== o.mese - 1 ||
    letto.getUTCDate() !== o.giorno ||
    letto.getUTCHours() !== o.ora ||
    letto.getUTCMinutes() !== o.minuto ||
    letto.getUTCSeconds() !== o.secondo
  ) {
    throw new RangeError('Data o ora non valida');
  }
  const prima = scartoDaUtc(utc - GIORNO_MS);
  const dopo = scartoDaUtc(utc + GIORNO_MS);
  const candidati = [utc - prima, utc - dopo].filter((t) => t + scartoDaUtc(t) === utc);
  return (seconda ? candidati.at(-1) : candidati[0]) ?? utc - prima;
}

// Le 02:00 della notte del 29 dicembre sono il 30 dicembre
export function istanteDellaNotte(notte: Giorno, ora: number, minuto = 0): number {
  const d = new Date(Date.UTC(notte.anno, notte.mese - 1, notte.giorno + (ora < 12 ? 1 : 0)));
  return daOraDiSalerno({
    anno: d.getUTCFullYear(),
    mese: d.getUTCMonth() + 1,
    giorno: d.getUTCDate(),
    ora,
    minuto,
    secondo: 0,
  });
}

const due = (n: number) => String(n).padStart(2, '0');

// Da e per <input type="datetime-local">
export function perCampo(istante: number): string {
  const o = oraDiSalerno(istante);
  const anno = String(o.anno).padStart(4, '0');
  return `${anno}-${due(o.mese)}-${due(o.giorno)}T${due(o.ora)}:${due(o.minuto)}`;
}

export function daCampo(testo: string): number | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d))?/.exec(testo);
  if (!m) return null;
  const [anno, mese, giorno, ora, minuto, secondo] = m.slice(1).map((v) => Number(v ?? 0));
  try {
    return daOraDiSalerno({
      anno: anno!,
      mese: mese!,
      giorno: giorno!,
      ora: ora!,
      minuto: minuto!,
      secondo: secondo!,
    });
  } catch {
    return null;
  }
}

export class Orologio {
  private ultimo: number;

  constructor(
    private readonly stato: ArchivioStato,
    private readonly leggi: () => number = adesso, // sostituito nei test
  ) {
    this.ultimo = leggi();
  }

  // A ogni fotogramma
  avanza(): void {
    const ora = this.leggi();
    const passato = Math.min(Math.max(ora - this.ultimo, 0), PASSO_MASSIMO_MS);
    this.ultimo = ora;
    const { inDiretta, istante, velocita } = this.stato.leggi();
    this.stato.aggiorna({ istante: inDiretta ? ora : istante + passato * velocita });
  }

  vaiAdesso(): void {
    this.ultimo = this.leggi();
    this.stato.aggiorna({ istante: this.ultimo, inDiretta: true, velocita: 1 });
  }

  vaiA(istante: number): void {
    this.ultimo = this.leggi();
    this.stato.aggiorna({ istante, inDiretta: false });
  }

  cambiaVelocita(velocita: Velocita): void {
    const { inDiretta } = this.stato.leggi();
    this.stato.aggiorna({ velocita, inDiretta: inDiretta && velocita === 1 });
  }
}
