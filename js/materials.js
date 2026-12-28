// Every finish is drawn in code: a colour canvas and a bump canvas that tile.
import * as THREE from 'three';

const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 974634541); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const sm = t => t * t * (3 - 2 * t);
// value noise that repeats every (px,py) cells over uv 0..1
function noise(u, v, px, py, s) {
  const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
  const X = n => ((n % px) + px) % px, Y = n => ((n % py) + py) % py;
  const a = hash(X(xi), Y(yi), s), b = hash(X(xi + 1), Y(yi), s), c = hash(X(xi), Y(yi + 1), s), d = hash(X(xi + 1), Y(yi + 1), s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const fbm = (u, v, px, py, s, o = 4) => { let r = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { r += a * noise(u, v, px << i, py << i, s + i); t += a; a *= .5; } return r / t; };
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const step = (a, b, x) => sm(clamp((x - a) / (b - a)));
const TAU = Math.PI * 2;
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// each returns [colour rgb, height 0..1]
const DRAW = {
  wood(u, v, m, floor) {
    let tone = 0, seam = 1, gu = u, gv = v, s = m.seed;
    if (floor) {
      const n = 8, row = Math.floor(v * n), fv = v * n - row, off = hash(row, 3, s), uu = (u + off) % 1, brd = Math.floor(uu * 2);
      const fu = uu * 2 - brd;
      tone = (hash(row, brd, s + 9) - .5) * .5; seam = step(0, .035, fv) * step(0, .035, 1 - fv) * step(0, .004, fu) * step(0, .004, 1 - fu);
      gv = (v + hash(row, brd, s + 4)) % 1;
    }
    const warp = fbm(gu, gv, 2, 4, s, 3);
    const ring = .5 + .5 * Math.sin((gv * m.rings + warp * 1.5) * TAU);
    const fine = noise(gu, gv, 6, 160, s + 20) * .6 + noise(gu, gv, 14, 256, s + 21) * .4;
    let k = clamp(ring * .5 + fine * .55 + tone);
    const c = mix3(m.a, m.b, k);
    const q = .35 + .65 * seam;
    return [[c[0] * q, c[1] * q, c[2] * q], (fine * .5 + .5) * seam];
  },
  marble(u, v, m) {
    const w = fbm(u, v, 3, 3, m.seed, 5), w2 = fbm(u, v, 4, 4, m.seed + 30, 5);
    const vein = Math.pow(1 - Math.abs(Math.sin((u + v + w * 1.5) * Math.PI * 2)), 9), thin = Math.pow(1 - Math.abs(Math.sin((u * 2 - v + w2 * 2.2) * Math.PI * 2)), 16);
    return [mix3(mix3(m.a, m.c, w * .5), m.b, clamp(vein * .75 + thin * .5)), .5];
  },
  travertine(u, v, m) {
    const w = fbm(u, v, 2, 3, m.seed, 3), b = fbm(u, v + w * .12, 2, 18, m.seed + 3, 4), pit = step(.70, .78, fbm(u, v, 14, 50, m.seed + 6, 2));
    return [mix3(mix3(m.a, m.b, b), [m.b[0] * .72, m.b[1] * .68, m.b[2] * .6], pit * .7), .8 - pit * .7];
  },
  slate(u, v, m) {
    const w = fbm(u, v, 4, 6, m.seed, 5), t = tile(u, v, 2, 4, .5, .012), l = fbm(u, v, 3, 24, m.seed + 5, 3);
    const c = mix3(m.a, m.b, clamp(w * .7 + l * .4 - .05)); return [mix3(m.g, c, t), t * (.4 + l * .6)];
  },
  tile(u, v, m) {
    const n = 4, t = tile(u, v, n, n, 0, .03), id = hash(Math.floor(u * n), Math.floor(v * n), m.seed), w = fbm(u, v, 8, 8, m.seed, 4);
    return [mix3(m.g, mix3(m.a, m.b, clamp(id * .6 + w * .4)), t), t * .9 + w * .1];
  },
  terrazzo(u, v, m) {
    const base = mix3(m.a, m.b, fbm(u, v, 8, 8, m.seed, 3)); let best = base;
    for (const n of [9, 20]) {
      const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y);
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
        const a = (xi + i + n) % n, b = (yi + j + n) % n, h = hash(a, b, n), dx = x - (xi + i + .2 + .6 * h), dy = y - (yi + j + .2 + .6 * hash(b, a, n + 1)), an = h * 9;
        const p = Math.abs(dx * Math.cos(an) + dy * Math.sin(an)) * 1.5 + Math.abs(dy * Math.cos(an) - dx * Math.sin(an));
        if (p < .16 + .22 * hash(a, b, n + 5)) best = m.chips[Math.floor(hash(a, b, n + 7) * m.chips.length) % m.chips.length];
      }
    }
    return [best, .5];
  },
  plaster(u, v, m) {
    const a = fbm(u, v, 3, 3, m.seed, 5), b = fbm(u, v, 12, 5, m.seed + 8, 3), k = clamp((a * .75 + b * .35 - .3) * 1.6);
    return [mix3(m.a, m.b, k), .4 + b * .4];
  },
  flat(u, v, m) { const n = noise(u, v, 200, 200, m.seed); return [mix3(m.a, m.b, n * .5 + fbm(u, v, 3, 3, m.seed, 3) * .5), n * .5]; },
  weave(u, v, m) {
    const n = m.n || 64, x = u * n, y = v * n, over = (Math.floor(x) + Math.floor(y)) & 1;
    const f = over ? Math.sin((x % 1) * Math.PI) : Math.sin((y % 1) * Math.PI), sl = noise(u, v, over ? 4 : n, over ? n : 4, m.seed);
    return [mix3(m.a, m.b, clamp(f * .45 + sl * .5)), f];
  },
  plaid(u, v, m) {
    const w = DRAW.weave(u, v, m), l = Math.max(step(.92, 1, Math.cos(u * 4 * TAU)), step(.92, 1, Math.cos(v * 4 * TAU)));
    return [mix3(w[0], m.g, l * .35), w[1]];
  },
  knit(u, v, m) {
    const n = 4, x = u * n, y = v * 8 + Math.abs((x % 1) - .5) * 1.7, f = Math.pow(Math.abs(Math.sin(y * Math.PI)), .55), rib = step(0, .12, x % 1) * step(0, .12, 1 - x % 1), z = noise(u, v, 120, 120, m.seed);
    const h = f * (.6 + .4 * rib); return [mix3(m.b, m.a, clamp(h * .85 + z * .2)), h];
  },
  boucle(u, v, m) {
    const w = fbm(u, v, 24, 24, m.seed, 2), k = Math.abs(Math.sin((w * 3 + noise(u, v, 48, 48, m.seed + 2)) * Math.PI)); return [mix3(m.b, m.a, .25 + .75 * k), k];
  },
  velvet(u, v, m) { const a = fbm(u, v, 3, 2, m.seed, 3), b = noise(u, v, 220, 220, m.seed); return [mix3(m.a, m.b, clamp(a * .85 + b * .15)), b * .3]; },
  leather(u, v, m) {
    const a = fbm(u, v, 30, 30, m.seed, 2), cr = step(.42, .5, a) - step(.5, .58, a), p = fbm(u, v, 3, 3, m.seed + 4, 3); return [mix3(m.a, m.b, clamp(p * .9 - cr * .25)), 1 - cr * .8];
  }
};
function tile(u, v, nx, ny, off, g) {
  const y = v * ny, r = Math.floor(y), x = u * nx + (r % 2 ? off : 0), fx = x - Math.floor(x), fy = y - r;
  return step(0, g, fx) * step(0, g, 1 - fx) * step(0, g * ny / nx, fy) * step(0, g * ny / nx, 1 - fy);
}

