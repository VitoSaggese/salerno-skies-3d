export const FUSO = 'Europe/Rome'; // vale per tutti, anche da altri fusi

export const VELOCITA = [0, 1, 600, 3600] as const; // pausa, normale, 10 minuti e 1 ora al secondo
export type Velocita = (typeof VELOCITA)[number];

export const QUALITA = ['bassa', 'media', 'alta'] as const;
export type Qualita = (typeof QUALITA)[number];
