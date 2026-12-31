import type { Texts } from './it';

export const en: Texts = {
  locale: 'en-GB',
  title: 'Salerno Skies',
  subtitle: 'The city in 3D, by day and by night',
  pageTitle: 'Salerno Skies: Salerno in 3D',
  salernoTime: 'Salerno time',
  summerTime: 'summer time',
  standardTime: 'standard time',
  dateAndTime: 'Date and time',
  now: 'Now',
  speed: 'Speed',
  speeds: {
    0: { name: 'Pause', icon: '❚❚', effect: 'Time is stopped' },
    1: { name: 'Normal', icon: '▶', effect: 'Time runs normally' },
    600: { name: 'Fast', icon: '▶▶', effect: '1 second = 10 minutes' },
    3600: { name: 'Timelapse', icon: '▶▶▶', effect: '1 second = 1 hour' },
  },
  live: 'Live',
  chosenTime: 'Chosen time',
  loading: 'Loading the city…',
  noWebgl:
    'This device or browser cannot show 3D (WebGL is not available). Try updating the browser or turning on graphics acceleration.',
  dataError: 'The city could not be loaded. Check your connection and reload the page.',
  scene: 'Salerno in 3D. Arrow keys to move, Shift and arrows to rotate, plus and minus to zoom.',
  goTo: 'Go to',
  views: {
    overview: 'Overview',
    seafront: 'Seafront',
    oldTown: 'Old town',
    castle: 'Castle',
    harbour: 'Harbour',
  },
  otherSources: 'Other sources',
};
