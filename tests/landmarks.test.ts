import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Building } from '../src/city/data';

const folder = new URL('../public/', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, folder));
const json = (file: string) => JSON.parse(read(file).toString());
const landmarks: { file: string; replaces: string[] }[] = json('models/landmarks.json');
const buildings = new Map<string, Building>(
  readdirSync(new URL('data/buildings/', folder))
    .flatMap((file) => json(`data/buildings/${file}`) as Building[])
    .map((b) => [b.id, b]),
);

// Lowest and highest corner of a model, in metres
function corners(file: string): { min: number[]; max: number[] } {
  const b = read(`models/${file}`);
  expect(b.toString('ascii', 0, 4)).toBe('glTF');
  expect(b.readUInt32LE(8)).toBe(b.length);
  const { nodes, accessors } = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
  const move = (corner: number[]) => corner.map((v, i) => v + nodes[0].translation[i]);
  return { min: move(accessors[0].min), max: move(accessors[0].max) };
}

it('has the five landmarks, below 1.5 MB in all', () => {
  const files = ['castle.glb', 'cathedral.glb', 'crescent.glb', 'cruise-terminal.glb', 'town-hall.glb'];
  expect(landmarks.map((l) => l.file).sort()).toEqual(files);
  expect(files.reduce((sum, file) => sum + read(`models/${file}`).length, 0)).toBeLessThan(1.5e6);
});

describe.each(landmarks)('$file', ({ file, replaces }) => {
  const { min, max } = corners(file);
  const replaced = replaces.map((id) => buildings.get(id)!);

  it('stands where the OSM buildings were', () => {
    expect(replaced.length).toBeGreaterThan(0);
    const outside = replaced.flatMap(({ rings }) => rings[0]!).filter((v, i) => {
      const axis = i % 2 ? 2 : 0;
      return v / 10 < min[axis]! - 14 || v / 10 > max[axis]! + 14; // the cathedral outline goes a little beyond the model
    });
    expect(outside).toEqual([]);
  });

  it('starts from the ground', () => {
    expect(min[1]).toBeLessThanOrEqual(Math.min(...replaced.map((b) => b.base)) + 1);
  });
});

it('the bell tower is almost 52 metres high, as the sources say', () => {
  const height = corners('cathedral.glb').max[1]! - 15;
  expect(height).toBeGreaterThan(45);
  expect(height).toBeLessThan(52.5);
});
