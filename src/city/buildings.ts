import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from 'three';
import type { Building } from './data';

const WALLS = ['#e6d3b0', '#dfc39a', '#e9dcc6', '#d9ae88', '#e2c7b4', '#d8cfc0', '#e8cf9f'].map((c) => new Color(c));
const ROOFS = ['#b4694a', '#a85f43', '#bd7753', '#c9bfae', '#b9b2a6', '#c4a58d'].map((c) => new Color(c));

// A stable number from the OSM id: same building, same colour
function hash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

function toPoints(ring: number[]): Vector2[] {
  const points: Vector2[] = [];
  for (let i = 0; i < ring.length; i += 2) points.push(new Vector2(ring[i]! / 10, ring[i + 1]! / 10));
  return points;
}

// All the buildings of a tile in one geometry: one draw call instead of hundreds
export function buildingsGeometry(buildings: readonly Building[]): BufferGeometry {
  const position: number[] = [];
  const colors: number[] = [];
  const triangle = (a: number[], b: number[], c: number[], color: Color) => {
    position.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  };

  for (const { id, rings, base, top } of buildings) {
    const seed = hash(id);
    const wall = WALLS[seed % WALLS.length]!;
    const roof = ROOFS[seed % ROOFS.length]!;
    const outlines = rings.map(toPoints);
    // Outlines turn one way and courtyards the other, so every wall faces out
    for (const ring of outlines) {
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length]!;
        triangle([p.x, base, p.y], [p.x, top, p.y], [q.x, base, q.y], wall);
        triangle([q.x, base, q.y], [p.x, top, p.y], [q.x, top, q.y], wall);
      });
    }
    const all = outlines.flat();
    for (const t of ShapeUtils.triangulateShape(outlines[0]!, outlines.slice(1))) {
      const [a, b, c] = t.map((k) => all[k]!) as [Vector2, Vector2, Vector2];
      const up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0;
      const [second, third] = up ? [b, c] : [c, b];
      triangle([a.x, top, a.y], [second.x, top, second.y], [third.x, top, third.y], roof);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}
