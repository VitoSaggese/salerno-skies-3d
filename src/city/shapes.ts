import { BufferAttribute, BufferGeometry, Color } from 'three';

export type Piece = [shape: BufferGeometry, color: string, strength?: number];

// Several shapes in one geometry, with a colour for each vertex
export function merge(pieces: Piece[]): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const colors: number[] = [];
  for (const [shape, color, strength = 1] of pieces) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    const c = new Color(color).multiplyScalar(strength);
    position.push(...g.getAttribute('position').array);
    normal.push(...g.getAttribute('normal').array);
    for (let i = 0; i < g.getAttribute('position').count; i++) colors.push(c.r, c.g, c.b);
  }
  const geometry = new BufferGeometry();
  for (const [name, values] of [['position', position], ['normal', normal], ['color', colors]] as const) {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), 3));
  }
  return geometry;
}
