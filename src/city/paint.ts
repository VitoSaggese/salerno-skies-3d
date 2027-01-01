import { BufferAttribute, BufferGeometry, Mesh, MeshLambertMaterial } from 'three';
import type { Grid } from './grid';

// Written by pipeline/signs.py, in metres
export interface Paint {
  lines: number[][]; // width, dash, gap (0 = no gaps), then the points x, z
  crossings: number[][]; // x, z, direction of the street, its width
  arrows: number[][]; // x, z, direction
}

const ABOVE = 0.04; // metres above the ground

// Everything in one geometry, cut in short pieces that follow the ground
export function paintGeometry({ lines, crossings, arrows }: Paint, terrain: Grid): BufferGeometry {
  const position: number[] = [];
  const corner = (x: number, z: number) => void position.push(x, terrain.onMesh(x, z) + ABOVE, z);

  // Triangles given as [metres along, metres across] from a point
  const triangles = (x: number, z: number, dx: number, dz: number, corners: [number, number][]) => {
    for (const [along, across] of corners) corner(x + dx * along - dz * across, z + dz * along + dx * across);
  };
  const rectangle = (x: number, z: number, dx: number, dz: number, length: number, width: number) => {
    const pieces = Math.max(1, Math.ceil(length / 1.5));
    const w = width / 2;
    for (let i = 0; i < pieces; i++) {
      const [a, b] = [-length / 2 + (length * i) / pieces, -length / 2 + (length * (i + 1)) / pieces];
      triangles(x, z, dx, dz, [[a, -w], [a, w], [b, -w], [b, -w], [a, w], [b, w]]);
    }
  };

  for (const [width, dash, gap, ...p] of lines as [number, number, number, ...number[]][]) {
    let done = 0; // the dashes go on after a bend
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [ax, az, bx, bz] = [p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!];
      const length = Math.hypot(bx - ax, bz - az);
      if (length < 0.01) continue;
      const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
      if (!gap) {
        rectangle((ax + bx) / 2, (az + bz) / 2, dx, dz, length, width);
        continue;
      }
      for (let t = -done; t < length; t += dash + gap) {
        const [from, to] = [Math.max(t, 0), Math.min(t + dash, length)];
        const middle = (from + to) / 2;
        if (to > from) rectangle(ax + dx * middle, az + dz * middle, dx, dz, to - from, width);
      }
      done = (done + length) % (dash + gap);
    }
  }
  for (const [x, z, dx, dz, width] of crossings as [number, number, number, number, number][]) {
    const stripes = Math.max(2, Math.round(width - 0.6));
    for (let i = 0; i < stripes; i++) {
      const across = i - (stripes - 1) / 2;
      rectangle(x - dz * across, z + dx * across, dx, dz, 3, 0.5);
    }
  }
  for (const [x, z, dx, dz] of arrows as [number, number, number, number][]) {
    rectangle(x - dx * 0.8, z - dz * 0.8, dx, dz, 2.4, 0.18);
    triangles(x, z, dx, dz, [[0.4, -0.45], [0.4, 0.45], [1.9, 0]]);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  const normal = new Float32Array(position.length);
  for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  return geometry;
}

export function createPaint(paint: Paint, terrain: Grid): Mesh {
  // polygonOffset keeps the paint in front of the ground, even from far away
  const material = new MeshLambertMaterial({
    color: '#dcdad2', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16,
  });
  return new Mesh(paintGeometry(paint, terrain), material);
}
