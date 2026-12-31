import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import type { Grid } from '../city/grid';

const CLEARANCE = 2; // metres between the camera and the ground
const DURATION = 1800;

// What to look at, from how far, facing where (0 = north, 90 = east) and how steeply, in degrees
export interface View {
  target: Vector3;
  distance: number;
  azimuth: number;
  tilt: number;
}

export function viewPosition({ target, distance, azimuth, tilt }: View): Vector3 {
  const a = MathUtils.degToRad(azimuth);
  const t = MathUtils.degToRad(tilt);
  return new Vector3(-Math.sin(a) * Math.cos(t), Math.sin(t), Math.cos(a) * Math.cos(t)).multiplyScalar(distance).add(target);
}

export class Flight {
  readonly controls: MapControls;
  private trip: { from: Vector3; to: Vector3; targetFrom: Vector3; targetTo: Vector3; start: number | null } | null = null;

  constructor(
    private readonly camera: PerspectiveCamera,
    canvas: HTMLElement,
    private readonly terrain: Grid,
    private readonly reducedMotion: () => boolean,
  ) {
    this.controls = new MapControls(camera, canvas);
    Object.assign(this.controls, {
      minDistance: 8,
      maxDistance: 6000,
      maxPolarAngle: MathUtils.degToRad(88),
      enableDamping: !reducedMotion(),
      dampingFactor: 0.08,
      keyPanSpeed: 25,
    });
    this.controls.listenToKeyEvents(canvas);
    this.controls.addEventListener('start', () => (this.trip = null));
    canvas.addEventListener('keydown', (e) => {
      const factor = { '+': 0.8, '=': 0.8, '-': 1.25 }[e.key];
      if (!factor || !this.controls.enabled) return;
      this.trip = null;
      const { target, minDistance, maxDistance } = this.controls;
      const d = camera.position.clone().sub(target);
      camera.position.copy(target).add(d.setLength(MathUtils.clamp(d.length() * factor, minDistance, maxDistance)));
    });
  }

  goTo(view: View, atOnce = false): void {
    const to = viewPosition(view);
    if (atOnce || this.reducedMotion()) {
      this.trip = null;
      this.camera.position.copy(to);
      this.controls.target.copy(view.target);
      return;
    }
    this.trip = {
      from: this.camera.position.clone(), to,
      targetFrom: this.controls.target.clone(), targetTo: view.target.clone(), start: null,
    };
  }

  // Frame time in ms, only for the animation: it is not the site's instant
  update(time: number): void {
    const { target } = this.controls;
    if (this.trip) {
      const trip = this.trip;
      trip.start ??= time;
      const t = Math.min((time - trip.start) / DURATION, 1);
      const s = t * t * (3 - 2 * t);
      this.camera.position.lerpVectors(trip.from, trip.to, s);
      target.lerpVectors(trip.targetFrom, trip.targetTo, s);
      if (t === 1) this.trip = null;
    } else {
      // The target stays inside the area and follows the ground
      const { x0, z0, nx, nz, step } = this.terrain.info;
      const before = target.clone();
      target.x = MathUtils.clamp(target.x, x0, x0 + (nx - 1) * step);
      target.z = MathUtils.clamp(target.z, z0, z0 + (nz - 1) * step);
      target.y += (Math.max(this.terrain.height(target.x, target.z), 0) - target.y) * 0.1;
      this.camera.position.add(target.clone().sub(before));
    }
    this.controls.update();
    const { position } = this.camera;
    const lowest = Math.max(this.terrain.height(position.x, position.z), 0) + CLEARANCE;
    if (position.y < lowest) {
      position.y = lowest;
      this.camera.lookAt(target);
    }
  }
}
