import { Grid, type GridInfo } from './grid';

export type HeightMethod = 'osm' | 'lidar' | 'levels' | 'default';

// Part of a building. The height is that of the roof at the first point
export type Volume = [rings: number[][], height: number, slopeX: number, slopeZ: number];

export interface Building {
  id: string;
  rings: number[][]; // decimetres [x, z, x, z, ...]: the outline, then the courtyards
  base: number; // metres
  top: number;
  method: HeightMethod;
  type: string;
  volumes?: Volume[]; // read from the LiDAR
}

export type Point = [x: number, y: number, z: number];

export interface SceneData {
  origin: [number, number];
  epsg: number;
  convergence: number; // radians from true north to grid north
  terrain: GridInfo;
  background: GridInfo;
  ground: { file: string; width: number; depth: number };
  buildings: { file: string; x: number; z: number }[];
  heightMethods: Partial<Record<HeightMethod, number>>;
  places: Record<string, Point>;
  bridges: { width: number; points: number[] }[]; // points: x, y, z
}

export const dataUrl = (file: string) => `${import.meta.env.BASE_URL}data/${file}`;

async function download(file: string): Promise<Response> {
  const r = await fetch(dataUrl(file));
  if (!r.ok) throw new Error(`${file}: error ${r.status}`);
  return r;
}

export const loadJson = async <T>(file: string) => (await download(file)).json() as Promise<T>;

export async function loadGrid(info: GridInfo): Promise<Grid> {
  return new Grid(info, new Int16Array(await (await download(info.file)).arrayBuffer()));
}
