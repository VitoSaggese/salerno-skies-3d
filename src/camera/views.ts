import { Vector3 } from 'three';
import type { SceneData } from '../city/data';
import type { Texts } from '../i18n/it';
import type { View } from './flight';

export type ViewName = keyof Texts['views'];

export function createViews(places: SceneData['places']): Record<ViewName, View> {
  const point = (name: string) => {
    const p = places[name];
    if (!p) throw new Error(`Place missing in scene.json: ${name}`);
    return new Vector3(...p);
  };
  const cathedral = point('Duomo');
  const seafront = point('Lungomare');
  return {
    overview: { target: cathedral.clone().lerp(seafront, 0.4), distance: 2100, azimuth: 348, tilt: 24 },
    seafront: { target: seafront, distance: 650, azimuth: 305, tilt: 20 },
    oldTown: { target: cathedral, distance: 420, azimuth: 350, tilt: 38 },
    castle: { target: point('Castello di Arechi'), distance: 520, azimuth: 160, tilt: 22 },
    harbour: { target: point('Stazione Marittima'), distance: 700, azimuth: 20, tilt: 25 },
  };
}
