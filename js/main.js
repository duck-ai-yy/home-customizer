import * as THREE from 'three';
import { OrbitControls } from '../vendor/jsm/controls/OrbitControls.js';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from '../vendor/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from '../vendor/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from '../vendor/jsm/environments/RoomEnvironment.js';
import { MATS, MAT, SLOTS, SLOT, thumb, ambient, SlotMaterial } from './materials.js';
import { KINDS, KIND_IDS, LAYOUT, FIX, Kit, DEG } from './furniture.js';
import { buildRoom, X, Z, PARTS } from './room.js';

const PAGE = 'https://claude.ai/artifact/ECGZDrcGN3W6waPWSpxtCh'; // address of the hosted copy, used by Copy link when it runs there
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), V = (x, y, z) => new THREE.Vector3(x, y, z);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;
const small = () => innerWidth <= 900;
const later = () => new Promise(r => setTimeout(r));

// ---------- state ----------
const PRESETS = {
  cozy: { name: 'Cozy', sub: 'golden hour', t: 1104, m: { floor: 'white-oak', left: 'sand-limewash', walls: 'sand-limewash', slat: 'walnut', upholstery: 'boucle', accents: 'rust-wool', bedding: 'linen', rugs: 'oat-knit', woodwork: 'walnut' }, c: ['#e0c9a0', '#d09a55', '#f3ead9', '#bf5a31'] },
  bright: { name: 'Bright', sub: 'midday', t: 768, m: { floor: 'ash', left: 'chalk', walls: 'chalk', slat: 'white-oak', upholstery: 'linen', accents: 'navy-velvet', bedding: 'linen', rugs: 'boucle', woodwork: 'honey-oak' }, c: ['#f4f1ea', '#ead3a2', '#ddd2bd', '#2a3b73'] },
  moody: { name: 'Moody', sub: 'after dark', t: 1332, m: { floor: 'smoked-oak', left: 'ink', walls: 'ink', slat: 'ebony', upholstery: 'cognac', accents: 'ochre-velvet', bedding: 'navy-velvet', rugs: 'charcoal-felt', woodwork: 'walnut' }, c: ['#22304f', '#5a3f2c', '#a4572b', '#d59a35'] }
};
const START = { t: 1104, m: { floor: 'smoked-oak', left: 'sand-limewash', walls: 'sand-limewash', slat: 'walnut', upholstery: 'navy-velvet', accents: 'rust-wool', bedding: 'linen', rugs: 'oat-knit', woodwork: 'walnut' } };
const TIMES = [['Morning', 456, '<path d="M3 18h18M6 14a6 6 0 0 1 12 0M12 3v3M4.5 7.5l1.5 1.5M19.5 7.5 18 9"/>'], ['Midday', 768, '<circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>'], ['Evening', 1110, '<path d="m8 4-3 8h14l-3-8zM12 12v8m-3 0h6"/>'], ['Night', 1332, '<path d="M19 14.5A8 8 0 0 1 9.5 5 8 8 0 1 0 19 14.5Z"/>']];
let nid = 1; const fresh = () => ({ t: START.t, m: { ...START.m }, items: LAYOUT.map(i => ({ id: nid++, ...i })) });
const hhmm = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.round(t) % 60).padStart(2, '0');

// links hold letters, digits and hyphens only
const b36 = (n, l) => Math.round(n).toString(36).padStart(l, '0'), SORTED = MATS.map(m => m.id).sort();
const encode = s => 'room-' + b36(s.t, 3) + SLOTS.map(o => b36(SORTED.indexOf(s.m[o.id]), 1)).join('') + '-' + s.items.map(i => b36(KIND_IDS.indexOf(i.k), 1) + b36((i.x + X) * 80, 2) + b36((i.z + Z) * 80, 2) + b36(((i.r % 360) + 360) % 360, 2)).join('');
function decode(h) {
  const a = /^#?room-([0-9a-z]{3})([0-9a-z]{9})-((?:[0-9a-z]{7})*)$/.exec(h); if (!a) return null;
  const n = v => parseInt(v, 36), s = { t: clamp(n(a[1]), 360, 1420), m: {}, items: [] };
  SLOTS.forEach((o, i) => { const id = SORTED[n(a[2][i])]; s.m[o.id] = id && o.takes.includes(MAT[id].type) ? id : START.m[o.id]; });
  for (const c of a[3].match(/.{7}/g) || []) { const k = KIND_IDS[n(c[0])]; if (k) s.items.push({ id: nid++, k, x: n(c.slice(1, 3)) / 80 - X, z: n(c.slice(3, 5)) / 80 - Z, r: n(c.slice(5)) }); }
  return s;
}
let S = decode(location.hash);
try { S ||= decode(window.claude?.hot?.data?.room || ''); S ||= decode(localStorage.getItem('mood-room') || ''); } catch { }
S ||= fresh();
const past = [], future = []; let now = JSON.stringify(S);
function commit() { const j = JSON.stringify(S); if (j === now) return; past.push(now); if (past.length > 80) past.shift(); future.length = 0; now = j; keep(); }
function keep() { try { localStorage.setItem('mood-room', encode(S)); if (location.hash.startsWith('#room-') && location.hash.slice(1) !== encode(S)) history.replaceState(null, '', location.pathname + location.search); } catch { } $('undo').disabled = !past.length; $('redo').disabled = !future.length; queueThumbs(); }
function travel(from, to) { if (!from.length) return; to.push(now); now = from.pop(); const g = JSON.parse(now); select(null); applyAll(g); keep(); }

const steps = ['Loading the studio', 'Milling the timber', 'Hanging the walls', 'Placing the furniture', 'Turning on the lamps'];
const load = async i => { $('loadT').textContent = steps[i]; $('bar').style.width = 20 * (i + 1) + '%'; await later(); await new Promise(r => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); r(); }); }); };

// ---------- renderer ----------
await load(1);
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); } catch { $('loadT').textContent = 'This browser cannot draw 3D (WebGL is off).'; throw new Error('no webgl'); }
$('stage').append(renderer.domElement); const cv = renderer.domElement;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 1, 120), ctl = new OrbitControls(cam, cv);
Object.assign(ctl, { enableDamping: !calm, dampingFactor: .08, minPolarAngle: .25, maxPolarAngle: 1.36, minAzimuthAngle: -.35, maxAzimuthAngle: 1.75, minDistance: 7, maxDistance: 80, screenSpacePanning: true });
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
await load(2);
const R = buildRoom(scene, S.m);
await load(3);

