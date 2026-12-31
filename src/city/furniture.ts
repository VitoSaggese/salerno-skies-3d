import {
  BoxGeometry, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, MeshLambertMaterial, type BufferGeometry,
} from 'three';
import type { Grid } from './grid';
import { merge, type Piece } from './shapes';

// Written by pipeline/furniture.py: x, z in metres and the direction of the street
export interface Furniture {
  benches: number[][];
  bins: number[][];
  fountains: number[][];
  bollards: number[][];
  busStops: number[][]; // then 1 if there is a shelter
}

const [IRON, WOOD, GREEN, GREY] = ['#3a4043', '#8a6a48', '#3f5148', '#4d5a60'];
const box = (width: number, height: number, depth: number, x: number, y: number, z: number) =>
  new BoxGeometry(width, height, depth).translate(x, y, z);
const tube = (r: number, height: number, x = 0, z = 0, sides = 6) =>
  new CylinderGeometry(r, r, height, sides, 1).translate(x, height / 2, z);

// Every shape has the street towards +x
const bench = () => merge([
  [box(0.45, 0.06, 1.6, 0, 0.45, 0), WOOD], [box(0.06, 0.4, 1.6, -0.22, 0.72, 0), WOOD],
  [box(0.4, 0.44, 0.07, 0, 0.22, 0.65), IRON], [box(0.4, 0.44, 0.07, 0, 0.22, -0.65), IRON],
]);
const bin = () => merge([[tube(0.24, 0.85), IRON], [new ConeGeometry(0.29, 0.16, 6).translate(0, 0.94, 0), IRON]]);
const fountain = () => merge([
  [tube(0.17, 1.05, 0, 0, 8), GREEN], [box(0.4, 0.12, 0.34, 0.2, 0.3, 0), GREEN],
  [new ConeGeometry(0.2, 0.2, 8).translate(0, 1.14, 0), GREEN],
]);
const bollard = () => merge([[tube(0.055, 0.9), IRON]]);
const shelter = () => merge([
  [box(1.5, 0.08, 3.6, -0.3, 2.4, 0), GREY], [box(0.04, 1.8, 3.4, -0.95, 1.3, 0), '#a9bcc2'],
  [box(0.4, 0.06, 2.4, -0.65, 0.48, 0), WOOD], ...[-1.7, 1.7].map((z): Piece => [tube(0.05, 2.4, -0.95, z), GREY]),
]);

function arrange(shape: BufferGeometry, material: MeshLambertMaterial, places: number[][], terrain: Grid): InstancedMesh {
  const mesh = new InstancedMesh(shape, material, places.length);
  const m = new Matrix4();
  (places as [number, number, number, number][]).forEach(([x, z, dx, dz], i) =>
    mesh.setMatrixAt(i, m.makeRotationY(Math.atan2(-dz, dx)).setPosition(x, terrain.onMesh(x, z) - 0.03, z)));
  return mesh;
}

export function createFurniture(f: Furniture, terrain: Grid): Group {
  const material = new MeshLambertMaterial({ vertexColors: true });
  return new Group().add(
    arrange(bench(), material, f.benches, terrain),
    arrange(bin(), material, f.bins, terrain),
    arrange(fountain(), material, f.fountains, terrain),
    arrange(bollard(), material, f.bollards, terrain),
    arrange(shelter(), material, f.busStops.filter((stop) => stop[4]), terrain),
  );
}
