// Shared materials, lights and shapes for the engine and the propeller.
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
export { T };
export const M = (c, m, ro, x = {}) => new T.MeshPhysicalMaterial({ color: c, metalness: m, roughness: ro, side: T.DoubleSide, ...x });
export const mat = {
  // The livery: ivory and racing green paint with champagne metal
  ivory: M(0xfbf5e8, .02, .3, { clearcoat: .7, clearcoatRoughness: .18 }), green: M(0x0a4531, .15, .3, { clearcoat: 1, clearcoatRoughness: .1 }), gold: M(0xe9ca94, 1, .2), bronze: M(0xcdbb9c, .95, .27), night: M(0x0a2018, .3, .26, { clearcoat: .8, clearcoatRoughness: .15 }),
  paint: M(0xffffff, .02, .3, { clearcoat: .6, clearcoatRoughness: .22 }), gunmetal: M(0x0d0d0d, .35, .26, { clearcoat: .7, clearcoatRoughness: .2 }), deep: M(0x0b0b0b, .35, .2, { clearcoat: .6, clearcoatRoughness: .2 }),
  chrome: M(0xf6f6f6, 1, .1), steel: M(0xb0b0b0, .95, .3), titan: M(0xb4b4b4, .95, .24), dark: M(0x161616, .5, .4), black: M(0x151515, .2, .6), white: M(0xffffff, 0, .4), liner: M(0xbfbfbf, .35, .5), hot: M(0x838383, .95, .33),
};
export function studio(W, H) {
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.setClearColor(0, 0); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; document.body.append(r.domElement);
  const s = new T.Scene(); s.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), .03).texture; s.environmentIntensity = .7;
  const key = new T.DirectionalLight(0xffffff, 3); key.position.set(-4, 6, 7); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); key.shadow.bias = -.0004; key.shadow.normalBias = .014; s.add(key);
  const rim = new T.DirectionalLight(0xffffff, 3); rim.position.set(6, 3, -4); s.add(rim);
  const G = new T.Group(); s.add(G);
  const add = (g, m, p = [0, 0, 0], rot = [0, 0, 0], to = G) => { const o = new T.Mesh(g, m); o.position.set(...p); o.rotation.set(...rot); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  return { r, s, G, add, shoot: (cam) => { r.render(s, cam); return r.domElement.toDataURL('image/png'); } };
}
/** Points are [radius, z]. The result turns around the z axis, with +z towards the viewer. */
export const turn = (pts, seg = 180) => { const g = new T.LatheGeometry(pts.map(([x, z]) => new T.Vector2(x, z)), seg); g.rotateX(Math.PI / 2); return g; };
export const smooth = (pts, n = 90) => new T.SplineCurve(pts.map((p) => new T.Vector2(...p))).getPoints(n).map((p) => [p.x, p.y]);
/** A blade from r0 to r1 along +y. Each function takes 0..1 along the span. */
export function blade({ r0, r1, chord, twist, sweep, lean = () => 0, thick, nu = 60, nv = 28 }) {
  const pos = [], idx = [], ring = nv * 2;
  for (let i = 0; i <= nu; i++) { const u = i / nu, y = r0 + (r1 - r0) * u, c = chord(u), a = twist(u), ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j < ring; j++) { const up = j < nv, v = up ? j / nv : 1 - (j - nv) / nv, x = (v - .5) * c, camber = .09 * c * Math.sin(Math.PI * v), th = thick(u) * c * 1.5 * (Math.sqrt(Math.max(v, 0)) * (1 - v)) * 1.3, z = camber + (up ? th : -th);
      const X = x + sweep(u) * 1; pos.push(X * ca - z * sa + 0, y, X * sa + z * ca + lean(u)); } }
  for (let i = 0; i < nu; i++) for (let j = 0; j < ring; j++) { const a = i * ring + j, b = i * ring + (j + 1) % ring; idx.push(a, b, a + ring, b, b + ring, a + ring); }
  const top = nu * ring; for (let j = 1; j < ring - 1; j++) idx.push(top, top + j, top + j + 1);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