// ---------- light ----------
const sun = new THREE.DirectionalLight(); sun.castShadow = true; sun.shadow.mapSize.setScalar(touch ? 1536 : 2048); Object.assign(sun.shadow.camera, { left: -10.5, right: 10.5, top: 9, bottom: -9, near: 2, far: 52 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.shadow.radius = 2.2;
const hemi = new THREE.HemisphereLight(), bounce = new THREE.PointLight('#fff', 0, 9, 1.6); bounce.position.set(-3.6, .9, -.5); scene.add(sun, sun.target, hemi, bounce);
const pool = [0, 1, 2, 3, 4, 5, 6].map(i => { const l = new THREE.PointLight('#ffb266', 0, 8, 1.7); if (i < 3) { l.castShadow = true; l.shadow.mapSize.setScalar(512); l.shadow.bias = -.003; l.shadow.normalBias = .05; l.shadow.radius = 3; l.shadow.camera.near = .12; l.shadow.autoUpdate = false; } scene.add(l); return l; });
sun.shadow.autoUpdate = false;
const relight = () => { sun.shadow.needsUpdate = true; for (let i = 0; i < 3; i++) pool[i].shadow.needsUpdate = true; };
// hour, sun power, sun colour, sky power, sky colour, studio window colour, studio floor, lamps, exposure
const KEYS = [
  [6, .5, '#ff9c6e', .55, '#8a96c0', '#6d6f8c', '#161a27', .8, 1.05], [7.6, 4.2, '#ffbf8a', .62, '#a9bfe6', '#c4c0c4', '#222430', .2, 1], [10, 3.6, '#ffe9cc', .85, '#d3e1f3', '#c9d1dc', '#2b2c37', 0, .95],
  [12.8, 3.1, '#fff7ea', .95, '#e0eaf7', '#e2e7ee', '#30313a', 0, .8], [16, 4.6, '#ffd9a0', .75, '#cfdcec', '#cfc8c4', '#2b2b33', 0, .95], [18.4, 6.2, '#ff9d42', .42, '#5f8ad0', '#c2a698', '#1d1f2c', .42, 1],
  [19.7, .15, '#ff7440', .42, '#4e68a6', '#4b4a78', '#151829', 1, 1.08], [21, .55, '#86a2ea', .32, '#3a5394', '#2a3262', '#0f1322', 1, 1.12], [24, .6, '#86a2ea', .3, '#334a88', '#222a56', '#0e111f', 1, 1.12]
];
const C = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
const DAY0 = 5.5, DAY1 = 19.7;
const bodyAngle = h => h < DAY1 ? Math.PI * (h - DAY0) / (DAY1 - DAY0) : Math.PI * (.05 + .3 * (h - DAY1) / 4.3);
const arcPoint = (a, r = 1) => V(-Math.cos(a) * 11.5 * r, Math.sin(a) * 8 * r + .4, 1.2 * r);
const bodyPos = h => arcPoint(bodyAngle(h));
function setLight(t) {
  const h = t / 60; let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], k = clamp((h - a[0]) / (b[0] - a[0]), 0, 1), L = j => a[j] + (b[j] - a[j]) * k;
  sun.intensity = L(1); sun.color = C(a[2], b[2], k); const p = bodyPos(h); sun.position.set(p.x, Math.max(p.y, 2.2) * 1.05, p.z + 1.6).normalize().multiplyScalar(26);
  if (h >= DAY1) sun.position.set(-9, 15, 9);
  const floor = new THREE.Color(MAT[S.m.floor].hex), wall = new THREE.Color(MAT[S.m.left].hex), day = Math.sin(Math.PI * clamp((h - DAY0) / (DAY1 - DAY0), 0, 1));
  hemi.intensity = L(3) * 1.5; hemi.color = C(a[4], b[4], k); hemi.groundColor.copy(floor).lerp(wall, .35).multiplyScalar(.5 + .5 * day);
  bounce.color.copy(wall).lerp(floor, .4).multiply(sun.color); bounce.intensity = h < DAY1 ? 2.6 * sun.intensity / 4 : .4;
  R.sky.uSky.value.copy(C(a[5], b[5], k)); R.sky.uFloor.value.copy(C(a[6], b[6], k));
  const lamp = L(7); lampLevel = lamp; placeLamps();
  FIX.shade.emissiveIntensity = lamp * 1.15; FIX.bulb.emissiveIntensity = lamp * 5; FIX.screen.emissiveIntensity = .35 + lamp * .5;
  R.gold.color.set('#d8964a').multiplyScalar(.55 + lamp * .9); R.blue.color.set('#4f9fd6').multiplyScalar(.4 + lamp * .8);
  scene.environmentIntensity = .12 + .22 * day; ambient.value = .12 + .5 * day; renderer.toneMappingExposure = L(8);
  sun.shadow.needsUpdate = true;
}
let lampLevel = 1;
function placeLamps() {
  const ls = S.items.filter(i => KINDS[i.k].lamp).slice(0, pool.length);
  pool.forEach((l, n) => { const it = ls[n], g = it && G.get(it.id); if (!g) { l.intensity = 0; return; } const [y, p, off = 0] = KINDS[it.k].lamp, a = g.rotation.y; l.position.set(g.position.x, y, g.position.z); if (it.k === 'floorlamp') l.position.add(V(Math.cos(a) * .34, 0, -Math.sin(a) * .34)); if (off) l.position.add(V(Math.cos(a) * .3, 0, -Math.sin(a) * .3)); l.intensity = lampLevel * p * 7.5; });
}

// ---------- furniture ----------
const G = new Map(), proto = {}, items = new THREE.Group(); scene.add(items);
const make = k => { if (!proto[k]) { const kit = new Kit(); KINDS[k].build(kit); proto[k] = kit.build(R.S); } return proto[k].clone(); };
function mount(it) { const g = make(it.k); g.position.set(it.x, 0, it.z); g.rotation.y = it.r * DEG; g.userData.item = it.id; if (it.k === 'round') g.position.y = .004; items.add(g); G.set(it.id, g); return g; }
const byId = id => S.items.find(i => i.id === id);
// oriented rectangles, tested with separating axes
const feet = it => (KINDS[it.k].foot || [[0, 0, ...KINDS[it.k].size]]).map(([x, z, w, d]) => { const a = it.r * DEG, c = Math.cos(a), s = Math.sin(a); return { x: it.x + x * c + z * s, z: it.z - x * s + z * c, w: w / 2 - .02, d: d / 2 - .02, c, s }; });
const walls = PARTS.map(([x, z, w, d]) => ({ x, z, w: w / 2, d: d / 2, c: 1, s: 0 }));
const corners = r => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [r.x + a * r.w * r.c + b * r.d * r.s, r.z - a * r.w * r.s + b * r.d * r.c]);
function hit(a, b) { const A = corners(a), B = corners(b); for (const r of [a, b]) for (const [x, z] of [[r.c, -r.s], [r.s, r.c]]) { const p = A.map(q => q[0] * x + q[1] * z), o = B.map(q => q[0] * x + q[1] * z); if (Math.max(...p) <= Math.min(...o) || Math.max(...o) <= Math.min(...p)) return false; } return true; }
function blocked(it) { const K = KINDS[it.k]; if (K.flat) return false; const f = feet(it); if (f.some(a => walls.some(w => hit(a, w)))) return 'a wall'; if (K.soft) return false; for (const o of S.items) if (o.id !== it.id && !KINDS[o.k].soft && feet(o).some(b => f.some(a => hit(a, b)))) return 'the ' + KINDS[o.k].name.toLowerCase(); return false; }
function inside(it) { const c = feet(it).flatMap(corners), xs = c.map(p => p[0]), zs = c.map(p => p[1]); it.x += Math.max(0, -X + .04 - Math.min(...xs)) - Math.max(0, Math.max(...xs) - X + .02); it.z += Math.max(0, -Z + .04 - Math.min(...zs)) - Math.max(0, Math.max(...zs) - Z + .02); }
function applyAll(n) {
  const old = S; S = n; for (const [id, g] of [...G]) if (!byId(id)) { items.remove(g); G.delete(id); }
  for (const it of S.items) { const g = G.get(it.id) || mount(it); tween(260, k => { g.position.x += (it.x - g.position.x) * k; g.position.z += (it.z - g.position.z) * k; g.rotation.y += (it.r * DEG - g.rotation.y) * k; placeLamps(); relight(); }); }
  let d = 0; for (const s of SLOTS) if (R.S[s.id].fin !== S.m[s.id]) { const id = S.m[s.id]; setTimeout(() => S.m[s.id] === id && reveal(s.id, id), 90 * d++); }
  glide(old.t, S.t); ui();
}

