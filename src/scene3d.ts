import { Color, DirectionalLight, Fog, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { Flight } from './camera/flight';
import { createViews, type ViewName } from './camera/views';
import { loadCity } from './city/city';
import type { SceneData } from './city/data';

export interface Scene3d {
  canvas: HTMLCanvasElement;
  camera: PerspectiveCamera;
  places: SceneData['places'];
  goTo(view: ViewName): void;
  draw(time: number): void; // frame time in ms, only for the animation
}

// The device cannot show 3D
export class NoWebgl extends Error {}

export async function createScene3d(container: HTMLElement): Promise<Scene3d> {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    throw new NoWebgl(String(e));
  }
  const canvas = renderer.domElement;
  const scene = new Scene();
  scene.background = new Color('#a9c6d9');
  scene.fog = new Fog('#a9c6d9', 3500, 16000);
  // Fixed daylight: it does not follow the chosen time yet
  const sun = new DirectionalLight('#fff1d6', 2.4);
  sun.position.set(-0.6, 0.9, 0.7);
  scene.add(sun, new HemisphereLight('#cfe3f2', '#8f8672', 1.5));

  const city = await loadCity();
  scene.add(city.group);
  container.prepend(canvas);

  const camera = new PerspectiveCamera(50, 1, 2, 30000);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const flight = new Flight(camera, canvas, city.terrain, () => reducedMotion.matches);
  const views = createViews(city.places);
  flight.goTo(views.overview, true);

  const resize = () => {
    const { clientWidth, clientHeight } = container;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    camera.fov = camera.aspect < 1 ? 65 : 50; // on phones, see as much of the city as on a wide screen
    camera.updateProjectionMatrix();
  };
  resize();
  new ResizeObserver(resize).observe(container);

  return {
    canvas,
    camera,
    places: city.places,
    goTo: (view) => flight.goTo(views[view]),
    draw(time) {
      flight.update(time);
      renderer.render(scene, camera);
    },
  };
}
