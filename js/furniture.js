// Small modelling kit plus every piece in the room. Units are metres, pieces face +z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './../vendor/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from './../vendor/jsm/utils/BufferGeometryUtils.js';

const std = (color, roughness = .7, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
export const FIX = {
  metal: std('#17181b', .45, { metalness: .5 }), dark: std('#1a1715', .8), ceramic: std('#ece6da', .5), pot: std('#b4552c', .85), stoneware: std('#6d6a66', .8),
  soil: std('#2a1d14', 1), leaf: std('#2f5a34', .6, { side: THREE.DoubleSide }), leaf2: std('#4c7a3c', .6, { side: THREE.DoubleSide }), paper: std('#f3efe6', .9),
  brass: std('#b98b45', .35, { metalness: .7 }), curtain: std('#e6dccb', .95, { side: THREE.DoubleSide }),
  bookA: std('#d9cfbd', .9), bookB: std('#24365f', .9), bookC: std('#b8552d', .9), bookD: std('#34302d', .9), bookE: std('#8d8674', .9),
  shade: std('#f4e6cc', .9, { emissive: '#ffb45e', emissiveIntensity: 0, side: THREE.DoubleSide }), bulb: std('#ffe2b0', .5, { emissive: '#ffc070', emissiveIntensity: 0 }),
  screen: std('#0d1420', .3, { emissive: '#9fd4ff', emissiveIntensity: .4 }), jute: std('#a98a5c', 1),
  glass: new THREE.MeshStandardMaterial({ color: '#6f8aa8', roughness: .08, transparent: true, opacity: .3, depthWrite: false })
};
const bookMats = ['bookA', 'bookB', 'bookC', 'bookD', 'bookE', 'bookA'];

// box projection: u follows the grain (longest side), one uv unit is one metre
export function boxUV(g, long = 0) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c);
    const n = [Math.abs(b.x), Math.abs(b.y), Math.abs(b.z)], ax = n[0] > n[1] && n[0] > n[2] ? 0 : n[1] > n[2] ? 1 : 2, o = [0, 1, 2].filter(k => k !== ax);
    if (o[1] === long || (long === ax && o[1] !== 1)) o.reverse();
    for (let j = 0; j < 3; j++) { uv[(i + j) * 2] = p.getComponent(i + j, o[0]); uv[(i + j) * 2 + 1] = p.getComponent(i + j, o[1]); }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
let rs = 7; const R = (a = 0, b = 1) => { rs = (rs * 16807) % 2147483647; return a + (b - a) * rs / 2147483647; };

export class Kit {
  constructor() { this.parts = {}; }
  add(g, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    for (const k in g.attributes) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    (this.parts[mat] ||= []).push(g); return this;
  }
  box(mat, w, h, d, x, y, z, r = 0, rx = 0, ry = 0, rz = 0) {
    const L = w >= h && w >= d ? 0 : h >= d ? 1 : 2, g = r ? new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d);
    return this.add(boxUV(g, L), mat, x, y, z, rx, ry, rz);
  }
  cyl(mat, r1, r2, h, x, y, z, n = 24, rx = 0, ry = 0, rz = 0) { return this.add(boxUV(new THREE.CylinderGeometry(r1, r2, h, n), 1), mat, x, y, z, rx, ry, rz); }
  ball(mat, r, x, y, z, sy = 1) { const g = new THREE.SphereGeometry(r, 20, 14); g.scale(1, sy, 1); return this.add(boxUV(g), mat, x, y, z); }
  lathe(mat, pts, x, y, z) { return this.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 26), mat, x, y, z); }
  leaf(mat, len, w, bend, x, y, z, ry, tilt) {
    const g = new THREE.PlaneGeometry(1, 1, 2, 8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) + .5, s = p.getX(i) * w * Math.pow(Math.sin(Math.PI * Math.min(.98, t * .93 + .07)), .7), a = tilt + bend * t; p.setXYZ(i, s, Math.cos(a) * len * t, Math.sin(a) * len * t + Math.abs(s) * .25); }
    g.computeVertexNormals(); return this.add(g, mat, x, y, z, 0, ry, 0);
  }
  books(x0, x1, y, z, fill = .85, d = .2) {
    for (let x = x0; x < x0 + (x1 - x0) * fill;) { const w = R(.025, .055), h = R(.19, .29); this.box(bookMats[Math.floor(R(0, 5.99))], w - .004, h, d * R(.8, 1), x + w / 2, y + h / 2, z); x += w; } return this;
  }
  build(slots) {
    const g = new THREE.Group();
    for (const k in this.parts) { const s = slots[k], m = new THREE.Mesh(mergeGeometries(this.parts[k]), s || FIX[k]); m.castShadow = m.receiveShadow = true; if (s) m.userData.slot = k; if (k === 'glass') m.castShadow = false; if (k === 'shade' || k === 'bulb') m.castShadow = false; g.add(m); }
    return g;
  }
}