let seed = 1;
// size = metres covered by one repeat, L/W/S = lightness, warmth, softness used by the mood reading
const M = (id, name, type, draw, a, b, o = {}) => ({ id, name, type, draw, a: rgb(a), b: rgb(b), hex: o.hex || b, size: 1.1, rough: .8, bump: 1, sheen: 0, seed: seed++ * 17, rings: 7, ...o, c: rgb(o.c || a), g: rgb(o.g || '#777777') });
export const MATS = [
  M('smoked-oak', 'Smoked oak', 'wood', 'wood', '#3b2a1c', '#7a5a3c', { hex: '#5f4630', rough: .62 }),
  M('walnut', 'Walnut', 'wood', 'wood', '#4a2a18', '#8f5733', { hex: '#74452a', rough: .55, rings: 9 }),
  M('white-oak', 'White oak', 'wood', 'wood', '#b08e66', '#e0c59c', { hex: '#cbab80', rough: .65 }),
  M('ash', 'Pale ash', 'wood', 'wood', '#c6b498', '#efe3cc', { hex: '#ddcfb5', rough: .68, rings: 5 }),
  M('honey-oak', 'Honey oak', 'wood', 'wood', '#b57f3c', '#ecc67f', { hex: '#d6a75f', rough: .55 }),
  M('cherry', 'Cherry', 'wood', 'wood', '#6b2a18', '#b4593a', { hex: '#933f28', rough: .45, rings: 6 }),
  M('driftwood', 'Driftwood', 'wood', 'wood', '#77716a', '#b9b2a7', { hex: '#9a938a', rough: .85, rings: 11 }),
  M('ebony', 'Ebony', 'wood', 'wood', '#15110f', '#3a302a', { hex: '#241d1a', rough: .4 }),
  M('calacatta', 'Calacatta', 'stone', 'marble', '#f1f0ee', '#8b9098', { hex: '#e6e5e3', c: '#d9dadc', rough: .2, size: 2.4 }),
  M('travertine', 'Travertine', 'stone', 'travertine', '#e6d5ba', '#c4a884', { hex: '#d8c3a2', rough: .5, size: 1.8 }),
  M('limestone', 'Limestone', 'stone', 'plaster', '#cfc6b6', '#e5dece', { hex: '#dad2c2', rough: .75, size: 2 }),
  M('terrazzo', 'Terrazzo', 'stone', 'terrazzo', '#e9e4db', '#f3efe8', { hex: '#e2d8cb', rough: .3, size: 1.1, chips: ['#c56b45', '#2f4468', '#8a8f8a', '#d9a441', '#5b4a40'].map(rgb) }),
  M('concrete', 'Concrete', 'stone', 'plaster', '#82848a', '#a9abae', { hex: '#97999d', rough: .55, size: 2.6 }),
  M('slate', 'Slate', 'stone', 'slate', '#2c343c', '#59646d', { hex: '#434d56', g: '#1d2226', rough: .6, size: 1.6 }),
  M('marquina', 'Nero marquina', 'stone', 'marble', '#121316', '#e4e0d8', { hex: '#1b1c20', c: '#25272c', rough: .15, size: 2.6 }),
  M('verde', 'Verde marble', 'stone', 'marble', '#1d4034', '#b9d3c0', { hex: '#28503f', c: '#33634f', rough: .18, size: 2.4 }),
  M('terracotta', 'Terracotta tile', 'stone', 'tile', '#a24f2e', '#cf7f55', { hex: '#b96540', g: '#d8c4ab', rough: .8, size: 1.2 }),
  M('linen', 'Linen', 'fabric', 'weave', '#d6d0c3', '#f4f0e7', { hex: '#e9e4d9', size: .5, rough: .95 }),
  M('boucle', 'Bouclé', 'fabric', 'boucle', '#f7f5f0', '#cfcac0', { hex: '#eae6de', size: .5, rough: 1, bump: 2.5 }),
  M('grey-wool', 'Grey wool', 'fabric', 'plaid', '#9fa5ae', '#c9ced6', { hex: '#b5bac2', g: '#7b828d', size: .6, rough: .95 }),
  M('oat-knit', 'Oat knit', 'fabric', 'knit', '#ece3d2', '#a99c86', { hex: '#d9cebb', size: .6, rough: 1, bump: 3 }),
  M('navy-velvet', 'Navy velvet', 'fabric', 'velvet', '#112e60', '#1f4880', { hex: '#1b3d74', size: .9, rough: .85, sheen: .45 }),
  M('ochre-velvet', 'Ochre velvet', 'fabric', 'velvet', '#c08a24', '#e2b04a', { hex: '#d39d36', size: .9, rough: .8, sheen: .7 }),
  M('rust-wool', 'Rust wool', 'fabric', 'boucle', '#df7a44', '#a8481f', { hex: '#c95f2e', size: .45, rough: 1, bump: 2 }),
  M('cognac', 'Cognac leather', 'fabric', 'leather', '#9a4e1c', '#d07b34', { hex: '#b66428', size: .6, rough: .42 }),
  M('charcoal-felt', 'Charcoal felt', 'fabric', 'flat', '#2e3036', '#44474f', { hex: '#383b42', size: .8, rough: 1 }),
  M('sand-limewash', 'Sand limewash', 'paint', 'plaster', '#d5c3a1', '#ebdfc6', { hex: '#e0d1b3', size: 3, rough: .95, bump: .5 }),
  M('chalk', 'Chalk white', 'paint', 'flat', '#efede8', '#f8f7f3', { hex: '#f3f1ec', size: 3, rough: .9, bump: .3 }),
  M('blush', 'Blush plaster', 'paint', 'plaster', '#cf9c88', '#e6bfae', { hex: '#dbae9c', size: 3, rough: .95, bump: .5 }),
  M('clay', 'Burnt clay', 'paint', 'plaster', '#96452b', '#bd6a49', { hex: '#aa583a', size: 3, rough: .95, bump: .5 }),
  M('ochre', 'Ochre', 'paint', 'plaster', '#bf8a35', '#dcae59', { hex: '#ce9c47', size: 3, rough: .95, bump: .5 }),
  M('sage', 'Sage', 'paint', 'flat', '#8b9a7d', '#a1af93', { hex: '#96a488', size: 3, rough: .9, bump: .3 }),
  M('fog', 'Fog blue', 'paint', 'plaster', '#8599ab', '#a9bac8', { hex: '#97a9b9', size: 3, rough: .95, bump: .5 }),
  M('ink', 'Ink blue', 'paint', 'plaster', '#17233f', '#2a3a5f', { hex: '#202e4e', size: 3, rough: .9, bump: .5 }),
  M('soot', 'Soot', 'paint', 'flat', '#222226', '#303036', { hex: '#29292e', size: 3, rough: .9, bump: .3 })
];
const ORDER = ['honey-oak', 'white-oak', 'walnut', 'smoked-oak', 'ebony', 'ash', 'cherry', 'driftwood', 'concrete', 'terrazzo', 'travertine', 'calacatta', 'slate'];
const at = m => { const i = ORDER.indexOf(m.id); return i < 0 ? 99 : i; };
MATS.sort((a, b) => a.type === b.type ? at(a) - at(b) : 0);
export const MAT = Object.fromEntries(MATS.map(m => [m.id, m]));

