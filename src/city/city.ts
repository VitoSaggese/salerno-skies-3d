import { Group, Mesh, MeshLambertMaterial } from 'three';
import { createBridges } from './bridges';
import { buildingsGeometry } from './buildings';
import { loadGrid, loadJson, type Building, type SceneData } from './data';
import type { Grid } from './grid';
import { createSea } from './sea';
import { createTerrain } from './terrain';
import { createTrees } from './trees';

export interface City {
  group: Group;
  terrain: Grid;
  places: SceneData['places'];
}

export async function loadCity(): Promise<City> {
  const data = await loadJson<SceneData>('scene.json');
  const [terrain, background, trees, ...tiles] = await Promise.all([
    loadGrid(data.terrain),
    loadGrid(data.background),
    loadJson<number[]>('trees.json'),
    ...data.buildings.map(({ file }) => loadJson<Building[]>(file)),
  ]);
  const material = new MeshLambertMaterial({ vertexColors: true });
  const group = new Group().add(
    createTerrain(terrain, background, data.ground),
    createSea(),
    createBridges(data.bridges),
    createTrees(trees, terrain),
    ...tiles.map((tile) => new Mesh(buildingsGeometry(tile), material)),
  );
  return { group, terrain, places: data.places };
}
