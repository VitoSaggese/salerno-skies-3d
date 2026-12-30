import type { Qualita, Velocita } from './config';

export interface Stato {
  istante: number; // ms UTC, unica fonte del tempo
  inDiretta: boolean; // segue il presente
  velocita: Velocita;
  vista: 'citta' | 'cielo';
  visione: 'reale' | 'planetario';
  inquinamento: number; // luminoso: 1 = città, 0 = cielo incontaminato
  qualita: Qualita;
  qualitaAutomatica: boolean; // si abbassa da sola se il disegno è lento
  livelli: Readonly<Record<Livello, boolean>>;
}

export type Livello =
  | 'linee'
  | 'nomi'
  | 'confini'
  | 'nebulose'
  | 'pianeti'
  | 'viaLattea'
  | 'puntiCardinali'
  | 'griglia';

// Il planetario vale solo guardando il cielo
export const inPlanetario = (s: Readonly<Stato>): boolean => s.vista === 'cielo' && s.visione === 'planetario';

export type Ascoltatore = (stato: Readonly<Stato>) => void;

export interface ArchivioStato {
  leggi(): Readonly<Stato>;
  aggiorna(modifiche: Partial<Stato>): void;
  ascolta(ascoltatore: Ascoltatore): () => void; // restituisce la funzione per smettere
}

export function creaStato(istante: number): ArchivioStato {
  let stato: Readonly<Stato> = {
    istante,
    inDiretta: true,
    velocita: 1,
    vista: 'citta',
    visione: 'reale',
    inquinamento: 1,
    qualita: 'media',
    qualitaAutomatica: true,
    livelli: {
      linee: true,
      nomi: true,
      confini: false,
      nebulose: true,
      pianeti: true,
      viaLattea: true,
      puntiCardinali: true,
      griglia: false,
    },
  };
  const ascoltatori = new Set<Ascoltatore>();

  return {
    leggi: () => stato,
    aggiorna(modifiche) {
      if (modifiche.istante !== undefined && !Number.isFinite(modifiche.istante)) {
        throw new RangeError('Istante non valido');
      }
      const chiavi = Object.keys(modifiche) as (keyof Stato)[];
      if (chiavi.every((k) => Object.is(stato[k], modifiche[k]))) return;
      stato = { ...stato, ...modifiche };
      for (const a of ascoltatori) a(stato);
    },
    ascolta(ascoltatore) {
      ascoltatori.add(ascoltatore);
      ascoltatore(stato);
      return () => ascoltatori.delete(ascoltatore);
    },
  };
}
