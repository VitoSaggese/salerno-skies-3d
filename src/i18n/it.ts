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
};

export type Texts = typeof it;
