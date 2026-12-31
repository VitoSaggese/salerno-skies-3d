import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshLambertMaterial } from 'three';
import type { SceneData } from './data';

const THICKNESS = 1.2;

export function createBridges(bridges: SceneData['bridges']): Mesh {
  const position: number[] = [];
  const index: number[] = [];
  for (const { width, points: p } of bridges) {
    const n = p.length / 3;
    const first = position.length / 3;
    for (let i = 0; i < n; i++) {
      const before = 3 * Math.max(i - 1, 0);
      const after = 3 * Math.min(i + 1, n - 1);
      const dx = p[after]! - p[before]!;
      const dz = p[after + 2]! - p[before + 2]!;
      const k = width / 2 / (Math.hypot(dx, dz) || 1);
      const [x, y, z] = [p[3 * i]!, p[3 * i + 1]!, p[3 * i + 2]!];
      for (const down of [0, THICKNESS]) {
        position.push(x - dz * k, y - down, z + dx * k, x + dz * k, y - down, z - dx * k);
      }
      if (!i) continue;
      const b = first + 4 * i;
      const a = b - 4;
      // Top, bottom and the two sides
      for (const [s, t] of [[0, 1], [2, 3], [0, 2], [1, 3]] as const) {
        index.push(a + s, a + t, b + s, a + t, b + t, b + s);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new Mesh(geometry, new MeshLambertMaterial({ color: '#8b8a88', side: DoubleSide, flatShading: true }));
}