// ---------- materials ----------
const fixedSpot = { floor: V(-.6, 0, 1.9), left: V(-X, 1.5, 0), walls: V(2.2, 2.2, -Z), slat: V(-X + .1, 2.3, -4.1) };
const holder = { upholstery: ['sofa', 'armchair', 'bed'], bedding: ['bed'], accents: ['pouf', 'sofa', 'chair'], rugs: ['rug', 'round'], woodwork: ['dining', 'credenza', 'bookcase'] };
function anchor(slot) { if (fixedSpot[slot]) return fixedSpot[slot]; for (const k of holder[slot]) { const it = S.items.find(i => i.k === k); if (it) return G.get(it.id).localToWorld(k === 'sofa' ? V(-.3, .6, -.2) : k === 'bed' ? V(-.1, .62, .15) : V(0, .5, 0)); } return null; }
function reveal(slot, id, from) { const m = R.S[slot]; m.swap(id, from || anchor(slot) || V(0, 0, 0)); tween(calm ? 1 : 1100, k => { m.u.uR.value = .3 + k * k * 19; }, () => { m.u.uR.value = 99; }); R.drawArt(S.m); setLight(S.t); stale.furn = true; if (tab === 'furniture') setTimeout(furnThumbs, 60); }
function setMat(slot, id, from) { if (S.m[slot] === id) return; S.m[slot] = id; reveal(slot, id, from); toast(MAT[id].name + ' on the ' + SLOT[slot].name.toLowerCase()); commit(); ui(); }

// ---------- tween + frame loop ----------
const tws = new Set(); let dirty = 3, idle = 0, level = 0, slow = 0, fine = true;
function tween(ms, fn, done) { const t = { s: performance.now(), ms, fn, done }; tws.add(t); wake(); return t; }
const ease = k => 1 - Math.pow(1 - k, 3), wake = (n = 2) => { dirty = Math.max(dirty, n); };
let tg = null; function glide(a, b) { tws.delete(tg); if (a === b) return setTime(b); tg = tween(calm ? 1 : 1200, k => setTime(a + (b - a) * k, true), () => setTime(b)); }
function setTime(t, soft) { if (!soft) S.t = t; shownT = t; setLight(t); clockUI(t); wake(); }
let shownT = S.t;

const msaa = !touch, comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: msaa ? 4 : 0 })), gtao = new GTAOPass(scene, cam, 8, 8), bloom = new UnrealBloomPass(new THREE.Vector2(8, 8), .26, .5, 1.5), smaa = new SMAAPass();
gtao.updateGtaoMaterial({ radius: .55, distanceExponent: 1.2, thickness: 1.4, scale: 1.25, samples: touch ? 8 : 16 }); gtao.updatePdMaterial({ radius: 6, samples: 12, lumaPhi: 10, depthPhi: 2, normalPhi: 3, radiusExponent: 1.5, rings: 2 }); gtao.blendIntensity = .95;
comp.addPass(new RenderPass(scene, cam)); comp.addPass(gtao); comp.addPass(bloom); comp.addPass(new OutputPass()); comp.addPass(smaa);
function quality(l) { const r = Math.min(devicePixelRatio || 1, touch ? 2 : 1.75) * [1, .75, .55][l]; gtao.enabled = l < 2; renderer.setPixelRatio(r); renderer.setSize(innerWidth, innerHeight, false); comp.setPixelRatio(r); comp.setSize(innerWidth, innerHeight); }
function shape() {
  cam.aspect = innerWidth / innerHeight; const s = small(), top = s ? 118 : 60, bot = s ? $('tray').offsetHeight + 10 : 90;
  cam.setViewOffset(innerWidth, innerHeight, s || bare() ? 0 : -18, (bot - top) / 2 - (s ? innerHeight * .03 : 22), innerWidth, innerHeight); cam.updateProjectionMatrix(); quality(fine ? 0 : level); wake(3);
}
const desk = matchMedia('(min-width:901px)'), seat = () => desk.matches ? $('day').append($('sky')) : $('tray').insertBefore($('sky'), $('tabs')); desk.onchange = seat; seat();
const bare = () => document.body.classList.contains('bare');
const far = () => { const a = innerWidth / innerHeight; return a > 1.45 ? 42 : a > 1 ? 42 * 1.45 / a : a > .75 ? 56 : 34.5 / a; };
const VIEWS = [['Whole room', () => [.70, .98, far(), 0, -.2, -.2]], ['Living room', () => [.95, .98, far() * .5, -4.6, .5, -1.9]], ['Bedroom', () => [.42, .92, far() * .46, 4.4, .5, -3]], ['Study', () => [.3, .9, far() * .42, 4.8, .5, 2.2]], ['From above', () => [.02, .28, far() * .98, 0, 0, 0]]];
let view = 0;
const place = ([az, po, d, x, y, z]) => { ctl.target.set(x, y, z); cam.position.setFromSphericalCoords(d, po, az).add(ctl.target); ctl.update(); };
function goView(n, say = true) { view = n; const [name, f] = VIEWS[n], to = f(), sp = new THREE.Spherical().setFromVector3(cam.position.clone().sub(ctl.target)), fr = [sp.theta, sp.phi, sp.radius, ...ctl.target.toArray()]; ctl.enableDamping = false; tween(calm ? 1 : 1300, k => place(fr.map((v, i) => v + (to[i] - v) * k)), () => { ctl.enableDamping = !calm; }); if (say) toast(name); }

