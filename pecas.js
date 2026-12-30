import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
// Peças simples modeladas em código (medidas em metros), com base nas fotos dos aparelhos.
const std = (c, m, r, x = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r, ...x });
export const PM = {
  aco: std(0x2b2f35, .55, .42), estofado: std(0x141416, .02, .62), borracha: std(0x101011, .02, .78),
  cromo: std(0xc9ccd2, 1, .18), amarelo: std(0xf6b800, .1, .45), vermelho: std(0xc3202a, .1, .45),
  branco: std(0xe9e9e9, .05, .5), cinza: std(0x6d7178, .35, .4),
};
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
// junta as geometrias por material: uma peça inteira vira poucas chamadas de desenho
class Peca {
  constructor() { this.g = {}; }
  geo(g, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
    if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(1, 1, 1)));
    (this.g[mat] ||= []).push(g); return this;
  }
  caixa(w, h, d, mat, pos, rot, r = .012) { return this.geo(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mat, pos, rot); }
  cil(r, h, mat, pos, rot, seg = 24, r2 = r) { return this.geo(new THREE.CylinderGeometry(r, r2, h, seg), mat, pos, rot); }
  entre(g, a, b, mat) { const d = V(...b).sub(V(...a)), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())); const m = V(...a).add(V(...b)).multiplyScalar(.5); return this.geo(g(d.length()), mat, [m.x, m.y, m.z], [e.x, e.y, e.z]); }
  tubo(a, b, r, mat = 'aco') { return this.entre(l => new THREE.CylinderGeometry(r, r, l, 14), a, b, mat); }
  viga(a, b, w, d, mat = 'aco') { return this.entre(l => new RoundedBoxGeometry(w, l, d, 1, .006), a, b, mat); }
  fim() { const o = new THREE.Group(); for (const [m, l] of Object.entries(this.g)) { const x = new THREE.Mesh(mergeGeometries(l), PM[m]); x.castShadow = x.receiveShadow = true; o.add(x); } return o; }
}
// anilha emborrachada com três pegas; eixo = z
function anilhaEm(p, r, e, pos, rot = [0, 0, 0]) {
  const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2);
  const furo = new THREE.Path(); furo.absarc(0, 0, .026, 0, Math.PI * 2, true); s.holes.push(furo);
  for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + .5, h = new THREE.Path(), r1 = r * .56, r2 = r * .76, d = .42; h.absarc(0, 0, r2, a - d, a + d, false); h.absarc(0, 0, r1, a + d, a - d, true); h.closePath(); s.holes.push(h); }
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
  const em = (g, m, z) => { const o = V(0, 0, z).applyQuaternion(q); p.geo(g, m, [pos[0] + o.x, pos[1] + o.y, pos[2] + o.z], rot); };
  const ex = new THREE.ExtrudeGeometry(s, { depth: e - .012, bevelEnabled: true, bevelThickness: .006, bevelSize: .006, bevelSegments: 2, curveSegments: 20 }); em(ex, 'borracha', -(e - .012) / 2);
  for (const l of [-1, 1]) { em(new THREE.TorusGeometry(r * .91, .005, 6, 40), 'cinza', l * e / 2); em(new THREE.TorusGeometry(r * .3, .007, 6, 24), 'cromo', l * e / 2); }
}
function barraReta(p, L, y, z, x0 = 0) {
  p.tubo([x0 - L / 2, y, z], [x0 + L / 2, y, z], .014, 'cromo');
  for (const s of [-1, 1]) { p.tubo([x0 + s * (L / 2 - .4), y, z], [x0 + s * L / 2, y, z], .025, 'cromo'); p.tubo([x0 + s * (L / 2 - .43), y, z], [x0 + s * (L / 2 - .4), y, z], .036, 'cromo'); }
}
const M90 = Math.PI / 2;

