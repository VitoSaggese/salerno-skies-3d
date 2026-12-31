// Site texts. For another language: a file with the same type, added to language.ts
export const it = {
  locale: 'it-IT',
  title: 'Salerno Skies',
  subtitle: 'La città in 3D, di giorno e di notte',
  pageTitle: 'Salerno Skies: Salerno in 3D',
  salernoTime: 'Ora di Salerno',
  summerTime: 'ora legale',
  standardTime: 'ora solare',
  dateAndTime: 'Data e ora',
  now: 'Adesso',
  speed: 'Velocità',
  speeds: {
    0: { name: 'Pausa', icon: '❚❚', effect: 'Il tempo è fermo' },
    1: { name: 'Normale', icon: '▶', effect: 'Il tempo scorre normale' },
    600: { name: 'Veloce', icon: '▶▶', effect: '1 secondo = 10 minuti' },
    3600: { name: 'Timelapse', icon: '▶▶▶', effect: '1 secondo = 1 ora' },
  },
  live: 'In diretta',
  chosenTime: 'Tempo scelto',
  loading: 'Carico la città…',
  noWebgl:
    'Questo dispositivo o browser non riesce a mostrare il 3D (WebGL non disponibile). Prova ad aggiornare il browser o ad attivare l’accelerazione grafica.',
  dataError: 'Non riesco a caricare la città. Controlla la connessione e ricarica la pagina.',
  scene: 'Salerno in 3D. Frecce per spostarsi, Maiusc e frecce per ruotare, più e meno per avvicinarsi.',
  goTo: 'Vai a',
  views: {
    overview: 'Insieme',
    seafront: 'Lungomare',
    oldTown: 'Centro storico',
    castle: 'Castello',
    harbour: 'Porto',
  },
  otherSources: 'Altre fonti',
};

export type Texts = typeof it;