let last = 0;
function frame(t) {
  requestAnimationFrame(frame);
  for (const w of [...tws]) { const k = clamp((performance.now() - w.s) / w.ms, 0, 1); w.fn(ease(k)); if (k === 1) { tws.delete(w); w.done?.(); } wake(); }
  if (ctl.enabled) ctl.update();
  if (hoverAt) doHover();
  if (dirty > 0) {
    // slow devices move at a lower resolution and sharpen again at rest
    const dt = t - last; if (last && dt < 400) { slow = slow * .9 + dt * .1; if (slow > 34 && level < 2) { level++; slow = 16; fine = false; quality(level); } }
    if (fine && level) { fine = false; quality(level); }
    dirty--; idle = 0; last = t; comp.render(); overlay();
  } else { last = 0; if (++idle === 10) { if (!fine) { fine = true; quality(0); comp.render(); } sight(); } if (idle > 14 && thumbQ.length) thumbJob(); }
}
ctl.addEventListener('change', () => wake());

// ---------- overlay: swatches, wires, sun ----------
const PINS = ['upholstery', 'slat', 'walls', 'floor', 'bedding'], pins = {}, NS = 'http://www.w3.org/2000/svg';
for (const s of PINS) { const b = document.createElement('button'), l = document.createElementNS(NS, 'line'), c = document.createElementNS(NS, 'circle'); b.innerHTML = '<i class="sw"></i><span><em style="font-style:normal"></em><small></small></span>'; c.setAttribute('r', 3.5); $('wires').append(l, c); $('pins').append(b); pins[s] = { b, l, c, see: 1 }; b.dataset.slot = s; b.setAttribute('aria-label', 'Choose a finish for the ' + SLOT[s].name.toLowerCase()); }
const toScreen = v => { const p = v.clone().project(cam); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, z: p.z }; };
function overlay() {
  if (bare()) return; const s = small(), sq = s ? 54 : innerHeight < 900 ? 62 : 78, cw = s ? 58 : 84, gap = s ? 0 : 108, lo = s ? 12 : 340, hi = innerWidth - (s ? 12 : 300) - cw, y0 = s ? 122 : 76, h = sq + 38;
  const L = PINS.map(k => { const a = anchor(k), p = a && toScreen(a); return { k, p, on: p && p.z < 1 && p.x > 0 && p.x < innerWidth && p.y > y0 + 30 && p.y < innerHeight - (s ? 190 : 60) }; });
  const show = s ? L : L.filter(o => o.on); show.forEach((o, i) => { o.x = s ? lo + i * (hi - lo) / 4 : clamp(o.p.x - cw / 2, lo, hi); });
  if (!s) { show.sort((a, b) => a.x - b.x); for (let i = 1; i < show.length; i++) show[i].x = Math.max(show[i].x, show[i - 1].x + gap); const n = show.length; if (n && show[n - 1].x > hi) { show[n - 1].x = hi; for (let i = n - 2; i >= 0; i--) show[i].x = Math.min(show[i].x, show[i + 1].x - gap); } if (n && show[0].x < lo) show.forEach((o, i) => o.x = lo + i * Math.min(gap, (hi - lo) / Math.max(1, n - 1))); }
  for (const o of L) { const P = pins[o.k], v = o.on ? (P.see ? 1 : .32) : 0; P.b.style.opacity = v; P.b.style.pointerEvents = v ? '' : 'none'; P.l.style.opacity = P.c.style.opacity = o.on && o.p.y > y0 + h ? v : 0; if (!v || o.x == null) continue; P.b.style.transform = `translate(${o.x}px,${y0}px)`; P.l.setAttribute('x1', o.x + cw / 2); P.l.setAttribute('y1', y0 + h); P.l.setAttribute('x2', o.p.x); P.l.setAttribute('y2', o.p.y); P.c.setAttribute('cx', o.p.x); P.c.setAttribute('cy', o.p.y); }
  let d = ''; for (let i = 0; i <= 48; i++) { const p = toScreen(arcPoint(Math.PI * i / 48)); d += (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1); } $('arc').setAttribute('d', d);
  const h0 = shownT / 60, q = toScreen(bodyPos(h0)); $('sun').style.transform = `translate(${q.x}px,${q.y}px)`; $('sun').classList.toggle('moon', h0 >= DAY1);
  if (sel) { const it = byId(sel); if (it) { const p = toScreen(G.get(sel).localToWorld(V(0, 1.15, 0))), w = $('pick').offsetWidth || 220; $('pick').style.transform = `translate(${clamp(p.x - w / 2, 8, innerWidth - w - 8)}px,${clamp(p.y - 62, s ? 112 : 70, innerHeight - 260)}px)`; } }
}
const ray = new THREE.Raycaster(), pt = new THREE.Vector2();
function sight() { if (bare()) return; for (const k of PINS) { const a = anchor(k); if (!a) continue; const d = a.clone().sub(cam.position), L = d.length(); ray.set(cam.position, d.normalize()); ray.far = L - .35; pins[k].see = !ray.intersectObjects([R.room, items], true).length; } ray.far = Infinity; overlay(); }
function pickAt(x, y) { pt.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(pt, cam); for (const h of ray.intersectObjects([R.room, items], true)) { if (h.object.material === FIX.glass || h.object.userData.fx) continue; let o = h.object, item = null; while (o) { if (o.userData.item) { item = o.userData.item; break; } o = o.parent; } return { slot: h.object.userData.slot, item, point: h.point }; } return null; }
const plane = new THREE.Plane(V(0, 1, 0), 0), ground = (x, y) => { pt.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(pt, cam); return ray.ray.intersectPlane(plane, V(0, 0, 0)); };