const legs = (k, m, w, d, h, r = .025, sp = 0) => { for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl(m, r, r * .7, h, a * w / 2, h / 2, b * d / 2, 10, b * sp, 0, -a * sp); return k; };
const vase = (k, m, x, y, z, s = 1) => k.lathe(m, [[0, 0], [.06 * s, 0], [.1 * s, .08 * s], [.08 * s, .18 * s], [.03 * s, .25 * s], [.045 * s, .31 * s]], x, y, z);
const tinyPlant = (k, x, y, z, s = 1) => { k.cyl('ceramic', .055 * s, .042 * s, .09 * s, x, y + .045 * s, z, 14); for (let i = 0; i < 9; i++) k.leaf(i % 2 ? 'leaf' : 'leaf2', R(.12, .2) * s, .05 * s, .8, x, y + .08 * s, z, i * 2.4, R(.1, .7)); return k; };
const tableLamp = (k, x, y, z) => k.lathe('ceramic', [[0, 0], [.08, 0], [.12, .09], [.1, .18], [.03, .25], [.03, .3]], x, y, z).lathe('shade', [[.17, .27], [.115, .52]], x, y, z).ball('bulb', .04, x, y + .38, z);
const cushion = (k, x, y, z, s, rx, ry, m = 'accents') => k.box(m, s, s, .15, x, y, z, .07, rx, ry, 0);
const dchair = k => { legs(k, 'woodwork', .4, .4, .46, .022, .04); k.box('accents', .46, .06, .46, 0, .48, 0, .025); for (const a of [-1, 1]) k.cyl('woodwork', .017, .02, .44, a * .2, .68, -.21, 10, -.1); k.box('woodwork', .47, .15, .03, 0, .84, -.235, .012, -.1); return k; };

