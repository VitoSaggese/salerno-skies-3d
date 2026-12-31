import {
  BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh,
  MeshLambertMaterial, SRGBColorSpace, type Texture,
} from 'three';
import type { Grid } from './grid';
import { drawSign, SIGNS, SIZE, type SignKind } from './signDrawings';

type ShopKind = 'shop' | 'food' | 'pharmacy' | 'bank' | 'hotel';
type Place = [x: number, z: number, nx: number, nz: number]; // metres, and the direction it faces

// Written by pipeline/signs.py
export interface Signs {
  signs: [SignKind, ...Place][];
  streetNames: [name: string, ...Place][];
  shopNames: [name: string, kind: ShopKind, ...Place][];
}

type Context = CanvasRenderingContext2D;

function texture(width: number, height: number, draw: (c: Context) => void): Texture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  draw(canvas.getContext('2d')!);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Upright rectangles in one geometry. Each shows one cell of a picture shared by all
class Panels {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];

  add([x, z, nx, nz]: Place, y: number, width: number, height: number, [u0, v0, u1, v1]: [number, number, number, number]): void {
    const [rx, rz] = [(nz * width) / 2, (-nx * width) / 2]; // to the right of those who look at it
    const corner = (s: number, t: number) => {
      this.position.push(x + rx * s, y + (height / 2) * t, z + rz * s);
      this.normal.push(nx, 0, nz);
      this.uv.push(s < 0 ? u0 : u1, t < 0 ? v0 : v1);
    };
    corner(-1, -1); corner(1, -1); corner(1, 1);
    corner(-1, -1); corner(1, 1); corner(-1, 1);
  }

  mesh(material: MeshLambertMaterial): Mesh {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    return new Mesh(geometry, material);
  }
}

// A table of names: 8 columns of cells
const [COLUMNS, WIDTH, HEIGHT] = [8, 256, 48];

function table(count: number, drawCell: (c: Context, i: number) => void) {
  const rows = Math.ceil(count / COLUMNS);
  const map = texture(COLUMNS * WIDTH, rows * HEIGHT, (c) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < count; i++) {
      c.setTransform(1, 0, 0, 1, (i % COLUMNS) * WIDTH, Math.floor(i / COLUMNS) * HEIGHT);
      drawCell(c, i);
    }
  });
  const cell = (i: number): [number, number, number, number] => {
    const [u, v] = [(i % COLUMNS) / COLUMNS, 1 - Math.floor(i / COLUMNS) / rows];
    return [u, v - 1 / rows, u + 1 / COLUMNS, v];
  };
  return { map, cell };
}

// The last argument of fillText squeezes the names that are too long
function drawStreetName(c: Context, name: string): void {
  c.fillStyle = '#8d8778';
  c.fillRect(0, 0, WIDTH, HEIGHT);
  c.fillStyle = '#efeadd';
  c.fillRect(3, 3, WIDTH - 6, HEIGHT - 6);
  c.fillStyle = '#2b2925';
  c.font = '600 25px Georgia, serif';
  c.fillText(name.toUpperCase(), WIDTH / 2, HEIGHT / 2 + 1, WIDTH - 20);
}

// One colour for each kind of shop, not those of the brands
const SHOPS: Record<ShopKind, [background: string, text: string]> = {
  shop: ['#23282d', '#f2ede2'], food: ['#6b2d22', '#f7e8cc'], pharmacy: ['#0d6b3c', '#ffffff'],
  bank: ['#20395c', '#f0f2f5'], hotel: ['#4a3b52', '#f3e9d2'],
};

function drawShopName(c: Context, name: string, kind: ShopKind): void {
  const [background, text] = SHOPS[kind];
  c.fillStyle = background;
  c.fillRect(0, 0, WIDTH, HEIGHT);
  c.fillStyle = text;
  c.font = '600 28px "Segoe UI", Roboto, sans-serif';
  c.fillText(name, WIDTH / 2, HEIGHT / 2 + 1, WIDTH - 24);
}

function poles(signs: Signs['signs'], terrain: Grid, material: MeshLambertMaterial): InstancedMesh {
  const pole = new CylinderGeometry(0.035, 0.035, 3, 5, 1, true).translate(0, 1.5, 0);
  const mesh = new InstancedMesh(pole, material, signs.length);
  const place = new Matrix4();
  signs.forEach(([, x, z, nx, nz], i) =>
    mesh.setMatrixAt(i, place.makeTranslation(x - nx * 0.06, terrain.onMesh(x, z), z - nz * 0.06)));
  mesh.frustumCulled = false;
  return mesh;
}

export function createSigns({ signs, streetNames, shopNames }: Signs, terrain: Grid): Group {
  const map = texture(SIZE * SIGNS.length, SIZE, (c) =>
    SIGNS.forEach((kind, i) => {
      c.setTransform(1, 0, 0, 1, i * SIZE, 0);
      drawSign(c, kind);
    }),
  );
  const signPanels = new Panels();
  for (const [kind, ...place] of signs) {
    const i = SIGNS.indexOf(kind);
    const y = terrain.onMesh(place[0], place[1]) + 2.65;
    signPanels.add(place, y, 0.7, 0.7, [i / SIGNS.length, 0, (i + 1) / SIGNS.length, 1]);
  }
  // From behind you see bare metal, with the same outline
  const signMaterial = new MeshLambertMaterial({ map, alphaTest: 0.5, side: DoubleSide });
  signMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.3);',
    );
  };

  const names = [...new Set(streetNames.map(([name]) => name))];
  const streets = table(names.length, (c, i) => drawStreetName(c, names[i]!));
  const streetPanels = new Panels();
  for (const [name, ...place] of streetNames) {
    streetPanels.add(place, terrain.onMesh(place[0], place[1]) + 3.3, 1.7, 0.32, streets.cell(names.indexOf(name)));
  }

  const shops = table(shopNames.length, (c, i) => drawShopName(c, shopNames[i]![0], shopNames[i]![1]));
  const shopPanels = new Panels();
  shopNames.forEach(([, , ...place], i) =>
    shopPanels.add(place, terrain.onMesh(place[0], place[1]) + 3.35, 2.7, 0.5, shops.cell(i)));

  return new Group().add(
    poles(signs, terrain, new MeshLambertMaterial({ color: '#8c9196' })),
    signPanels.mesh(signMaterial),
    streetPanels.mesh(new MeshLambertMaterial({ map: streets.map })),
    shopPanels.mesh(new MeshLambertMaterial({ map: shops.map })),
  );
}
