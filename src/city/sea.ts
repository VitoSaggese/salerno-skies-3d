import { Mesh, MeshPhongMaterial, PlaneGeometry } from 'three';

// Still and flat for now
export function createSea(): Mesh {
  const sea = new Mesh(new PlaneGeometry(60000, 60000), new MeshPhongMaterial({ color: '#2f7384', specular: '#5f6b70', shininess: 60 }));
  sea.rotation.x = -Math.PI / 2;
  return sea;
}