// size: footprint [w,d]; soft pieces may overlap others; lamp: light height and power
export const KINDS = {
  sofa: { name: 'Sofa', size: [4, 1.9], foot: [[0, -.45, 4, 1], [1.375, 0, 1.25, 1.9]], build(k) {
    k.box('upholstery', 4, .26, 1, 0, .28, -.45, .06).box('upholstery', 1.25, .26, 1.9, 1.375, .28, 0, .06);
    k.box('upholstery', 4, .55, .24, 0, .6, -.82, .09).box('upholstery', .22, .42, 1, -1.89, .48, -.45, .08).box('upholstery', .22, .42, 1, 1.89, .48, -.45, .08);
    for (const [x, d, z] of [[-1.17, .74, -.32], [-.0, .74, -.32], [1.17, 1.6, .1]]) k.box('upholstery', 1.14, .17, d, x, .49, z, .06);
    for (const x of [-1.17, 0, 1.17]) k.box('upholstery', 1.12, .42, .18, x, .76, -.64, .08, -.18);
    cushion(k, -1.45, .76, -.44, .46, -.3, .2); cushion(k, -.35, .76, -.44, .44, -.3, -.25); cushion(k, 1.35, .77, -.44, .5, -.3, -.15);
    for (const x of [-1.85, 0, 1.85]) for (const z of [-.8, 0]) k.cyl('woodwork', .025, .02, .16, x, .08, z, 10); k.cyl('woodwork', .025, .02, .16, 1.85, .08, .85, 10).cyl('woodwork', .025, .02, .16, .9, .08, .85, 10);
  } },
  armchair: { name: 'Armchair', size: [.85, .85], build(k) {
    for (const a of [-1, 1]) { k.box('woodwork', .05, .05, .8, a * .37, .56, 0, .015).box('woodwork', .05, .56, .05, a * .37, .28, .34, .015, .08).box('woodwork', .05, .74, .05, a * .37, .36, -.32, .015, -.12); }
    k.box('woodwork', .7, .05, .05, 0, .3, .32, .01).box('woodwork', .7, .05, .05, 0, .26, -.28, .01).box('upholstery', .68, .15, .68, 0, .38, .03, .06, -.06).box('upholstery', .66, .6, .15, 0, .72, -.3, .07, -.28); cushion(k, 0, .62, -.16, .36, -.35, 0);
  } },
  pouf: { name: 'Pouf', size: [.6, .6], build(k) { k.add(boxUV(new THREE.SphereGeometry(.32, 24, 16).scale(1, .62, 1)), 'accents', 0, .2, 0); k.cyl('accents', .28, .28, .06, 0, .05, 0); } },
  dining: { name: 'Dining table', size: [2.1, .95], build(k) { k.box('woodwork', 2.1, .05, .95, 0, .74, 0, .015).box('woodwork', 1.8, .08, .7, 0, .68, 0); legs(k, 'woodwork', 1.86, .72, .7, .035, .05); vase(k, 'ceramic', -.35, .765, 0, 1.1); k.cyl('stoneware', .11, .08, .1, .25, .815, .05); for (let i = 0; i < 6; i++) k.leaf('leaf2', R(.3, .5), .07, .5, -.35, 1.04, 0, i * 1.1, R(.1, .4)); } },
  chair: { name: 'Dining chair', size: [.5, .5], soft: 1, build: dchair },
  coffee: { name: 'Coffee table', size: [1.05, 1.05], build(k) { k.cyl('woodwork', .54, .52, .05, 0, .39, 0, 40).cyl('woodwork', .36, .36, .025, 0, .2, 0, 32); legs(k, 'woodwork', .62, .62, .38, .025, .08); k.box('paper', .3, .025, .22, -.15, .43, .1, 0, 0, .3).box('bookB', .26, .025, .19, -.14, .455, .1, 0, 0, .5); tinyPlant(k, .2, .415, -.12, 1.1); k.cyl('ceramic', .04, .03, .07, .15, .45, .24, 14); } },
  side: { name: 'Side table and lamp', size: [.5, .5], lamp: [.95, 1.1], build(k) { k.cyl('woodwork', .25, .25, .035, 0, .53, 0, 30).cyl('woodwork', .025, .025, .52, 0, .27, 0, 12).cyl('woodwork', .17, .19, .03, 0, .015, 0, 26); tableLamp(k, 0, .55, 0); k.cyl('ceramic', .035, .03, .06, .15, .58, .1, 12); } },
  credenza: { name: 'Credenza', size: [2.3, .46], build(k) {
    k.box('woodwork', 2.3, .5, .45, 0, .39, 0, .012); for (const x of [-.76, 0, .76]) k.box('woodwork', .735, .44, .015, x, .39, .228).box('brass', .1, .012, .02, x, .56, .245); legs(k, 'metal', 2, .3, .14, .018);
    vase(k, 'dark', -.85, .64, 0, 1.15); vase(k, 'ceramic', -.6, .64, .03, .7); k.cyl('pot', .07, .05, .06, -.1, .67, 0, 18).box('paper', .32, .03, .22, .4, .655, .02, 0, 0, .15).box('bookC', .28, .03, .2, .4, .685, .02, 0, 0, .3); tinyPlant(k, .88, .64, 0, 1.4);
  } },
  floorlamp: { name: 'Floor lamp', size: [.45, .45], lamp: [1.75, 1.5], build(k) { k.cyl('metal', .16, .17, .03, 0, .015, 0).cyl('metal', .013, .013, 1.85, 0, .93, 0, 10).cyl('metal', .011, .011, .4, .17, 1.9, 0, 8, 0, 0, -1.15).lathe('metal', [[.2, 0], [.17, .1], [.08, .18], [0, .2]], .34, 1.76, 0).ball('bulb', .055, .34, 1.81, 0); } },
  bookcase: { name: 'Bookcase', size: [1.5, .38], build(k) {
    for (const x of [-.735, .735]) k.box('woodwork', .035, 2, .36, x, 1, 0); for (let i = 0; i < 6; i++) k.box('woodwork', 1.45, .032, .35, 0, .06 + i * .384, 0); k.box('woodwork', 1.45, 1.95, .015, 0, 1, -.17);
    for (let i = 0; i < 5; i++) { const y = .078 + i * .384; k.books(-.7, i % 2 ? .1 : .7, y, 0, i % 2 ? 1 : .72); if (i % 2) { k.books(.38, .7, y, 0, 1); vase(k, i > 2 ? 'pot' : 'ceramic', .24, y, 0, .75); } } tinyPlant(k, -.35, 2, 0, 1.3); vase(k, 'stoneware', .4, 2, 0, .8);
  } },
  wardrobe: { name: 'Wardrobe', size: [1.7, .65], build(k) { k.box('ceramic', 1.7, 2.25, .62, 0, 1.13, -.01).box('woodwork', .84, 2.17, .025, -.42, 1.13, .31).box('ceramic', .84, 2.17, .025, .425, 1.13, .31).box('metal', .018, .55, .035, -.05, 1.1, .335).box('metal', .018, .55, .035, .05, 1.1, .335); } },
  bed: { name: 'Bed', size: [2, 2.25], build(k) {
    k.box('woodwork', 2, .16, 2.2, 0, .24, 0, .03); legs(k, 'woodwork', 1.8, 1.9, .18, .035); k.box('woodwork', 2.06, 1.05, .07, 0, .72, -1.09, .02).box('upholstery', 1.94, .72, .1, 0, .8, -1.02, .04);
    k.box('bedding', 1.86, .24, 2.05, 0, .43, .03, .08).box('bedding', 1.96, .13, 1.45, 0, .54, .36, .06).box('bedding', 1.97, .07, .26, 0, .61, -.32, .03).box('accents', 1.99, .06, .5, 0, .6, .68, .03);
    for (const x of [-.47, .47]) { k.box('bedding', .74, .15, .45, x, .65, -.74, .07, -.45); cushion(k, x, .75, -.5, .4, -.7, 0); }
  } },
  night: { name: 'Nightstand', size: [.5, .42], lamp: [.95, .9], build(k) { k.box('woodwork', .5, .36, .4, 0, .34, 0, .012).box('woodwork', .45, .14, .012, 0, .42, .204).box('woodwork', .45, .14, .012, 0, .26, .204).ball('brass', .013, 0, .42, .218).ball('brass', .013, 0, .26, .218); legs(k, 'woodwork', .4, .3, .17, .017); tableLamp(k, -.06, .52, -.05); k.box('bookB', .17, .025, .13, .14, .535, .1, 0, 0, .2); } },
  bench: { name: 'Bench', size: [1.35, .42], build(k) { k.box('accents', 1.35, .1, .42, 0, .43, 0, .04).box('woodwork', 1.28, .04, .36, 0, .37, 0); legs(k, 'woodwork', 1.16, .28, .36, .022, .05); } },
  desk: { name: 'Desk', size: [1.8, .75], lamp: [1.05, .8, .62], build(k) {
    k.box('woodwork', 1.8, .035, .75, 0, .74, 0, .01); for (const x of [-.8, .8]) k.box('metal', .03, .73, .03, x, .365, -.3).box('metal', .03, .73, .03, x, .365, .3).box('metal', .03, .03, .62, x, .015, 0);
    k.box('metal', .36, .012, .25, -.1, .765, .02).box('screen', .36, .23, .008, -.1, .885, -.13, 0, -.25).box('paper', .22, .006, .3, -.45, .762, .1, 0, 0, .15).box('bookC', .2, .03, .14, .35, .772, .18, 0, 0, -.2).cyl('stoneware', .035, .03, .08, .28, .8, -.15, 12); tinyPlant(k, -.72, .757, -.18, 1.1);
    k.cyl('metal', .07, .075, .02, .66, .77, -.2).cyl('metal', .008, .008, .32, .6, .92, -.2, 8, 0, 0, .35).cyl('metal', .008, .008, .3, .43, 1.1, -.17, 8, 0, 0, 1.2).lathe('metal', [[.085, 0], [.05, .07], [0, .09]], .28, 1.1, -.15).ball('bulb', .03, .28, 1.11, -.15);
  } },
  office: { name: 'Desk chair', size: [.6, .6], soft: 1, build(k) { for (let i = 0; i < 5; i++) { const a = i * 1.2566; k.box('metal', .3, .025, .035, Math.cos(a) * .15, .07, Math.sin(a) * .15, 0, 0, -a).ball('dark', .03, Math.cos(a) * .29, .03, Math.sin(a) * .29); } k.cyl('metal', .025, .025, .36, 0, .25, 0, 12).box('upholstery', .5, .09, .48, 0, .46, 0, .04).box('upholstery', .46, .52, .07, 0, .82, -.25, .035, -.1).box('metal', .04, .4, .03, 0, .6, -.28, 0, -.1); for (const a of [-1, 1]) k.box('metal', .035, .03, .28, a * .27, .66, -.02).box('metal', .025, .2, .03, a * .27, .56, -.05); } },
  snake: { name: 'Snake plant', size: [.42, .42], build(k) { k.cyl('pot', .19, .14, .3, 0, .15, 0).cyl('soil', .17, .17, .02, 0, .295, 0); for (let i = 0; i < 15; i++) k.leaf(i % 3 ? 'leaf' : 'leaf2', R(.5, .95), .09, R(-.05, .25), R(-.08, .08), .28, R(-.08, .08), i * 2.4, R(.02, .28)); } },
  ficus: { name: 'Rubber fig', size: [.6, .6], build(k) { k.cyl('stoneware', .22, .17, .36, 0, .18, 0).cyl('soil', .2, .2, .02, 0, .355, 0); for (let s = 0; s < 3; s++) { const a = s * 2.1, l = R(1.1, 1.5); k.cyl('soil', .01, .017, l, Math.sin(a) * .1, .35 + l / 2, Math.cos(a) * .1, 8, .13 * Math.cos(a), 0, -.13 * Math.sin(a)); for (let i = 0; i < 15; i++) { const t = .2 + .8 * i / 14; k.leaf(i % 3 ? 'leaf' : 'leaf2', .3, .17, .7, Math.sin(a) * .2 * t, .35 + l * t, Math.cos(a) * .2 * t, i * 2.4 + s, R(.6, 1.2)); } } } },
  palm: { name: 'Bird of paradise', size: [.6, .6], build(k) { k.cyl('dark', .21, .16, .34, 0, .17, 0).cyl('soil', .19, .19, .02, 0, .335, 0); for (let i = 0; i < 9; i++) { const a = i * 2.4, t = R(.12, .5), l = R(.55, 1), x = Math.sin(a) * Math.sin(t) * l, z = Math.cos(a) * Math.sin(t) * l; k.add(new THREE.CylinderGeometry(.009, .014, l, 6).translate(0, l / 2, 0), 'leaf2', 0, .32, 0, t, a, 0); k.leaf(i % 2 ? 'leaf' : 'leaf2', R(.55, .75), .25, .8, x, .3 + Math.cos(t) * l, z, a, t); } } },
  rug: { name: 'Large rug', size: [3.4, 2.7], soft: 1, flat: 1, build(k) { k.box('rugs', 3.4, .025, 2.7, 0, .0145, 0, .01); } },
  round: { name: 'Round rug', size: [2, 2], soft: 1, flat: 1, build(k) { k.cyl('rugs', 1, 1, .022, 0, .0125, 0, 60); } }
};
export const KIND_IDS = Object.keys(KINDS);