export const SLOTS = [
  { id: 'floor', name: 'Floor', takes: ['wood', 'stone'] },
  { id: 'left', name: 'Left wall', takes: ['paint', 'wood', 'stone'] },
  { id: 'walls', name: 'Walls', takes: ['paint', 'wood', 'stone'] },
  { id: 'slat', name: 'Slat wall', takes: ['wood', 'paint'] },
  { id: 'upholstery', name: 'Upholstery', takes: ['fabric'] },
  { id: 'accents', name: 'Accents', takes: ['fabric'] },
  { id: 'bedding', name: 'Bedding', takes: ['fabric'] },
  { id: 'rugs', name: 'Rugs', takes: ['fabric'] },
  { id: 'woodwork', name: 'Woodwork', takes: ['wood', 'paint'] }
];
export const SLOT = Object.fromEntries(SLOTS.map(s => [s.id, s]));

function paint(m, n, floor) {
  const c = document.createElement('canvas'), h = document.createElement('canvas'); c.width = c.height = h.width = h.height = n;
  const cx = c.getContext('2d'), hx = h.getContext('2d'), ci = cx.createImageData(n, n), hi = hx.createImageData(n, n), f = DRAW[m.draw];
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) {
    const [k, e] = f(x / n, y / n, m, floor);
    ci.data[i] = k[0]; ci.data[i + 1] = k[1]; ci.data[i + 2] = k[2]; ci.data[i + 3] = 255;
    hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = e * 255; hi.data[i + 3] = 255;
  }
  cx.putImageData(ci, 0, 0); hx.putImageData(hi, 0, 0); return { c, h };
}
const thumbs = {}, sets = {};
export const thumb = id => thumbs[id] ||= paint(MAT[id], 112, false).c.toDataURL();
function texset(id, slot) {
  const floor = slot === 'floor' && MAT[id].type === 'wood', key = id + (floor ? ':f' : '');
  if (sets[key]) return sets[key];
  const { c, h } = paint(MAT[id], 512, floor), mk = (k, srgb) => { const t = new THREE.CanvasTexture(k); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const size = floor ? 2.2 : MAT[id].size, map = mk(c, true), bump = mk(h); bump.repeat.set(1 / size, 1 / size);
  return sets[key] = { map, bump, scale: 1 / size };
}

// One live material per surface. A new finish spreads from the point where it was dropped.
export const ambient = { value: 1 };
export class SlotMaterial extends THREE.MeshStandardMaterial {
  constructor(slot, id) {
    super({ roughness: .8 }); this.slot = slot; this.fin = id;
    const t = texset(id, slot);
    this.map = t.map; this.bumpMap = t.bump;
    this.u = { uOld: { value: t.map }, uNew: { value: t.map }, uS: { value: new THREE.Vector2(t.scale, t.scale) }, uO: { value: new THREE.Vector3() }, uR: { value: 99 }, uHover: { value: 0 }, uSheen: { value: 0 }, uAmb: ambient };
    this.look(id);
    this.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec2 vRaw;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vRaw=uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec2 vRaw; uniform sampler2D uOld,uNew; uniform vec2 uS; uniform vec3 uO; uniform float uR,uHover,uSheen,uAmb; float vEdge;')
        .replace('#include <map_fragment>', 'float wd=distance(vWP,uO); float wk=smoothstep(uR-.5,uR,wd); vEdge=smoothstep(uR-.6,uR-.1,wd)*(1.-smoothstep(uR-.1,uR+.05,wd)); diffuseColor*=mix(texture2D(uNew,vRaw*uS.x),texture2D(uOld,vRaw*uS.y),wk);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.5); totalEmissiveRadiance+=diffuseColor.rgb*rim*uSheen*uAmb+vec3(.25,.75,.9)*(uHover*(.05+.25*rim)+vEdge*.35);');
    };
    this.customProgramCacheKey = () => 'slot';
  }
  look(id) { const m = MAT[id]; this.roughness = m.rough; this.bumpScale = m.bump * (this.slot === 'floor' ? 2 : 1.2); this.u.uSheen.value = m.sheen; }
  swap(id, origin) {
    const t = texset(id, this.slot), u = this.u; u.uOld.value = u.uNew.value; u.uS.value.y = u.uS.value.x; u.uNew.value = t.map; u.uS.value.x = t.scale; u.uO.value.copy(origin); u.uR.value = 0;
    this.bumpMap = t.bump; this.fin = id; this.look(id);
  }
}
