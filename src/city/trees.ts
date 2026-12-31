import {
  Color, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3,
  type BufferGeometry,
} from 'three';
import type { Grid } from './grid';
import { merge, type Piece } from './shapes';

const TRUNK = 5; // the green of each tree also darkens its trunk: this makes up for it
const TILE = 400; // metres: groups of trees out of view are not drawn
const GREENS = ['#5d7a45', '#6b8450', '#55703f', '#768a58'].map((c) => new Color(c));

// Crown of radius 1. With the trunk, the tree goes from 0 to 1
function crown(detail: number): Piece {
  const g = new IcosahedronGeometry(1, detail);
  const position = g.getAttribute('position');
  const normal = g.getAttribute('normal');
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    // Slightly uneven, but always the same
    v.fromBufferAttribute(position, i);
    v.multiplyScalar(0.88 + 0.14 * Math.sin(v.x * 5 + v.y * 7.3 + v.z * 9.1));
    position.setXYZ(i, v.x, v.y * 0.35 + 0.64, v.z);
    // Normals of a ball: soft light even with few triangles
    v.set(v.x, v.y * 0.35 * 1.8, v.z).normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
  }
  return [g, '#ffffff'];
}

// Near the streets with a trunk, far from them only the crown
const SHAPES: (() => BufferGeometry)[] = [
  () => merge([crown(1), [new CylinderGeometry(0.05, 0.08, 0.45, 5, 1, true).translate(0, 0.225, 0), '#7d6a52', TRUNK]]),
  () => merge([crown(0)]),
];

// Usual proportion: the LiDAR does not measure crowns
const radius = (height: number) => Math.min(1 + height * 0.24, 4.6);

// Four numbers per tree: x, z, height in decimetres, kind
export function createTrees(trees: readonly number[], terrain: Grid): Group {
  const tiles = new Map<string, number[]>();
  for (let i = 0; i < trees.length; i += 4) {
    const key = [trees[i]! / 10 / TILE, trees[i + 1]! / 10 / TILE, trees[i + 3]!].map(Math.floor).join('_');
    const tile = tiles.get(key);
    if (tile) tile.push(i);
    else tiles.set(key, [i]);
  }
  const shapes = SHAPES.map((shape) => shape());
  const material = new MeshLambertMaterial({ vertexColors: true });
  const group = new Group();
  const [matrix, turn, place, scale, up] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(), new Vector3(0, 1, 0)];
  for (const tile of tiles.values()) {
    const kind = trees[tile[0]! + 3]!;
    const mesh = new InstancedMesh(shapes[kind]!, material, tile.length);
    tile.forEach((i, k) => {
      const [x, z, height] = [trees[i]! / 10, trees[i + 1]! / 10, trees[i + 2]! / 10];
      const r = radius(height);
      place.set(x, terrain.onMesh(x, z) - 0.15, z);
      mesh.setMatrixAt(k, matrix.compose(place, turn.setFromAxisAngle(up, (i * 2.4) % 6.283), scale.set(r, height, r)));
      mesh.setColorAt(k, GREENS[(i / 4) % GREENS.length]!);
    });
    group.add(mesh);
  }
  return group;
}
