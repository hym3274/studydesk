import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Scenery repeats in world space so crossing a tile boundary does not change the layout.
export const tileLength = 240;

export function randomSequence(seed: number) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

export function place(parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material,
  x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// One draw per material, including all of the differently coloured building parts.
export class Batch {
  private parts: T.BufferGeometry[] = [];
  get empty(){ return this.parts.length===0; }
  // All parts have been expanded into triangles by add(). This boundary
  // remains valid when mergeGeometries concatenates the vertex attributes.
  get vertexCount(){ return this.parts.reduce((n,g)=>n+g.getAttribute('position').count,0); }

  add(shape: T.BufferGeometry, color: number, x: number, y: number, z: number) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.deleteAttribute('uv');
    const rgb = new T.Color(color);
    const colors = new T.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, rgb.r, rgb.g, rgb.b);
    g.setAttribute('color', colors);
    this.parts.push(g.translate(x, y, z));
  }

  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(new T.BoxGeometry(w, h, d), color, x, y, z);
  }

  mesh(material: T.Material) {
    const merged = mergeGeometries(this.parts);
    this.parts = [];
    return new T.Mesh(merged, material);
  }
}

// An extruded polygon in the XZ plane, with its top face pointing up.
export function plate(points: number[][], depth: number, bevel = 0) {
  const outline = new T.Shape(points.map(p => new T.Vector2(p[0]!, -p[1]!)));
  return new T.ExtrudeGeometry(outline, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2,
  }).rotateX(-Math.PI / 2);
}

export function radialTexture() {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x - 31.5, y - 31.5) / 32;
    data.set([255, 255, 255, 255 * Math.max(0, 1 - r) ** 3], (y * n + x) * 4);
  }
  const texture = new T.DataTexture(data, n, n);
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function halo(parent: T.Object3D, texture: T.Texture, color: number, width: number,
  height: number, x: number, y: number, z: number) {
  const sprite = new T.Sprite(new T.SpriteMaterial({
    map: texture, color, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false,
  }));
  sprite.scale.set(width, height, 1);
  sprite.position.set(x, y, z);
  parent.add(sprite);
}

// Release the buffers owned by a scene once, even when districts share
// geometry across tiles. Sprite quads, glow and reflection maps are shared
// by the whole renderer and live longer than an individual chapter.
export function disposeTree(root:T.Object3D){
  const materials=new Set<T.Material>(),buffers=new Set<T.BufferGeometry>(),ramps=new Set<T.Texture>();
  root.traverse(obj=>{
    if(obj instanceof T.Mesh||obj instanceof T.Line||obj instanceof T.Points||obj instanceof T.Sprite){
      if(obj instanceof T.InstancedMesh)obj.dispose();
      if(!(obj instanceof T.Sprite))buffers.add(obj.geometry);
      if(Array.isArray(obj.material))obj.material.forEach(m=>materials.add(m));
      else materials.add(obj.material);
    }
  });
  buffers.forEach(g=>g.dispose());
  materials.forEach(m=>{
    if(m instanceof T.MeshToonMaterial && m.gradientMap)ramps.add(m.gradientMap);
    m.dispose();
  });
  ramps.forEach(t=>t.dispose());
  root.removeFromParent();
}
