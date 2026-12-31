import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { viewPosition } from '../src/camera/flight';
import { buildingsGeometry } from '../src/city/buildings';
import { Grid } from '../src/city/grid';

it('finds heights between grid points and stops at the edges', () => {
  const grid = new Grid({ file: '', x0: 0, z0: 0, nx: 2, nz: 2, step: 10 }, new Int16Array([0, 100, 200, 300]));
  expect(grid.height(0, 0)).toBe(0);
  expect(grid.height(5, 5)).toBeCloseTo(15);
  expect(grid.height(-50, -50)).toBe(0);
});

it('draws every face of a building looking out', () => {
  const cube = { id: 'w1', rings: [[0, 0, 100, 0, 100, 100, 0, 100]], base: 0, top: 10, method: 'osm', type: 'yes' } as const;
  const geometry = buildingsGeometry([{ ...cube, rings: cube.rings.map((r) => [...r]) }]);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  expect(position.count).toBe(42); // 14 triangles: four walls and a roof with four pitches
  for (let i = 0; i < position.count; i += 3) {
    const middle = new Vector3();
    for (let k = 0; k < 3; k++) middle.add(new Vector3().fromBufferAttribute(position, i + k));
    const out = middle.divideScalar(3).sub(new Vector3(5, 5, 5));
    expect(out.dot(new Vector3().fromBufferAttribute(normal, i))).toBeGreaterThan(0);
  }
});

it('azimuth 0 looks north, 90 looks east', () => {
  const view = { target: new Vector3(), distance: 100, tilt: 0 };
  expect(viewPosition({ ...view, azimuth: 0 }).z).toBeCloseTo(100); // the camera is south
  expect(viewPosition({ ...view, azimuth: 90 }).x).toBeCloseTo(-100); // the camera is west
});