// Supino reto com cavaletes em "A" e barra carregada. Cabeceira em -z, banco para +z.
export function supino() {
  const p = new Peca();
  for (const s of [-1, 1]) {
    const x = s * .56;
    p.viga([x, .05, -.36], [x, 1.18, -.12], .07, .1).viga([x, .05, .34], [x, 1.18, -.06], .07, .1).viga([x, .035, -.45], [x, .035, .42], .08, .06).viga([x, .5, -.27], [x, .5, .16], .05, .06);
    p.caixa(.1, .16, .2, 'aco', [x, 1.15, -.09]);
    for (const y of [.72, .95]) p.caixa(.06, .03, .12, 'borracha', [x, y, .11]).caixa(.06, .08, .02, 'borracha', [x, y + .04, .16]);
    p.caixa(.1, .02, .12, 'borracha', [x, .01, -.42]).caixa(.1, .02, .12, 'borracha', [x, .01, .4]);
    // anilhas guardadas na lateral
    p.tubo([x, .62, -.02], [x + s * .22, .62, -.02], .025, 'cromo'); anilhaEm(p, .19, .045, [x + s * .08, .62, -.02], [0, M90, 0]); anilhaEm(p, .19, .045, [x + s * .13, .62, -.02], [0, M90, 0]);
  }
  p.viga([-.56, .3, -.2], [.56, .3, -.2], .06, .08);
  p.viga([0, .3, -.2], [0, .3, 1.15], .07, .08).viga([0, .04, 1.1], [0, .36, 1.1], .07, .07).viga([-.22, .035, 1.1], [.22, .035, 1.1], .07, .06);
  p.caixa(.29, .075, 1.35, 'estofado', [0, .41, .55], [0, 0, 0], .03);
  barraReta(p, 2.05, 1.27, -.09); for (const s of [-1, 1]) anilhaEm(p, .225, .05, [s * .7, 1.27, -.09], [0, M90, 0]);
  return p.fim();
}
// Banco ajustável inclinado. Assento em +z, encosto sobe para -z.
export function bancoAjustavel() {
  const p = new Peca(), a = .5;
  p.viga([0, .1, -.62], [0, .16, .55], .07, .09).viga([-.3, .04, -.62], [.3, .04, -.62], .08, .07).viga([-.17, .04, .55], [.17, .04, .55], .08, .07);
  p.viga([0, .12, .42], [0, .42, .3], .06, .07).viga([0, .14, -.3], [0, .74, -.3], .045, .05);
  for (const s of [-1, 1]) { p.tubo([s * .06, .15, .5], [s * .06, .5, .16], .014, 'cromo'); p.cil(.045, .04, 'borracha', [s * .28, .045, -.68], [0, 0, M90]); }
  p.caixa(.31, .075, .4, 'estofado', [0, .47, .3], [-.14, 0, 0], .035).caixa(.3, .075, .86, 'estofado', [0, .8, -.17], [M90 - a + .02, 0, 0], .035);
  p.cil(.022, .06, 'amarelo', [.07, .34, .34], [0, 0, M90]).cil(.022, .06, 'amarelo', [.06, .56, -.3], [0, 0, M90]);
  return p.fim();
}
// Barra W apoiada na parede (parede em -z), com expositor de barras no piso
export function barraW() {
  const p = new Peca(), pts = [[0, .06], [0, .3], [.035, .4], [-.035, .56], [0, .64], [-.035, .72], [.035, .88], [0, .98], [0, 1.22]].map(([x, y]) => V(x, y, -.02 * y));
  p.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .014, 10), 'cromo'); p.cil(.025, .24, 'cromo', [0, .15, 0]).cil(.025, .24, 'cromo', [0, 1.13, -.022]).cil(.036, .015, 'cromo', [0, .28, 0]).cil(.036, .015, 'cromo', [0, 1.0, -.02]);
  return p.fim();
}
export function expositorBarras() {
  const p = new Peca(); const s = new THREE.Shape(); s.moveTo(-.2, -.2); s.lineTo(.2, -.2); s.lineTo(.2, .2); s.lineTo(-.2, .2);
  for (const x of [-.12, 0, .12]) for (const z of [-.12, 0, .12]) { const h = new THREE.Path(); h.absarc(x, z, .033, 0, 7, true); s.holes.push(h); p.geo(new THREE.CylinderGeometry(.04, .04, .06, 20, 1, true), 'borracha', [x, .27, z]); }
  p.geo(new THREE.ExtrudeGeometry(s, { depth: .24, bevelEnabled: false }), 'aco', [0, .25, 0], [M90, 0, 0]);
  return p.fim();
}
// Colchonete encostado (curvo) na parede em -z
export function colchoneteParede() {
  const p = new Peca(), s = new THREE.Shape(), n = 14, e = .05, f = t => [(1 - t) ** 2 * .42, t * 1.12 + .03 * (1 - t)];
  for (let i = 0; i <= n; i++) { const [z, y] = f(i / n); i ? s.lineTo(z, y) : s.moveTo(z, y); } for (let i = n; i >= 0; i--) { const [z, y] = f(i / n); s.lineTo(z + e, y + .012); }
  p.geo(new THREE.ExtrudeGeometry(s, { depth: .58, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 1 }), 'estofado', [.29, 0, 0], [0, -M90, 0]);
  return p.fim();
}
// Halter sextavado; eixo = x
function halterEm(p, kg, pos, cor = 'borracha') {
  const r = .03 + Math.cbrt(kg) * .0125, w = .035 + Math.cbrt(kg) * .017; p.tubo([pos[0] - .07, pos[1], pos[2]], [pos[0] + .07, pos[1], pos[2]], .014, 'cromo');
  for (const s of [-1, 1]) p.geo(new THREE.CylinderGeometry(r, r, w, 6), cor, [pos[0] + s * (.065 + w / 2), pos[1], pos[2]], [0, 0, M90]);
  return r;
}
// Rack de dois andares com pares de halteres de carga crescente. Frente em -z.
export function rackHalteres() {
  const p = new Peca(), L = 1.6; const niveis = [[.42, .06, [12, 14, 16, 18, 20]], [.82, .16, [2, 4, 6, 8, 10]]];
  for (const s of [-1, 1]) p.viga([s * .77, .03, -.22], [s * .77, .95, .2], .07, .08).viga([s * .77, .03, -.28], [s * .77, .03, .3], .08, .06);
  for (const [y, z, cg] of niveis) {
    for (const d of [-.09, .09]) p.viga([-L / 2 + .03, y + d * .35, z + d], [L / 2 - .03, y + d * .35, z + d], .05, .03);
    cg.forEach((kg, i) => { for (const l of [0, 1]) { const x = -.66 + i * .3 + l * .13, r = .03 + Math.cbrt(kg) * .0125; const g = new Peca(); halterEm(g, kg, [0, 0, 0]); for (const [m, a] of Object.entries(g.g)) for (const q of a) p.geo(q, m, [x, y + r + .02, z], [.33, M90, 0]); } });
  }
  return p.fim();
}
export function halteresPiso() { const p = new Peca(), c = ['vermelho', 'amarelo', 'cinza', 'vermelho', 'amarelo']; c.forEach((k, i) => { for (const l of [0, 1]) { const kg = i + 1, r = .03 + Math.cbrt(kg) * .0125; halterEm(p, kg, [l * .26, r * .87, i * .13], k); } }); return p.fim(); }
// Pilha de anilhas no piso
export function anilhasPiso() { const p = new Peca(); [[0, .225, 4], [.5, .19, 3], [.92, .15, 3]].forEach(([x, r, n]) => { for (let i = 0; i < n; i++) anilhaEm(p, r, .045, [x + (i % 2) * .008, .023 + i * .046, (i % 3) * .006], [M90, 0, i * .7]); }); const g = p.fim(); g.children.forEach(c => c.geometry.translate(-.42, 0, 0)); return g; }
// Poltrona de massagem; frente em +z
export function poltrona() {
  const p = new Peca();
  const lado = new THREE.Shape(); lado.moveTo(-.42, .06); lado.bezierCurveTo(-.6, .3, -.55, .62, -.3, .66); lado.bezierCurveTo(0, .7, .3, .68, .45, .56); lado.bezierCurveTo(.58, .44, .5, .1, .34, .05); lado.closePath();
  for (const s of [-1, 1]) p.geo(new THREE.ExtrudeGeometry(lado, { depth: .1, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 4, curveSegments: 14 }), 'cinza', [s * .33 + .05, 0, 0], [0, -M90, 0]);
  p.caixa(.5, .2, .66, 'estofado', [0, .4, .08], [-.12, 0, 0], .08).caixa(.5, .82, .17, 'estofado', [0, .82, -.42], [-.42, 0, 0], .08).caixa(.44, .3, .13, 'estofado', [0, 1.12, -.5], [-.42, 0, 0], .06);
  p.caixa(.48, .46, .2, 'estofado', [0, .24, .55], [-.35, 0, 0], .08).caixa(.55, .16, .8, 'borracha', [0, .1, -.05], [0, 0, 0], .04);
  for (const s of [-1, 1]) p.caixa(.12, .06, .6, 'estofado', [s * .33, .69, .02], [0, 0, 0], .028);
  return p.fim();
}