const d = Math.PI / 180;
export const LAYOUT = [
  ['rug', -4.35, -2, 90], ['rug', 4.5, -2.45, 0], ['sofa', -6.42, -2.15, 90], ['coffee', -4.3, -1.75, 20], ['side', -7.1, .22, 0], ['credenza', -4.95, -4.72, 0], ['floorlamp', -6.95, -4.6, -40],
  ['dining', -4.9, 2.5, 0], ['chair', -5.4, 3.25, 180], ['chair', -4.4, 3.3, 170], ['chair', -5.35, 1.75, 0], ['chair', -4.4, 1.7, -12], ['snake', -7, 4.45, 0], ['armchair', -1.55, -.3, -105], ['palm', .25, .85, 0], ['ficus', .95, -4.45, 0],
  ['wardrobe', 1.85, -1.75, 90], ['bed', 4.5, -3.8, 0], ['night', 3.1, -4.7, 0], ['night', 5.9, -4.7, 0], ['bench', 4.5, -2.35, 0], ['palm', 6.85, .2, 60],
  ['desk', 4.9, 1.45, 0], ['office', 4.85, 2.25, 170], ['armchair', 6.35, 3.9, -140], ['bookcase', 1.25, 3.2, 90], ['snake', 1.35, 4.5, 0]
].map(([k, x, z, r]) => ({ k, x, z, r }));
export const DEG = d;
