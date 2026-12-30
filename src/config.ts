export const FUSO = 'Europe/Rome'; // vale per tutti, anche da altri fusi

export const VELOCITA = [1, 60, 600] as const;
export type Velocita = (typeof VELOCITA)[number];

export const QUALITA = ['bassa', 'media', 'alta'] as const;
export type Qualita = (typeof QUALITA)[number];
