import { MeshLambertMaterial, NoColorSpace, RedFormat, SRGBColorSpace, TextureLoader, Vector2, type Texture } from 'three';
import { dataUrl, type SceneData } from './data';

// Draws asphalt, kerbs and paving slabs over the ground colour.
// The masks are soft on purpose: the real edge is at half strength, about 0.44 per metre (BLUR in pipeline/streets.py)
export const STREETS = /* glsl */ `#include <map_fragment>
  {
    vec2 m = vMapUv * size;
    float road = (texture2D(roads, vMapUv).r - 0.5) / 0.44;
    float paved = (texture2D(pavements, vMapUv).r - 0.5) / 0.44;
    float g = max(length(fwidth(m)) * 0.6, 0.02);
    float close = 1.0 - smoothstep(0.06, 0.3, g);
    // Slabs in staggered rows, with dark joints
    vec2 q = m * vec2(1.0, 1.6);
    q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 f = abs(fract(q) - 0.5);
    float joint = smoothstep(0.5 - 0.02 - g, 0.5, max(f.x, f.y)) * close;
    float grain = fract(sin(dot(floor(m * 22.0), vec2(12.9898, 78.233))) * 43758.5453);
    float slab = fract(sin(dot(floor(q), vec2(39.346, 11.135))) * 24634.6345);
    vec3 stone = vec3(0.47, 0.42, 0.34) * (1.0 - 0.35 * joint) * mix(1.0, 0.92 + 0.16 * slab, close);
    vec3 asphalt = vec3(0.135, 0.135, 0.145) * mix(1.0, 0.9 + 0.2 * grain, 1.0 - smoothstep(0.015, 0.05, g));
    diffuseColor.rgb = mix(diffuseColor.rgb, stone, smoothstep(-g, g, paved));
    // A light kerb, only where there is a pavement beside the road
    float kerb = smoothstep(-0.28 - g, -0.28 + g, road) * smoothstep(0.1, 0.5, paved);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.59, 0.53), kerb * clamp(0.3 / g, 0.0, 1.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, asphalt, smoothstep(-g, g, road));
  }`;

function texture(file: string): Texture {
  const t = new TextureLoader().load(dataUrl(file));
  t.anisotropy = 8;
  return t;
}

// One channel: a quarter of the graphics memory
function mask(file: string): Texture {
  const t = texture(file);
  t.format = RedFormat;
  t.colorSpace = NoColorSpace;
  return t;
}

export function groundMaterial({ file, width, depth }: SceneData['ground']): MeshLambertMaterial {
  const map = texture(file);
  map.colorSpace = SRGBColorSpace;
  const material = new MeshLambertMaterial({ map });
  const uniforms = {
    roads: { value: mask('roads.webp') },
    pavements: { value: mask('pavements.webp') },
    size: { value: new Vector2(width, depth) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D roads, pavements;\nuniform vec2 size;')
      .replace('#include <map_fragment>', STREETS);
  };
  return material;
}
