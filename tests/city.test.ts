import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Grid } from '../src/city/grid';
import { paintGeometry } from '../src/city/paint';

interface Building { id: string; rings: number[][]; base: number; top: number; method: string }

const read = (file: string) => readFileSync(new URL(`../public/data/${file}`, import.meta.url));
const scene = JSON.parse(read('scene.json').toString());
const buildings: Building[] = scene.buildings.flatMap((t: { file: string }) => JSON.parse(read(t.file).toString()));
const terrain = read(scene.terrain.file);
const signs = JSON.parse(read('signs.json').toString());
const furniture: Record<string, number[][]> = JSON.parse(read('furniture.json').toString());

// Height in metres between the four nearest terrain points
function ground(x: number, z: number): number {
  const { x0, z0, nx, step } = scene.terrain;
  const [fx, fz] = [(x - x0) / step, (z - z0) / step];
  const [j, i] = [Math.floor(fx), Math.floor(fz)];
  const [u, v] = [fx - j, fz - i];
  const at = (row: number, col: number) => terrain.readInt16LE((row * nx + col) * 2) / 10;
  return (at(i, j) * (1 - u) + at(i, j + 1) * u) * (1 - v) + (at(i + 1, j) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

it('has one height for every grid point', () => {
  for (const { file, nx, nz } of [scene.terrain, scene.background]) expect(read(file).length).toBe(nx * nz * 2);
});

it('says how each building height was found', () => {
  expect(buildings.length).toBeGreaterThan(1000);
  expect(buildings.filter((b) => !['osm', 'lidar', 'levels', 'default'].includes(b.method))).toEqual([]);
});

it('has no floating or buried buildings', () => {
  const wrong = buildings.filter(({ rings, base, top }) => {
    const outline = rings[0]!;
    for (let i = 0; i < outline.length; i += 2) {
      const h = ground(outline[i]! / 10, outline[i + 1]! / 10);
      if (base > h || top < h + 2) return true;
    }
    return false;
  });
  expect(wrong.map((b) => b.id)).toEqual([]);
});

it('puts the landmarks in the right place', () => {
  const [castle, cathedral, seafront] = ['Castello di Arechi', 'Duomo', 'Lungomare'].map((name) => scene.places[name]);
  expect(castle[1]).toBeGreaterThan(220); // on its hill, north-west of the cathedral
  expect(castle[0]).toBeLessThan(cathedral[0]);
  expect(castle[2]).toBeLessThan(cathedral[2]);
  expect(seafront[2]).toBeGreaterThan(cathedral[2]);
  expect(ground(seafront[0], seafront[2] + 400)).toBeLessThan(0); // the sea is south
});

it('has trees of a possible height, inside the terrain', () => {
  const trees: number[] = JSON.parse(read('trees.json').toString());
  expect(trees.length / 4).toBeGreaterThan(3000);
  const wrong = [];
  for (let i = 0; i < trees.length; i += 4) {
    const [x, z, height, kind] = [trees[i]! / 10, trees[i + 1]! / 10, trees[i + 2]! / 10, trees[i + 3]!];
    if (height < 3 || height > 28 || ![0, 1].includes(kind) || ground(x, z) <= 0) wrong.push([x, z, height, kind]);
  }
  expect(wrong).toEqual([]);
});

it('has no bridge below the ground', () => {
  for (const { points } of scene.bridges) {
    for (let i = 0; i < points.length; i += 3) expect(points[i + 1]).toBeGreaterThan(ground(points[i], points[i + 2]));
  }
});

// Counts how many times a line from the point crosses the outlines: odd means inside
function insideBuilding(x: number, z: number): boolean {
  return buildings.some(({ rings }) => {
    let inside = false;
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const [ax, az, bx, bz] = [ring[i]! / 10, ring[i + 1]! / 10, ring[j]! / 10, ring[j + 1]! / 10];
        if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
      }
    }
    return inside;
  });
}

it('has no sign or furniture inside a building', () => {
  expect(signs.signs.length).toBeGreaterThan(500);
  const places = [...signs.signs.map((s: [string, number, number]) => s.slice(1)), ...Object.values(furniture).flat()];
  expect(places.filter(([x, z]) => insideBuilding(x, z))).toEqual([]);
});

it('has free space in front of every shop name', () => {
  expect(signs.shopNames.length).toBeGreaterThan(200);
  const hidden = signs.shopNames.filter(([, , x, z, nx, nz]: [string, string, number, number, number, number]) =>
    insideBuilding(x + nx, z + nz));
  expect(hidden).toEqual([]);
});

it('has the names of the main streets', () => {
  const names = signs.streetNames.map(([name]: [string]) => name);
  expect(names).toEqual(expect.arrayContaining(['Via Roma', 'Via dei Mercanti', 'Lungomare Trieste']));
});

it('paints on the ground, facing up', () => {
  const grid = new Grid(scene.terrain, new Int16Array(new Uint8Array(terrain).buffer));
  const p = paintGeometry(signs, grid).getAttribute('position');
  expect(p.count).toBeGreaterThan(5000);
  let wrong = 0;
  for (let i = 0; i < p.count; i += 3) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const up = (p.getZ(i + 1) - z) * (p.getX(i + 2) - x) - (p.getX(i + 1) - x) * (p.getZ(i + 2) - z);
    if (up <= 0 || Math.abs(p.getY(i) - grid.onMesh(x, z) - 0.04) > 0.01) wrong++;
  }
  expect(wrong).toBe(0);
});
