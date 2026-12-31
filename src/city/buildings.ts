import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from 'three';
import type { Building, Volume } from './data';

const WALLS = ['#e6d3b0', '#dfc39a', '#e9dcc6', '#d9ae88', '#e2c7b4', '#d8cfc0', '#e8cf9f'].map((c) => new Color(c));
const TILES = ['#b4694a', '#a85f43', '#bd7753', '#9f5d47'].map((c) => new Color(c));
const TERRACES = ['#c9bfae', '#b9b2a6', '#c4a58d', '#d0c8ba'].map((c) => new Color(c));
const PARAPET = 0.9; // metres
const UP = [0, 1, 0];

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

// Average lengths of the opposite sides of a four-sided outline
function sides(outline: Vector2[]): [number, number] {
  const side = (i: number) => outline[i]!.distanceTo(outline[(i + 1) % 4]!);
  return [(side(0) + side(2)) / 2, (side(1) + side(3)) / 2];
}

// Small four-sided houses: too few LiDAR points to tell the shape of the roof
function isSmallHouse({ rings, volumes, base, top }: Building, outline: Vector2[], area: number): boolean {
  if (volumes || rings.length > 1 || outline.length !== 4 || area <= 30 || top - base <= 4) return false;
  const width = Math.min(...sides(outline));
  return width > 4 && width < 18;
}

// All the buildings of a tile in one geometry: one draw call instead of hundreds
export function buildingsGeometry(buildings: readonly Building[]): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const colors: number[] = [];

  // The visible side is the one towards `facing`
  const triangle = (a: number[], b: number[], c: number[], facing: number[], color: Color) => {
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!] as const;
    const v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!] as const;
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    const length = Math.hypot(...n);
    if (length < 1e-6) return;
    const flip = n[0] * facing[0]! + n[1] * facing[1]! + n[2] * facing[2]! < 0;
    const k = (flip ? -1 : 1) / length;
    position.push(...a, ...(flip ? [...c, ...b] : [...b, ...c]));
    for (let i = 0; i < 3; i++) {
      normal.push(n[0] * k, n[1] * k, n[2] * k);
      colors.push(color.r, color.g, color.b);
    }
  };

  // Wall from p to q. Its top slopes when the two heights differ
  const wall = (p: Vector2, q: Vector2, base: number, topP: number, topQ: number, color: Color, side = 1) => {
    const [a, b] = [[p.x, base, p.y], [q.x, base, q.y]];
    const [c, d] = [[p.x, topP, p.y], [q.x, topQ, q.y]];
    const out = [(q.y - p.y) * side, 0, (p.x - q.x) * side];
    triangle(a!, b!, c!, out, color);
    triangle(b!, d!, c!, out, color);
  };

  // Four pitches that meet along a ridge
  const hippedHouse = ({ base, top }: Building, outline: Vector2[], color: Color, tiles: Color) => {
    const [first, second] = sides(outline);
    const width = Math.min(first, second);
    const rise = Math.min(width * 0.2, 2.5);
    const eaves = top - rise / 2;
    outline.forEach((p, i) => wall(p, outline[(i + 1) % 4]!, base, eaves, eaves, color));
    // Start from a short side: 0-1 short, 1-2 long
    const v = first <= second ? outline : [...outline.slice(1), outline[0]!];
    const m1 = v[0]!.clone().add(v[1]!).multiplyScalar(0.5);
    const m2 = v[2]!.clone().add(v[3]!).multiplyScalar(0.5);
    const inset = Math.min(width / 2 / Math.max(m1.distanceTo(m2), 0.01), 0.45);
    const at = (p: Vector2, y: number) => [p.x, y, p.y];
    const [a, b, c, d] = v.map((p) => at(p, eaves)) as [number[], number[], number[], number[]];
    const r1 = at(m1.clone().lerp(m2, inset), eaves + rise);
    const r2 = at(m2.clone().lerp(m1, inset), eaves + rise);
    triangle(a, b, r1, UP, tiles);
    triangle(c, d, r2, UP, tiles);
    triangle(b, c, r2, UP, tiles);
    triangle(b, r2, r1, UP, tiles);
    triangle(d, a, r1, UP, tiles);
    triangle(d, r1, r2, UP, tiles);
  };

  for (const building of buildings) {
    const { id, rings, base, top, volumes } = building;
    const seed = hash(id);
    const color = WALLS[seed % WALLS.length]!;
    const tiles = TILES[seed % TILES.length]!;
    const terrace = TERRACES[seed % TERRACES.length]!;
    const outline = toPoints(rings[0]!);
    const area = Math.abs(ShapeUtils.area(outline));
    if (isSmallHouse(building, outline, area)) {
      hippedHouse(building, outline, color, tiles);
      continue;
    }
    const whole: Volume = [rings, top, 0, 0];
    for (const [shape, height, slopeX, slopeZ] of volumes ?? [whole]) {
      const outlines = shape.map(toPoints);
      const all = outlines.flat();
      const start = all[0]!;
      const y = (p: Vector2) => height + (p.x - start.x) * slopeX + (p.y - start.y) * slopeZ;
      const slope = Math.hypot(slopeX, slopeZ);
      const parapet = !slope && area >= 35 ? PARAPET : 0;
      // Outlines turn one way and courtyards the other, so every wall faces out
      for (const ring of outlines) {
        ring.forEach((p, i) => {
          const q = ring[(i + 1) % ring.length]!;
          wall(p, q, base, y(p) + parapet, y(q) + parapet, color);
          if (parapet) wall(p, q, height, height + parapet, height + parapet, color, -1);
        });
      }
      for (const t of ShapeUtils.triangulateShape(outlines[0]!, outlines.slice(1))) {
        const [a, b, c] = t.map((k) => [all[k]!.x, y(all[k]!), all[k]!.y]) as [number[], number[], number[]];
        triangle(a, b, c, UP, slope ? tiles : terrace);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  return geometry;
}