// ---------- selection ----------
let sel = null, slotSel = null, fx = null; const tint = new THREE.MeshBasicMaterial({ color: '#7fdcff', transparent: true, opacity: .22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), edge = new THREE.LineBasicMaterial({ color: '#a8ebff', transparent: true, opacity: .9 });
function select(id) {
  if (fx) { fx.removeFromParent(); fx = null; } sel = id; const it = id && byId(id); $('pick').hidden = !it;
  if (it) { const g = G.get(id); fx = new THREE.Group(); for (const m of g.children) if (m.isMesh) { const c = new THREE.Mesh(m.geometry, tint); c.userData.fx = 1; fx.add(c); } for (const [x, z, w, d] of KINDS[it.k].foot || [[0, 0, ...KINDS[it.k].size]]) { const a = w / 2 + .08, b = d / 2 + .08, l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([V(x - a, .035, z - b), V(x + a, .035, z - b), V(x + a, .035, z + b), V(x - a, .035, z + b)]), edge); l.userData.fx = 1; l.raycast = () => {}; fx.add(l); } g.add(fx); $('pick').firstElementChild.textContent = KINDS[it.k].name; }
  wake();
}
function pickSlot(id) { slotSel = id; if (id) { const t = SLOT[id].takes; if (!t.includes(tab)) setTab(MAT[S.m[id]].type, true); $('for').firstElementChild.textContent = 'Choosing for the ' + SLOT[id].name.toLowerCase(); } $('for').hidden = !id; ui(); glowSlots(id ? [id] : []); }
const glow = new Set(); function glowSlots(l, v = .8) { for (const s of SLOTS) R.S[s.id].u.uHover.value = l.includes(s.id) ? v : 0; wake(); if (l.length === 1 && v < 1) tween(900, k => { R.S[l[0]].u.uHover.value = v * (1 - k); }); }
function turn() { const it = byId(sel); if (!it) return; const g = G.get(sel), r0 = it.r; it.r = it.r + 45; const o = { x: it.x, z: it.z }; inside(it); const b = blocked(it); if (b) { it.r = r0 + 90; Object.assign(it, o); inside(it); if (blocked(it)) { it.r = r0; Object.assign(it, o); return toast('No space to turn here · move it away from ' + b); } } tween(260, k => { g.rotation.y = (r0 + (it.r - r0) * k) * DEG; g.position.x += (it.x - g.position.x) * k; g.position.z += (it.z - g.position.z) * k; placeLamps(); relight(); }, commit); }
function remove() { const it = byId(sel); if (!it) return; const g = G.get(sel); select(null); S.items = S.items.filter(i => i !== it); items.remove(g); G.delete(it.id); placeLamps(); relight(); wake(); toast(KINDS[it.k].name + ' taken out · Undo brings it back'); commit(); }
function addItem(k, x, z) { const it = { id: nid++, k, x, z, r: 0 }; S.items.push(it); inside(it); mount(it); placeLamps(); relight(); return it; }
function addFree(k) { const it = addItem(k, -.8, 2.2), g = G.get(it.id); let ok = false; const c = ctl.target; const cells = []; for (let x = -6.8; x < 7; x += .3) for (let z = -4.6; z < 4.7; z += .3) cells.push([x, z]); cells.sort((a, b) => Math.hypot(a[0] - c.x + .8, a[1] - c.z - 1.6) - Math.hypot(b[0] - c.x + .8, b[1] - c.z - 1.6)); for (const r of [0, 90]) { for (const [x, z] of cells) { it.r = r; it.x = x; it.z = z; inside(it); if (!blocked(it)) { ok = true; break; } } if (ok) break; } if (!ok) { S.items.pop(); items.remove(g); G.delete(it.id); return toast('No room left for that · take something out first'); } it.x = +it.x.toFixed(3); g.position.set(it.x, g.position.y, it.z); g.rotation.y = it.r * DEG; placeLamps(); relight(); select(it.id); toast(KINDS[k].name + ' added · drag it where you want it'); commit(); }

