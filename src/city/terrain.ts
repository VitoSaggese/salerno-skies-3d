import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three';
import type { SceneData } from './data';
import type { Grid } from './grid';
import { groundMaterial } from './ground';

const LOWERED = 30; // the background sinks little by little under the detailed terrain, so it never shows through
const SKIRT = 80; // vertical edge that closes the gap between the two

const [PLAIN, WOOD, ROCK] = ['#a3a287', '#6b8054', '#8e8b7c'].map((c) => new Color(c)) as [Color, Color, Color];

// Triangles over the grid, only for the cells to keep
function surface(g: Grid, height: (ix: number, iz: number) => number, keep: (ix: number, iz: number) => boolean): BufferGeometry {
  const { x0, z0, nx, nz, step } = g.info;
  const position = new Float32Array(nx * nz * 3);
  const index: number[] = [];
  const uv = new Float32Array(nx * nz * 2);
  for (let iz = 0, k = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++, k += 3) {
      const a = iz * nx + ix;
      position.set([x0 + ix * step, height(ix, iz), z0 + iz * step], k);
      uv.set([ix / (nx - 1), 1 - iz / (nz - 1)], 2 * a);
      if (ix === nx - 1 || iz === nz - 1 || !keep(ix, iz)) continue;
      index.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Far away the colour depends on the height
function paintByHeight(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const color = new Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    color.lerpColors(PLAIN, WOOD, Math.min(Math.max((y - 30) / 120, 0), 1));
    color.lerp(ROCK, Math.min(Math.max((y - 800) / 500, 0), 1)).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

function skirt(g: Grid): Mesh {
  const { x0, z0, nx, nz, step } = g.info;
  const edge: [number, number][] = [];
  for (let i = 0; i < nx; i++) edge.push([i, 0]);
  for (let i = 0; i < nz; i++) edge.push([nx - 1, i]);
  for (let i = nx - 1; i >= 0; i--) edge.push([i, nz - 1]);
  for (let i = nz - 1; i >= 0; i--) edge.push([0, i]);
  const position: number[] = [];
  const index: number[] = [];
  edge.forEach(([ix, iz], k) => {
    const [x, y, z] = [x0 + ix * step, g.at(ix, iz), z0 + iz * step];
    position.push(x, y, z, x, y - SKIRT, z);
    if (k) index.push(2 * k - 2, 2 * k, 2 * k - 1, 2 * k - 1, 2 * k, 2 * k + 1);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  return new Mesh(geometry, new MeshBasicMaterial({ color: '#9c987c', side: 2 }));
}

export function createTerrain(near: Grid, background: Grid, ground: SceneData['ground']): Group {
  const corners = (test: (ix: number, iz: number) => boolean) => (ix: number, iz: number) =>
    [test(ix, iz), test(ix + 1, iz), test(ix, iz + 1), test(ix + 1, iz + 1)];
  const aboveSea = corners((ix, iz) => near.at(ix, iz) > 0);
  const n = near.info;
  const b = background.info;
  // Metres inside the detailed terrain, negative outside
  const inside = (ix: number, iz: number) => {
    const [x, z] = [b.x0 + ix * b.step - n.x0, b.z0 + iz * b.step - n.z0];
    return Math.min(x, z, (n.nx - 1) * n.step - x, (n.nz - 1) * n.step - z);
  };
  const covered = corners((ix, iz) => inside(ix, iz) > 0);
  const city = surface(near, (ix, iz) => near.at(ix, iz), (ix, iz) => aboveSea(ix, iz).includes(true));
  const hills = surface(
    background,
    (ix, iz) => background.at(ix, iz) - Math.min(Math.max(inside(ix, iz) * 0.15, 0), LOWERED),
    (ix, iz) => covered(ix, iz).includes(false),
  );
  return new Group().add(
    new Mesh(city, groundMaterial(ground)),
    skirt(near),
    new Mesh(paintByHeight(hills), new MeshLambertMaterial({ vertexColors: true })),
  );
}
