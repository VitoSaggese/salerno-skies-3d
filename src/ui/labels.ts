import { Vector3, type PerspectiveCamera } from 'three';
import type { SceneData } from '../city/data';

// Place names above the scene. Returns the function that moves them
export function createLabels(container: HTMLElement, places: SceneData['places']) {
  const labels = Object.entries(places).map(([name, [x, y, z]]) => {
    const e = document.createElement('span');
    e.className = 'label';
    e.textContent = name;
    container.append(e);
    return { e, point: new Vector3(x, y + 12, z), half: 0 };
  });
  for (const l of labels) l.half = l.e.offsetWidth / 2;
  const screen = new Vector3();

  return (camera: PerspectiveCamera, width: number, height: number): void => {
    const taken: { x: number; y: number; half: number }[] = [];
    // Nearest first: when two names overlap, the nearest stays
    labels.sort((a, b) => camera.position.distanceToSquared(a.point) - camera.position.distanceToSquared(b.point));
    for (const { e, point, half } of labels) {
      screen.copy(point).project(camera);
      const x = ((screen.x + 1) / 2) * width;
      const y = ((1 - screen.y) / 2) * height;
      const visible =
        screen.z < 1 && Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1 &&
        !taken.some((o) => Math.abs(o.x - x) < o.half + half + 6 && Math.abs(o.y - y) < 26);
      e.style.visibility = visible ? 'visible' : 'hidden';
      if (!visible) continue;
      taken.push({ x, y, half });
      e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  };
}
