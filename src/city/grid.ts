// Regular height grid made by pipeline/terrain.py
export interface GridInfo {
  file: string;
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  step: number;
}

export class Grid {
  constructor(
    readonly info: GridInfo,
    private readonly values: Int16Array, // decimetres, rows from north to south
  ) {
    if (values.length !== info.nx * info.nz) throw new Error(`${info.file}: unexpected size`);
  }

  // Height in metres of a grid point
  at(ix: number, iz: number): number {
    return this.values[iz * this.info.nx + ix]! / 10;
  }

  // Height anywhere in the scene, between the four nearest points. Outside, the value at the edge
  height(x: number, z: number): number {
    const { i, j, u, v } = this.cell(x, z);
    return (
      (this.at(j, i) * (1 - u) + this.at(j + 1, i) * u) * (1 - v) +
      (this.at(j, i + 1) * (1 - u) + this.at(j + 1, i + 1) * u) * v
    );
  }

  private cell(x: number, z: number) {
    const { x0, z0, nx, nz, step } = this.info;
    const fx = Math.min(Math.max((x - x0) / step, 0), nx - 1.001);
    const fz = Math.min(Math.max((z - z0) / step, 0), nz - 1.001);
    const [j, i] = [Math.floor(fx), Math.floor(fz)];
    return { i, j, u: fx - j, v: fz - i };
  }
}
