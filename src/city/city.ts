import { Group, Mesh, MeshLambertMaterial } from 'three';
import { createBridges } from './bridges';
import { buildingsGeometry } from './buildings';
import { loadGrid, loadJson, type Building, type SceneData } from './data';
import { createFurniture, type Furniture } from './furniture';
import type { Grid } from './grid';
import { loadLandmarks } from './landmarks';
import { createPaint, type Paint } from './paint';
import { createSea } from './sea';
import { createSigns, type Signs } from './signs';
import { createTerrain } from './terrain';
import { createTrees } from './trees';

export interface City {
  group: Group;
  terrain: Grid;
  places: SceneData['places'];
}

export async function loadCity(): Promise<City> {
  const data = await loadJson<SceneData>('scene.json');
  const material = new MeshLambertMaterial({ vertexColors: true });
  const [terrain, background, trees, furniture, signs, landmarks, ...tiles] = await Promise.all([
    loadGrid(data.terrain),
    loadGrid(data.background),
    loadJson<number[]>('trees.json'),
    loadJson<Furniture>('furniture.json'),
    loadJson<Signs & Paint>('signs.json'),
    loadLandmarks(material),
    ...data.buildings.map(({ file }) => loadJson<Building[]>(file)),
  ]);
  const replaced = new Set(landmarks.flatMap((l) => l.replaces));
  const group = new Group().add(
    createTerrain(terrain, background, data.ground),
    createSea(),
    createBridges(data.bridges),
    createTrees(trees, terrain),
    createFurniture(furniture, terrain),
    createPaint(signs, terrain),
    createSigns(signs, terrain),
    ...landmarks.map((l) => l.mesh),
    ...tiles.map((tile) => new Mesh(buildingsGeometry(tile.filter((b) => !replaced.has(b.id))), material)),
  );
  return { group, terrain, places: data.places };
}
