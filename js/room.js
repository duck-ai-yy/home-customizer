// The shell: walls with real window openings, plinth, studio backdrop, art.
import * as THREE from 'three';
import { Kit, FIX, boxUV } from './furniture.js';
import { SLOTS, SlotMaterial, MAT } from './materials.js';

export const W = 15, D = 10, H = 3, X = W / 2, Z = D / 2;
// inner walls: [x, z, width, depth]
export const PARTS = [[1.45, -3.95, .14, 2.1], [.9, 1.15, .14, 1.3], [1.4, .57, 1.14, .14], [5.2, .95, 4.6, .14], [1, 3.2, .14, 1.7]];

export function buildRoom(scene, mats) {
  const S = {}; for (const s of SLOTS) S[s.id] = new SlotMaterial(s.id, mats[s.id]);
  const cap = new THREE.MeshStandardMaterial({ color: '#cfc4b2', roughness: .9 }), black = new THREE.MeshStandardMaterial({ color: '#0b0c10', roughness: .55 }), rim = new THREE.MeshStandardMaterial({ color: '#b7ab9b', roughness: .85 });
  const room = new THREE.Group(); scene.add(room);
  const put = (g, m, x = 0, y = 0, z = 0, slot) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; if (slot) o.userData.slot = slot; room.add(o); return o; };
  const box = (m, w, h, d, x, y, z, slot) => put(boxUV(new THREE.BoxGeometry(w, h, d), w >= d ? 0 : 2), m, x, y, z, slot);

  put(boxUV(new THREE.BoxGeometry(W, .1, D), 0), S.floor, 0, -.05, 0, 'floor');
  // walls with openings are extruded so the sun comes through them
  const T = .2, wall = (len, hole) => { const s = new THREE.Shape([new THREE.Vector2(-len / 2, 0), new THREE.Vector2(len / 2, 0), new THREE.Vector2(len / 2, H), new THREE.Vector2(-len / 2, H)]); const [a, b, c, e] = hole; s.holes.push(new THREE.Path([new THREE.Vector2(a, c), new THREE.Vector2(a, e), new THREE.Vector2(b, e), new THREE.Vector2(b, c)])); return new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false }); };
  const BW = [-3.35, .45, .12, 2.55]; // sliding doors in the back wall
  put(boxUV(wall(W, BW), 0), S.walls, 0, 0, -Z - T, 'walls');
  const LW = [-3.95, -1.75, .7, 2.55]; // left window, measured along -z
  const lg = wall(D, LW); lg.rotateY(Math.PI / 2); put(boxUV(lg, 2), S.left, -X - T, 0, 0, 'left');
  box(cap, W + 2 * T, .06, T + .02, 0, H + .03, -Z - T / 2); box(cap, T + .02, .06, D + T, -X - T / 2, H + .03, -T / 2);
  // black posts and low front walls
  box(black, .5, H + .12, .5, -X - .06, H / 2, Z + .06); box(black, .5, H + .12, .5, X + .06, H / 2, -Z - .06);
  box(cap, .52, .05, .52, -X - .06, H + .08, Z + .06); box(cap, .52, .05, .52, X + .06, H + .08, -Z - .06);
  const low = (w, d, x, z) => { box(black, w, .72, d, x, .36, z); box(cap, w + .02, .05, d + .02, x, .745, z); };
  low(5.6, .2, -X + 2.8, Z + .1); low(7.8, .2, X - 3.9 + .2, Z + .1); low(.2, D, X + .1, 0);
  for (const [x, z, w, d] of PARTS) { box(S.walls, w, 1.35, d, x, .675, z, 'walls'); box(cap, w + .01, .04, d + .01, x, 1.37, z); }
  // skirting
  box(cap, .02, .1, D, -X + .01, .05, 0); box(cap, 4.1, .1, .02, -X + 2.05, .05, -Z + .01); box(cap, 6.9, .1, .02, X - 3.45, .05, -Z + .01);

  const k = new Kit(), z0 = -Z - .1;
  // window frames, sills and glass
  k.box('metal', 3.8, .05, .08, -1.45, .14, z0).box('metal', 3.8, .05, .08, -1.45, 2.53, z0); for (let i = 0; i < 5; i++) k.box('metal', .045, 2.4, .07, -3.33 + i * .945, 1.33, z0); k.box('glass', 3.8, 2.4, .01, -1.45, 1.33, z0);
  const xl = -X - .1; k.box('metal', .08, .05, 2.2, xl, .72, 2.85).box('metal', .08, .05, 2.2, xl, 2.53, 2.85).box('metal', .06, .04, 2.2, xl, 1.75, 2.85); for (let i = 0; i < 3; i++) k.box('metal', .07, 1.85, .045, xl, 1.62, 1.77 + i * 1.08); k.box('glass', .01, 1.85, 2.2, xl, 1.62, 2.85); k.box('ceramic', .26, .05, 2.36, -X + .06, .68, 2.85);
  // curtains
  const drape = (w, x, z, ry) => { const g = new THREE.PlaneGeometry(w, 2.62, 60, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) / w * 44) * .05 * (p.getY(i) < 0 ? 1.15 : .8)); g.computeVertexNormals(); k.add(g, 'curtain', x, 1.38, z, 0, ry, 0); };
  drape(.75, -3.62, -Z + .12, 0); drape(.62, .66, -Z + .12, 0); drape(.6, -X + .12, 1.42, Math.PI / 2); drape(.42, -X + .12, 4.12, Math.PI / 2);
  k.cyl('metal', .013, .013, 5, -1.47, 2.72, -Z + .12, 8, 0, 0, Math.PI / 2).cyl('metal', .013, .013, 3.3, -X + .12, 2.72, 2.8, 8, Math.PI / 2);
  // floating shelves
  for (let i = 0; i < 3; i++) { const y = 1.28 + i * .45, x = -5.25 + (i - 1) * .14; k.box('woodwork', 1.5, .035, .24, x, y, -Z + .12); const b = y + .018; if (i === 0) { k.books(x - .7, x - .1, b, -Z + .13, 1, .17); k.lathe('ceramic', [[0, 0], [.06, 0], [.09, .09], [.03, .2], [.04, .24]], x + .15, b, -Z + .12); k.ball('pot', .06, x + .5, b + .06, -Z + .12); } if (i === 1) { k.books(x - .3, x + .5, b, -Z + .13, .8, .17); k.lathe('dark', [[0, 0], [.05, 0], [.08, .1], [.03, .17]], x - .5, b, -Z + .12); } if (i === 2) { k.books(x - .25, x + .3, b, -Z + .13, 1, .17); k.lathe('pot', [[0, 0], [.05, 0], [.08, .1], [.04, .22]], x + .5, b, -Z + .12); k.cyl('ceramic', .06, .045, .09, x - .52, b + .045, -Z + .12); for (let j = 0; j < 9; j++) k.leaf('leaf', .19, .05, 1.2, x - .52, b + .08, -Z + .12, j * 2.4, .4); } }
  // slat wall in the far corner
  k.box('dark', .03, H - .02, 1.75, -X + .015, H / 2, -Z + .88); for (let i = 0; i < 20; i++) k.box('slat', .055, H - .02, .05, -X + .055, H / 2, -Z + .045 + i * .088);
  // door mat
  k.box('jute', 1.25, .02, .7, -1.05, .011, 4.45, .008);
  room.add(k.build(S));

  // plinth
  const PW = W + 1.7, PD = D + 1.7; box(rim, PW, .16, PD, 0, -.19, 0); box(black, PW - .5, 2.1, PD - .5, 0, -1.31, 0);
  const led = c => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), gold = led('#c98b3e'), blue = led('#4f9fd6'), line = (m, w, d, x, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, .025, d), m); o.position.set(x, -2.33, z); room.add(o); };
  const px = PW / 2 - .1, pz = PD / 2 - .1; line(gold, PW - .2, .04, 0, pz); line(gold, .04, PD - .2, -px, 0); line(blue, .04, PD - .2, px, 0); line(gold, PW + .8, .03, 0, pz + .5); line(blue, .03, PD + .8, px + .5, 0);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1]]) { line(gold, 2.4, .05, sx * (px + 1.6), sz * (pz + 2.6)); line(gold, .05, 2.4, sx * (px + 2.8), sz * (pz + 1.4)); }
  const sign = (txt, w, h, col) => { const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const go = () => { const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.font = `700 ${c.height * .72}px Outfit, sans-serif`; x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, c.width / 2, c.height / 2, c.width * .98); t.needsUpdate = true; }; go(); document.fonts?.ready.then(go); return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); };
  const s1 = sign('房屋定制', 5.2, .9, '#c08436'); s1.position.set(-3.2, -1.2, PD / 2 - .24); room.add(s1);
  const s2 = sign('drag · drop · dwell', 3, .3, '#22201f'); s2.rotation.set(-Math.PI / 2, 0, Math.PI / 2); s2.position.set(X + .55, -.105, 2.4); room.add(s2);

  // studio floor and out-of-focus windows
  const sky = { uSky: { value: new THREE.Color() }, uFloor: { value: new THREE.Color() }, uP: { value: 1 } };
  const ground = new THREE.Mesh(new THREE.CircleGeometry(30.5, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: sky, vertexShader: 'varying vec3 p; void main(){p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: `varying vec3 p; uniform vec3 uSky,uFloor;
    void main(){ float r=length(p.xz); vec2 q=max(abs(p.xz)-vec2(8.3,5.8),0.); float ao=1.-.75*exp(-length(q)*.9); float back=smoothstep(4.,28.,-p.z-p.x*.15); float bands=.55+.45*sin(p.x*.55+p.z*.12); vec3 c=uFloor*ao+uSky*back*back*(.3+.3*bands); c=mix(c,uFloor*.7+uSky*.08,smoothstep(17.,29.5,r)); gl_FragColor=vec4(c,1.); }` }));
  ground.position.y = -2.36; scene.add(ground);
  const wallM = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 26, 96, 1, true), new THREE.ShaderMaterial({ uniforms: sky, side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p; uniform vec3 uSky,uFloor;
    float pane(float x,float b){ return smoothstep(0.,b,x)*smoothstep(0.,b,1.-x); }
    void main(){ float a=atan(p.x,-p.z); float y=p.y+12.; float m=pane(fract(a*3.2+.35),.2); float side=smoothstep(-1.25,-.35,a)*(1.-smoothstep(1.0,2.1,a)); float up=smoothstep(.2,4.2,y); vec3 sill=uFloor*.7+uSky*.08; vec3 c=mix(sill,uSky*(.55+.45*m)*mix(.95,1.25,smoothstep(1.,10.,y)),up*mix(.18,1.,side)); gl_FragColor=vec4(c,1.); }` }));
  wallM.position.y = 9.64; scene.add(wallM); ground.raycast = wallM.raycast = () => {};

  // sample table in the studio behind the model
  const t = new Kit(); t.box('dark', 9, .18, 3.4, 0, 0, 0); for (const a of [-4.2, 4.2]) for (const b of [-1.4, 1.4]) t.box('metal', .16, 2.6, .16, a, -1.35, b);
  ['pot', 'bookA', 'bookB', 'brass', 'ceramic', 'bookC', 'bookE'].forEach((m, i) => t.box(m, .62, .05, .62, -3.3 + i * .82, .12, .5 + (i % 2) * .4, 0, 0, i * .3));
  t.cyl('metal', .4, .42, .08, 3.2, .13, -.5).cyl('metal', .04, .04, 1.7, 2.95, .95, -.5, 8, 0, 0, .3).cyl('metal', .04, .04, 1, 3.05, 1.95, -.5, 8, 0, 0, -1).lathe('metal', [[.42, 0], [.3, .28], [0, .42]], 3.5, 2, -.5).ball('bulb', .14, 3.5, 2.05, -.5);
  const tg = t.build(S); tg.position.set(16.5, .3, -14.5); tg.rotation.y = -.35; tg.traverse(o => { o.castShadow = false; o.raycast = () => {}; }); scene.add(tg);

  // art follows the palette
  const arts = [], art = (w, h, x, y, z, ry, v) => { const c = document.createElement('canvas'); c.width = 320; c.height = Math.round(320 * h / w); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const g = new THREE.Group(), f = new THREE.Mesh(new THREE.BoxGeometry(w + .07, h + .07, .04), FIX.dark), p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .9 })); p.position.z = .022; p.receiveShadow = f.castShadow = true; g.add(f, p); g.position.set(x, y, z); g.rotation.y = ry; room.add(g); arts.push({ c, t, v }); };
  art(1.05, 1.35, -X + .03, 1.95, -1.9, Math.PI / 2, 0); art(.45, .6, -X + .03, 1.85, -.45, Math.PI / 2, 1); art(.45, .6, -X + .03, 1.85, .2, Math.PI / 2, 2); art(1.1, 1.3, 4.5, 2.05, -Z + .03, 0, 3);
  const blob = (x, pts, col) => { x.fillStyle = col; x.beginPath(); const n = pts.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let s = m(pts[n - 1], pts[0]); x.moveTo(...s); for (let i = 0; i < n; i++) x.quadraticCurveTo(...pts[i], ...m(pts[i], pts[(i + 1) % n])); x.fill(); };
  const drawArt = m => { const A = MAT[m.accents].hex, U = MAT[m.upholstery].hex, L = MAT[m.left].hex; for (const { c, t, v } of arts) { const x = c.getContext('2d'), w = c.width, h = c.height, P = (...a) => a.map(([p, q]) => [p * w, q * h]); x.fillStyle = '#f2ece0'; x.fillRect(0, 0, w, h);
    if (v === 0) { blob(x, P([.1, .6], [.9, .54], [.95, .98], [.08, .95]), A); blob(x, P([.5, .32], [.88, .3], [.9, .72], [.52, .7]), U); blob(x, P([.16, .16], [.55, .08], [.5, .5], [.18, .46]), '#d9b98c'); }
    else if (v === 3) { blob(x, P([.12, .5], [.6, .58], [.9, .9], [.1, .98]), A); blob(x, P([.42, .4], [.92, .46], [.86, .82], [.5, .8]), U); blob(x, P([.14, .12], [.5, .1], [.6, .4], [.2, .5]), '#cfae84'); blob(x, P([.58, .16], [.86, .16], [.84, .36], [.6, .36]), A); }
    else { blob(x, P([.32, .3], [.68, .3], [.7, .62], [.3, .62]), v === 1 ? U : A); x.strokeStyle = '#2a2623'; x.lineWidth = 3; x.beginPath(); x.moveTo(w * .5, h * .52); x.quadraticCurveTo(w * .54, h * .7, w * .47, h * .84); x.stroke(); }
    t.needsUpdate = true; } };
  return { S, room, sky, drawArt, gold, blue };
}
