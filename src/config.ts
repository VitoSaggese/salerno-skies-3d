export const TIME_ZONE = 'Europe/Rome'; // for everyone, even from other time zones

export const SPEEDS = [0, 1, 600, 3600] as const; // pause, normal, 10 minutes and 1 hour per second
export type Speed = (typeof SPEEDS)[number];

export const QUALITIES = ['low', 'medium', 'high'] as const;
export type Quality = (typeof QUALITIES)[number];