// ---------- pointer: room ----------
let P = null, hoverAt = null, lastTip = '';
addEventListener('pointerdown', e => {
  if (e.target !== cv) return; hoverAt = null; $('tip').hidden = true;
  if (P) { if (P.moved && P.item) endMove(); P = null; ctl.enabled = true; return; }
  if (e.button) return; const h = pickAt(e.clientX, e.clientY); P = { x: e.clientX, y: e.clientY, h, item: h?.item, t: performance.now() };
  if (P.item) { ctl.enabled = false; const it = byId(P.item), g = ground(P.x, P.y); P.from = { x: it.x, z: it.z }; P.off = { x: it.x - g.x, z: it.z - g.z }; }
}, true);
addEventListener('pointermove', e => {
  if (drag) return dragMove(e);
  if (!P) { if (e.target === cv && e.pointerType === 'mouse') hoverAt = e; else if (!$('tip').hidden) { $('tip').hidden = true; hoverAt = null; } return; }
  if (!P.moved && Math.hypot(e.clientX - P.x, e.clientY - P.y) < (e.pointerType === 'mouse' ? 4 : 9)) return;
  if (!P.moved) { P.moved = true; if (P.item) { select(P.item); $('pick').hidden = true; cv.style.cursor = 'grabbing'; } }
  if (P.item) { const g = ground(e.clientX, e.clientY); if (!g) return; moveTo(byId(P.item), g.x + P.off.x, g.z + P.off.z); }
});
function moveTo(it, x, z) { it.x = clamp(x, -X, X); it.z = clamp(z, -Z, Z); inside(it); const g = G.get(it.id); g.position.x = it.x; g.position.z = it.z; const b = blocked(it); tint.color.set(b ? '#ff5a4a' : '#7fdcff'); edge.color.set(b ? '#ff8a7a' : '#a8ebff'); placeLamps(); relight(); wake(); return b; }
function endMove() { const it = byId(P.item), b = blocked(it); tint.color.set('#7fdcff'); edge.color.set('#a8ebff'); if (b) { const g = G.get(it.id), f = P.from; it.x = f.x; it.z = f.z; tween(300, k => { g.position.x += (it.x - g.position.x) * k; g.position.z += (it.z - g.position.z) * k; placeLamps(); relight(); }); toast('That lands on ' + b + ' · put back'); } $('pick').hidden = false; cv.style.cursor = ''; commit(); wake(); }
const up = e => {
  if (drag) return dragEnd(e); if (!P) return; const p = P;
  if (p.moved && p.item) endMove();
  else if (!p.moved && e.type === 'pointerup') { if (p.item) { select(p.item); if (p.h.slot) pickSlot(p.h.slot); } else { select(null); pickSlot(p.h?.slot || null); } }
  P = null; ctl.enabled = true; wake();
};
addEventListener('pointerup', up); addEventListener('pointercancel', up);
function doHover() { const e = hoverAt; hoverAt = null; const h = pickAt(e.clientX, e.clientY), T = $('tip'); if (!h || (!h.slot && !h.item)) { T.hidden = true; cv.style.cursor = ''; return; } cv.style.cursor = h.item ? 'grab' : 'pointer'; const key = (h.slot || '') + (h.item || ''); if (key !== lastTip || T.hidden) { lastTip = key; const it = h.item && byId(h.item), a = h.slot ? SLOT[h.slot].name + ' · ' + MAT[S.m[h.slot]].name : KINDS[it.k].name, b = it ? KINDS[it.k].name + ' · drag to move' : 'Takes ' + SLOT[h.slot].takes.join(' or ') + ' · click to choose'; T.textContent = a; const s = document.createElement('small'); s.textContent = b; T.append(s); T.hidden = false; } T.style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - 270)}px,${e.clientY - 62}px)`; }

// ---------- pointer: swatches and pieces out of the tray ----------
let drag = null;
function grab(e, o) { if (e.button) return; drag = { ...o, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' }; }
function dragMove(e) {
  const d = drag; d.cx = e.clientX; d.cy = e.clientY;
  if (!d.on) { const dx = Math.abs(e.clientX - d.x), dy = Math.abs(e.clientY - d.y); if (Math.hypot(dx, dy) < 7 || (d.touch && d.shelf && dx > dy)) return; d.on = true; select(null); if (d.mat) { d.g = document.createElement('i'); d.g.className = 'sw ghost'; d.g.style.backgroundImage = `url(${thumb(d.mat)})`; document.body.append(d.g); } }
  const over = document.elementFromPoint(e.clientX, e.clientY) === cv;
  if (d.mat) { const y = e.clientY - (d.touch ? 34 : 0); d.g.style.transform = `translate(${e.clientX}px,${y}px) rotate(-4deg)`; const h = pickAt(e.clientX, y), ok = over && h?.slot && SLOT[h.slot].takes.includes(MAT[d.mat].type); d.hit = ok ? h : null; d.bad = over && h?.slot && !ok ? h.slot : null; const l = ok ? [h.slot] : SLOTS.filter(s => s.takes.includes(MAT[d.mat].type)).map(s => s.id); const key = l.join() + ok; if (key !== d.key) { d.key = key; glowSlots(l, ok ? 1.6 : 1.01 * .35 + .66); if (!ok) for (const s of l) R.S[s].u.uHover.value = .35; } }
  else { const g = ground(e.clientX, e.clientY - (d.touch ? 30 : 0)); if (over && g && !d.it) { d.it = addItem(d.kind, g.x, g.z); select(d.it.id); $('pick').hidden = true; } if (d.it && g) d.block = moveTo(d.it, g.x, g.z); d.over = over; }
}
function dragEnd(e) {
  const d = drag; drag = null; d.g?.remove();
  if (!d.on) { if (e.type === 'pointerup' && !(d.touch && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9)) d.tap?.(); return; }
  if (d.mat) { glowSlots([]); if (e.type === 'pointerup' && d.hit) setMat(d.hit.slot, d.mat, d.hit.point); else if (d.bad) toast('The ' + SLOT[d.bad].name.toLowerCase() + ' takes ' + SLOT[d.bad].takes.join(' or ')); }
  else if (d.it) { tint.color.set('#7fdcff'); edge.color.set('#a8ebff'); if (!d.over || d.block || e.type !== 'pointerup') { select(null); items.remove(G.get(d.it.id)); G.delete(d.it.id); S.items = S.items.filter(i => i !== d.it); placeLamps(); relight(); wake(); if (d.block) toast('That lands on ' + d.block); } else { $('pick').hidden = false; toast(KINDS[d.kind].name + ' added'); commit(); wake(); } }
}
addEventListener('click', e => { if (e.detail && e.target.closest('#shelf,#pins')) e.preventDefault(); }, true);

// ---------- panels ----------
let tab = 'fabric'; const TABS = [['wood', 'Wood'], ['stone', 'Stone'], ['fabric', 'Fabric'], ['paint', 'Paint'], ['furniture', 'Furniture']], HOME = { wood: 'floor', stone: 'floor', fabric: 'upholstery', paint: 'walls' };
$('tabs').innerHTML = TABS.map(t => `<button role="tab" data-t="${t[0]}">${t[1]}</button>`).join('');
$('presets').innerHTML = Object.entries(PRESETS).map(([k, p]) => `<button data-p="${k}"><i>${p.c.map(c => `<b style="background:${c}"></b>`).join('')}</i>${p.name}<small>${p.sub}</small></button>`).join('');
$('score').innerHTML = ['Cozy', 'Bright', 'Moody'].map(n => `<div>${n}<b></b><u><i></i></u></div>`).join('');
$('times').innerHTML = TIMES.map(t => `<button data-t="${t[1]}"><svg viewBox="0 0 24 24">${t[2].replace(/(\.\d)00/g, '$1')}</svg><canvas width="224" height="128"></canvas><span>${t[0]}<small>${hhmm(t[1])}</small></span></button>`).join('');
$('ticks').innerHTML = TIMES.map(t => { const k = (t[1] - 360) / 1060; return `<i style="left:calc(${k * 100}% + ${11 - 22 * k}px)"></i>`; }).join('');
$('slots').innerHTML = SLOTS.map(s => `<button data-s="${s.id}"><i class="sw"></i><small>${s.name}</small><span></span></button>`).join('');
function setTab(t, keepSlot) { if (tab === t && $('shelf').children.length) return; tab = t; if (!keepSlot && slotSel && !SLOT[slotSel].takes.includes(t)) pickSlot(null); shelf(); }
function shelf() {
  const box = $('shelf'); box.scrollLeft = 0;
  if (tab === 'furniture') { box.innerHTML = KIND_IDS.map(k => `<button class="piece" data-k="${k}"><img alt="" src="${furn[k] || 'data:image/gif;base64,R0lGODlhAQABAAAAACw='}">${KINDS[k].name}</button>`).join(''); furnThumbs(); }
  else box.innerHTML = MATS.filter(m => m.type === tab).map(m => `<button data-m="${m.id}"><i class="sw" style="background-image:url(${thumb(m.id)})"></i>${m.name}</button>`).join('');
  ui();
}
const useMat = id => { const s = slotSel && SLOT[slotSel].takes.includes(MAT[id].type) ? slotSel : HOME[MAT[id].type]; setMat(s, id); };
$('shelf').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b) return; if (e.pointerType !== 'mouse') b.releasePointerCapture?.(e.pointerId); const { m, k } = b.dataset; grab(e, m ? { mat: m, shelf: 1, tap: () => useMat(m) } : { kind: k, shelf: 1, tap: () => addFree(k) }); });
$('shelf').addEventListener('click', e => { if (e.detail) return; const b = e.target.closest('button'); if (b) b.dataset.m ? useMat(b.dataset.m) : addFree(b.dataset.k); });
$('shelf').addEventListener('wheel', e => { if (!e.deltaX) $('shelf').scrollLeft += e.deltaY; }, { passive: true });
$('pins').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (b) { if (e.pointerType !== 'mouse') b.releasePointerCapture?.(e.pointerId); grab(e, { mat: S.m[b.dataset.slot], tap: () => { select(null); pickSlot(b.dataset.slot); } }); } });
$('pins').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !e.detail) pickSlot(b.dataset.slot); });
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.t); };
$('slots').onclick = e => { const b = e.target.closest('button'); if (b) { select(null); pickSlot(slotSel === b.dataset.s ? null : b.dataset.s); } };
$('for').lastElementChild.onclick = () => pickSlot(null);
$('presets').onclick = e => { const b = e.target.closest('button'); if (!b) return; const p = PRESETS[b.dataset.p]; pickSlot(null); applyAll({ ...S, t: p.t, m: { ...p.m } }); commit(); toast(p.name + ' · ' + hhmm(p.t)); };
$('times').onclick = e => { const b = e.target.closest('button'); if (!b) return; glide(shownT, +b.dataset.t); S.t = +b.dataset.t; commit(); ui(); };
$('time').oninput = e => { tws.delete(tg); setTime(+e.target.value); sunny(); }; $('time').onchange = () => { commit(); ui(); };
let sunT; const sunny = () => { document.body.classList.add('sunny'); clearTimeout(sunT); sunT = setTimeout(() => document.body.classList.remove('sunny'), 900); };
$('sun').onpointerdown = e => { e.preventDefault(); tws.delete(tg); const b = $('sun'); b.setPointerCapture(e.pointerId); b.classList.add('drag'); const night = shownT / 60 >= DAY1; b.onpointermove = m => { let best = 1e9, bt = shownT; for (let t = night ? 1183 : 360; t <= (night ? 1420 : 1181); t += 3) { const p = toScreen(bodyPos(t / 60)), d = (p.x - m.clientX) ** 2 + (p.y - m.clientY) ** 2; if (d < best) { best = d; bt = t; } } setTime(bt); }; b.onpointerup = b.onpointercancel = () => { b.onpointermove = null; b.classList.remove('drag'); commit(); ui(); }; };
$('sun').onkeydown = e => { const d = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15 }[e.key]; if (d) { e.preventDefault(); setTime(clamp(S.t + d, 360, 1420)); commit(); ui(); } };
$('turn').onclick = turn; $('remove').onclick = remove; $('undo').onclick = () => travel(past, future); $('redo').onclick = () => travel(future, past);
$('cam').onclick = () => goView((view + 1) % VIEWS.length); $('help').onclick = () => $('about').showModal(); $('close').onclick = () => $('about').close();
$('about').onclick = e => { if (e.target === $('about')) $('about').close(); };
$('reset').onclick = () => { $('about').close(); pickSlot(null); select(null); applyAll(fresh()); commit(); goView(0, false); toast('Fresh start · Undo brings your room back'); };
const setBare = v => { select(null); document.body.classList.toggle('bare', v); $('show').hidden = !v; shape(); }; $('hide').onclick = () => setBare(true); $('show').onclick = () => setBare(false);
let toastT; function toast(s) { const t = $('toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }
addEventListener('keydown', e => {
  if ($('about').open) return; const z = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'; if (z) { e.preventDefault(); return e.shiftKey ? travel(future, past) : travel(past, future); } if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'r' || e.key === 'R') turn(); else if (e.key === 'Delete' || e.key === 'Backspace') remove(); else if (e.key === 'c') $('cam').click(); else if (e.key === 'h') setBare(!bare()); else if (e.key === '?') $('help').click(); else if (e.key === 'Escape') { if (bare()) setBare(false); select(null); pickSlot(null); }
});
$('link').onclick = async () => { const c = encode(S); try { history.replaceState(null, '', '#' + c); } catch { } try { await navigator.clipboard.writeText((window.claude?.use ? PAGE : location.href.split('#')[0]) + '#' + c); toast('Link to this room copied'); } catch { toast('Copying was blocked by the browser'); } };
let dl = null; if (window.claude?.use) { $('save').hidden = true; window.claude.use('downloads').then(d => { dl = d; $('save').hidden = !d; }, () => { }); }
$('save').onclick = async () => { const k = sel; select(null); quality(0); comp.render(); const blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (k) select(k); const filename = 'home-customizer-' + hhmm(S.t).replace(':', '') + '.png'; try { if (dl) await dl.save({ filename, data: blob }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); } toast('Picture saved'); } catch { toast('The picture was not saved'); } };

// ---------- mood reading ----------
const WEIGHT = { floor: .2, left: .11, walls: .22, slat: .08, upholstery: .13, accents: .06, bedding: .08, rugs: .06, woodwork: .06 };
function mood() {
  let L = 0, W = 0, F = 0; for (const s in WEIGHT) { const m = MAT[S.m[s]], c = m.hex, r = parseInt(c.slice(1, 3), 16) / 255, g = parseInt(c.slice(3, 5), 16) / 255, b = parseInt(c.slice(5, 7), 16) / 255; L += WEIGHT[s] * (.3 * r + .59 * g + .11 * b); W += WEIGHT[s] * (r - b); F += WEIGHT[s] * { wood: .9, fabric: 1, paint: m.draw === 'plaster' ? .7 : .4, stone: .1 }[m.type]; }
  const h = S.t / 60, day = clamp(1 - Math.abs(h - 12.8) / 6.5, 0, 1), gold = Math.exp(-(((h - 18.2) / 1.6) ** 2)) + .35 * Math.exp(-(((h - 7) / 1.2) ** 2)), night = clamp((h - 18.6) / 2.5, 0, 1);
  const e = [2.6 * W + 1.3 * F + 1.25 * gold - .5, 3.1 * L + 1.5 * day - 1.0, 3 * (1 - L) + 1.7 * night - .25 - .6 * day].map(Math.exp), t = e[0] + e[1] + e[2], p = e.map(v => Math.round(v / t * 100)); p[0] = 100 - p[1] - p[2]; return p;
}
function clockUI(t) { $('clock').textContent = $('clock2').textContent = $('sunT').textContent = hhmm(t); $('time').value = t; $('time').setAttribute('aria-valuetext', hhmm(t)); }
function ui() {
  const p = mood(), top = p.indexOf(Math.max(...p)), names = ['cozy', 'bright', 'moody']; [...$('score').children].forEach((d, i) => { d.className = i === top ? 'top' : ''; d.children[0].textContent = p[i] + '%'; d.querySelector('i').style.width = p[i] + '%'; });
  const h = S.t / 60, light = h < 7 ? 'the first pink light' : h < 10 ? 'a clear morning sun' : h < 15 ? 'a high midday sun' : h < 17.5 ? 'a long afternoon light' : h < 19.4 ? 'a low gold sun' : h < 21 ? 'blue dusk and lamplight' : 'lamps after dark', why = ['warm and soft', 'open and airy', 'deep and quiet'][top];
  $('reads').innerHTML = `<b>${MAT[S.m.walls].name} walls, ${MAT[S.m.floor].name.toLowerCase()} floor</b> and ${light}: ${why}. It reads <em>${names[top]}</em>.`;
  for (const b of $('slots').children) { const m = MAT[S.m[b.dataset.s]]; b.children[0].style.backgroundImage = `url(${thumb(m.id)})`; b.children[2].textContent = m.name; b.classList.toggle('on', slotSel === b.dataset.s); }
  for (const s of PINS) { const b = pins[s].b, m = MAT[S.m[s]]; b.children[0].style.backgroundImage = `url(${thumb(m.id)})`; b.querySelector('em').textContent = m.name; b.querySelector('small').textContent = SLOT[s].name; }
  for (const b of $('presets').children) { const q = PRESETS[b.dataset.p]; b.classList.toggle('on', q.t === S.t && SLOTS.every(s => q.m[s.id] === S.m[s.id])); }
  const near = TIMES.reduce((a, t) => Math.abs(t[1] - S.t) < Math.abs(a[1] - S.t) ? t : a); for (const b of $('times').children) b.classList.toggle('on', +b.dataset.t === near[1] && Math.abs(near[1] - S.t) < 75);
  const takes = slotSel && SLOT[slotSel].takes; for (const b of $('tabs').children) { const on = b.dataset.t === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.classList.toggle('off', !!takes && !takes.includes(b.dataset.t)); }
  for (const b of $('shelf').children) if (b.dataset.m) b.classList.toggle('on', slotSel ? S.m[slotSel] === b.dataset.m : Object.values(S.m).includes(b.dataset.m));
  wake();
}

// ---------- pictures inside the panels ----------
const thumbQ = [], stale = { furn: true }; function queueThumbs() { thumbQ.length = 0; if (!small()) thumbQ.push(0, 1, 2, 3); }
function thumbJob() {
  const n = thumbQ.shift(), c = $('times').children[n].querySelector('canvas'), x = c.getContext('2d'), k = cam.position.clone(), g = ctl.target.clone(), fxOn = fx?.visible; if (fx) fx.visible = false;
  const off = { ...cam.view }; cam.clearViewOffset(); cam.position.setFromSphericalCoords(far() * .86, .98, .7).add(V(0, -.6, 0)); cam.lookAt(0, -.6, 0); cam.updateMatrixWorld(); setLight(TIMES[n][1]); comp.render();
  const w = cv.width, h = cv.height, r = 224 / 128, cw = Math.min(w, h * r), ch = cw / r; x.drawImage(cv, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, 224, 128);
  cam.position.copy(k); cam.lookAt(g); cam.setViewOffset(off.fullWidth, off.fullHeight, off.offsetX, off.offsetY, off.width, off.height); cam.updateMatrixWorld(); setLight(shownT); if (fx) fx.visible = fxOn; relight(); comp.render(); idle = 11;
}
const furn = {}; let mini = null, busy = false;
async function furnThumbs() {
  if (busy || !stale.furn) return; busy = true; stale.furn = false;
  if (!mini) { const r = new THREE.WebGLRenderer({ alpha: true, antialias: true }); r.setSize(208, 160, false); r.toneMapping = THREE.ACESFilmicToneMapping; const s = new THREE.Scene(), a = new THREE.DirectionalLight('#fff3e0', 3.6); a.position.set(3, 5, 4); s.add(a, new THREE.HemisphereLight('#dfe8ff', '#8a7a68', 2.6)); mini = { r, s, c: new THREE.PerspectiveCamera(24, 1.3, .1, 60) }; }
  const em = [FIX.shade, FIX.bulb].map(m => [m, m.emissiveIntensity]);
  for (const k of KIND_IDS) { const g = make(k), b = new THREE.Box3().setFromObject(g), c = b.getCenter(V(0, 0, 0)), r = b.getSize(V(0, 0, 0)).length() / 2; mini.s.add(g); mini.c.position.set(.55, .5, .8).normalize().multiplyScalar(r * 4.5).add(c); mini.c.lookAt(c); em.forEach(([m]) => { m.emissiveIntensity = .5; }); mini.r.render(mini.s, mini.c); furn[k] = mini.r.domElement.toDataURL(); em.forEach(([m, v]) => { m.emissiveIntensity = v; }); mini.s.remove(g); const i = document.querySelector(`#shelf [data-k=${k}] img`); if (i) i.src = furn[k]; await later(); }
  busy = false; if (stale.furn && tab === 'furniture') furnThumbs();
}

// ---------- start ----------
const trayRO = new ResizeObserver(() => { document.querySelector('footer').style.bottom = small() ? $('tray').offsetHeight + 16 + 'px' : ''; }); trayRO.observe($('tray'));
for (const it of S.items) mount(it);
R.drawArt(S.m); await load(4); shape(); place(VIEWS[0][1]()); setTime(S.t); relight(); shelf(); keep();
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { const p = cam.position.clone(); shape(); if (view === 0 && !tws.size) place(VIEWS[0][1]()); else cam.position.copy(p); }, 60); });
addEventListener('hashchange', () => { const n = decode(location.hash); if (n && encode(n) !== encode(S)) { applyAll(n); commit(); } });
try { window.claude?.hot?.snapshot?.(() => ({ room: encode(S) })); } catch { }
comp.render(); requestAnimationFrame(frame); $('load').classList.add('gone'); setTimeout(() => $('load').remove(), 800);
window.__mood = { get S() { return S; }, blocked, mood, setTime, goView, scene, encode, decode, ctl, cam, applyAll, PRESETS, wake, get level() { return level; } };
