import type { Material, Mesh } from 'three';

// Written by pipeline/landmarks.py
interface Landmark {
  file: string;
  replaces: string[]; // ids of the OSM buildings that the model takes the place of
}

const folder = `${import.meta.env.BASE_URL}models/`;

async function load({ file, replaces }: Landmark, material: Material) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { scene } = await new GLTFLoader().loadAsync(folder + file);
  const mesh = scene.getObjectByProperty('type', 'Mesh') as Mesh;
  mesh.material = material;
  return { mesh, replaces };
}

// If a model is missing, its OSM buildings stay in place
export async function loadLandmarks(material: Material) {
  try {
    const r = await fetch(`${folder}landmarks.json`);
    if (!r.ok) throw new Error(`landmarks.json: error ${r.status}`);
    const models = await Promise.allSettled(((await r.json()) as Landmark[]).map((l) => load(l, material)));
    return models.flatMap((m) => (m.status === 'fulfilled' ? [m.value] : (console.warn(m.reason), [])));
  } catch (e) {
    console.warn(e);
    return [];
  }
}
