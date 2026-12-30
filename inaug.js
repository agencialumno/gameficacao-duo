import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { preload, criar, fp, MAT } from './equip.js';
import * as P from './pecas.js';
import * as M from './mats.js';
import { criarFx } from './fx.js';
import { MOVEL, joy, fovPara, aoRedimensionar, iniciarToque } from './toque.js';
import { montarEntorno } from './entorno.js';

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
// ---------- medidas (sala de 100 m², proporção tirada da perspectiva das fotos) ----------
export const W = 10, D = 10, X = W / 2, Z = D / 2, H = 3.35, HE = 3.95, HG = 2.2, GY = -.3;   // GY: gramado fica 30 cm abaixo do piso
const JAN = { z0: -4.7, z1: -1.5, h: 2.15 };                                                  // janela da parede direita
const POSTES = [[-1.6, .2], [1.6, .2]];

const renderer = new THREE.WebGLRenderer({ antialias: MOVEL, powerPreference: 'high-performance' });
let escala = Math.min(devicePixelRatio, 1.5); renderer.setPixelRatio(escala); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);
navigator.xr?.isSessionSupported?.('immersive-vr').then(ok => ok && document.body.appendChild(VRButton.createButton(renderer))).catch(() => {});
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fovPara(66, innerWidth / innerHeight), innerWidth / innerHeight, .05, 600);
const fx = criarFx(renderer, scene, camera, MOVEL ? 2 : 4); window.__fx = fx;
const world = new THREE.Group(); scene.add(world);

// ---------- materiais ----------
const internos = new Set(), mi = m => (internos.add(m), m);          // materiais que recebem a luz ambiente capturada DENTRO da sala
const rep = (t, x, y) => { t.repeat.set(x, y); return t; };
const V2 = (a, b = a) => new THREE.Vector2(a, b), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rub = M.borracha(), reb = M.reboco(), con = M.concreto(), rug = M.rugosidade();
const std = o => new THREE.MeshStandardMaterial(o);
const mPiso = mi(std({ map: rub.map, normalMap: rub.normalMap, normalScale: V2(.45), roughness: .72, roughnessMap: rug, color: 0x707a8a }));
const mBranco = mi(std({ normalMap: rep(reb.normalMap, 3, 1), normalScale: V2(.16), roughness: .82, color: 0xf6f8fc }));
const mChapaP = mi(std({ color: 0x1b1d22, metalness: .45, roughness: .36, side: THREE.DoubleSide })), mChapaA = mi(std({ color: 0xffbe00, metalness: .12, roughness: .34, side: THREE.DoubleSide }));
const mAmar = mi(std({ color: 0xffc000, roughness: .38, metalness: .08 })), mPretoI = mi(std({ color: 0x0c0c0e, roughness: .42, metalness: .4 }));
const mFora = std({ color: 0x101216, metalness: .4, roughness: .42, side: THREE.DoubleSide }), mCaixilho = std({ color: 0x0b0c0e, roughness: .4, metalness: .5 });
const mConc = std({ map: rep(con.map, .3, .3), normalMap: rep(con.normalMap, .3, .3), roughness: .92 });
const luz = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });
Object.values(MAT).forEach(mi); Object.values(P.PM).forEach(mi);
Object.assign(MAT.grafite, { roughness: .4, metalness: .5, envMapIntensity: 1.25 }); MAT.grafite.color.set(0x2f343b); MAT.preto.color.set(0x17181a);

const malha = (g, m, x = 0, y = 0, z = 0, pai = world) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; pai.add(o); return o; };
const caixa = (w, h, d, m, x, y, z, pai) => malha(new THREE.BoxGeometry(w, h, d), m, x, y, z, pai);
const plano = (w, h, m, x, y, z, ry = 0) => { const o = malha(new THREE.PlaneGeometry(w, h), m, x, y, z); o.rotation.y = ry; o.castShadow = false; return o; };

// chapa trapezoidal em geometria real: largura em x, comprimento em y, relevo em +z
function chapa(w, len, passo = .25, prof = .036) {
  const n = Math.max(1, Math.round(w / passo)), p = w / n, pf = [[0, 0], [.3, 0], [.4, 1], [.9, 1], [1, 0]], xs = [];
  for (let i = 0; i < n; i++) for (const [a, h] of pf) if (!(i && a === 0)) xs.push([-w / 2 + (i + a) * p, h * prof]);
  const pos = []; for (let i = 1; i < xs.length; i++) { const [a, ha] = xs[i - 1], [b, hb] = xs[i], y = len / 2; pos.push(a, -y, ha, b, -y, hb, b, y, hb, a, -y, ha, b, y, hb, a, y, ha); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
const inst = (g, m, lista, pai = world) => { const o = new THREE.InstancedMesh(g, m, lista.length); lista.forEach((x, i) => o.setMatrixAt(i, x)); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; pai.add(o); return o; };
const mat4 = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(s, s, s));

// ---------- sol e entorno do condomínio ----------
const sol = new THREE.DirectionalLight(0xfff1dc, 3.3); sol.position.set(-15, 30, 17); sol.castShadow = true;
Object.assign(sol.shadow.camera, { left: -24, right: 24, top: 26, bottom: -20, near: 1, far: 90 }); sol.shadow.mapSize.setScalar(MOVEL ? 1536 : 2048); sol.shadow.bias = -.0005; sol.shadow.normalBias = .035; scene.add(sol, sol.target);
const ent = montarEntorno({ scene, world, sol, mConc, con, reb, GY, X, Z, W, movel: MOVEL });
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(ent.cenaCeu, .02).texture; scene.environmentIntensity = .85;

// ---------- casca ----------
const alturaT = HE - GY;
{ const lateral = (s) => { const o = malha(chapa(D + .36, alturaT), mFora, s * (X + .14), GY + alturaT / 2, 0); o.rotation.y = s * Math.PI / 2; return o; };
  lateral(-1);
  // lateral direita com o vão da janela
  const pd = (z0, z1, y0, y1) => { const o = malha(chapa(z1 - z0, y1 - y0), mFora, X + .14, (y0 + y1) / 2, (z0 + z1) / 2); o.rotation.y = Math.PI / 2; };
  pd(-Z - .18, JAN.z0, GY, HE); pd(JAN.z1, Z + .18, GY, HE); pd(JAN.z0, JAN.z1, JAN.h, HE); pd(JAN.z0, JAN.z1, GY, .02);
  const f = malha(chapa(W + .36, alturaT), mFora, 0, GY + alturaT / 2, -Z - .14); f.rotation.y = Math.PI;
  malha(chapa(W + .36, HE - HG), mFora, 0, (HE + HG) / 2, Z + .14);                                        // testeira
  for (const s of [-1, 1]) malha(chapa(X - .9, -GY + .06, .25, .03), mFora, s * (X + 1.1) / 2, (GY + .06) / 2, Z + .1);   // rodapé ripado
  caixa(W + .5, .06, .12, mCaixilho, 0, HE, Z + .16); caixa(W + .5, .06, .12, mCaixilho, 0, HE, -Z - .16); for (const s of [-1, 1]) caixa(.12, .06, D + .4, mCaixilho, s * (X + .16), HE, 0);
  caixa(W + .3, .08, D + .3, mCaixilho, 0, H + .25, 0); for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) caixa(.09, alturaT, .09, mCaixilho, x * (X + .17), GY + alturaT / 2, z * (Z + .17));
  caixa(W + .3, .25, D + .3, mCaixilho, 0, GY + .13, 0).receiveShadow = false; }

// ---------- piso: placas de borracha de 1 × 1 m ----------
{ const g = new RoundedBoxGeometry(.994, .03, .994, 1, .004), uv = g.attributes.uv, ps = g.attributes.position; for (let i = 0; i < ps.count; i++) uv.setXY(i, ps.getX(i) * 1.5, ps.getZ(i) * 1.5);
  const l = []; for (let a = 0; a < W; a++) for (let b = 0; b < D; b++) l.push(mat4(-X + .5 + a, -.015, -Z + .5 + b, 0, ((a * 7 + b * 3) % 4) * Math.PI / 2));
  const o = inst(g, mPiso, l), c = new THREE.Color(); l.forEach((_, i) => o.setColorAt(i, c.setScalar(.33 + ((i * 37) % 11) / 11 * .07))); o.castShadow = false; }

// ---------- paredes ----------
let faixaHex;
{ plano(D, H, mBranco, -X, H / 2, 0, Math.PI / 2);
  const pr = (z0, z1, y0, y1) => plano(z1 - z0, y1 - y0, mBranco, X, (y0 + y1) / 2, (z0 + z1) / 2, -Math.PI / 2);
  pr(-Z, JAN.z0, 0, H); pr(JAN.z1, Z, 0, H); pr(JAN.z0, JAN.z1, JAN.h, H);
  for (const [w, h, y, z, rx, ry] of [[.14, JAN.h, JAN.h / 2, JAN.z0, 0, 0], [.14, JAN.h, JAN.h / 2, JAN.z1, 0, Math.PI]]) { const o = plano(w, h, mBranco, X + .07, y, z, ry); }
  plano(W, H - HG, mBranco, 0, (H + HG) / 2, Z - .02, Math.PI);
  malha(chapa(W, H, .27, .045), mChapaP, 0, H / 2, -Z);                                                    // parede preta corrugada
  // faixa de hexágonos em relevo atrás do símbolo (existe na academia; tecla H liga/desliga)
  const g = new THREE.CylinderGeometry(.088, .1, .035, 6); g.rotateX(Math.PI / 2); const l = [], dx = .178, dy = .154;
  for (let r = 0; r * dy < H - .05; r++) for (let c = 0; c < 8; c++) { const x = -.66 + c * dx + (r % 2 ? dx / 2 : 0); if (Math.abs(x) < .68) l.push(mat4(x, .08 + r * dy, -Z + .075 + ((r * 5 + c * 3) % 4) * .006)); }
  faixaHex = new THREE.Group(); world.add(faixaHex); inst(g, mPretoI, l, faixaHex); caixa(1.46, H, .05, mPretoI, 0, H / 2, -Z + .03, faixaHex); faixaHex.visible = Q.get('hex') === '1';
  for (const s of [-1, 1]) caixa(.012, .06, D, mPretoI, s * (X - .006), .03, 0); }

// ---------- forro: faixas de chapa amarela e preta, vigas, trilhos, spots e LEDs ----------
{ const faixa = (x0, x1, m) => { const o = malha(chapa(x1 - x0, D, .2, .038), m, (x0 + x1) / 2, H + .04, 0); o.rotation.x = Math.PI / 2; o.castShadow = false; };
  faixa(-1.2, 1.2, mChapaA); for (const s of [-1, 1]) { const f = (a, b, m) => faixa(Math.min(s * a, s * b), Math.max(s * a, s * b), m); f(1.2, 2.4, mChapaP); f(2.4, 3.8, mChapaA); f(3.8, 5, mChapaP); }
  for (const [x, z] of POSTES) { caixa(.1, .12, D, mAmar, x, H - .06, 0); caixa(.09, H - .1, .09, mAmar, x, (H - .1) / 2, z); caixa(.15, .012, .15, mAmar, x, .006, z); }
  const corpo = [], lente = [], trilhos = [-4.7, -3.95, -2.28, -1.32, 1.32, 2.28, 3.95, 4.7];
  for (const x of trilhos) { caixa(.035, .03, D - .3, mPretoI, x, H - .015, 0).castShadow = false; for (let i = 0; i < 16; i++) { const z = -4.6 + i * .613, r = x < 0 ? .22 : -.22; corpo.push(mat4(x, H - .12, z, 0, 0, r)); lente.push(mat4(x + Math.sin(r) * .066, H - .12 - Math.cos(r) * .066, z, 0, 0, r)); } }
  const cg = new THREE.CylinderGeometry(.034, .034, .13, 12), lg = new THREE.CircleGeometry(.026, 12); lg.rotateX(Math.PI / 2);
  inst(cg, mPretoI, corpo).castShadow = false; inst(lg, luz(4, 3.4, 2.5), lente).castShadow = false;
  // tubos de LED: hexágonos no centro, "V" nas faixas laterais
  const tubos = [], nos = [], y = H - .1; const seg = (a, b) => { const d = V3(b[0] - a[0], 0, b[1] - a[1]), l = d.length(); tubos.push(new THREE.Matrix4().compose(V3((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize()), V3(1, l - .06, 1))); for (const p of [a, b]) nos.push(mat4(p[0], y, p[1])); };
  for (const cz of [3.5, 1.25, -1, -3.25]) { const v = k => [Math.sin(k * Math.PI / 3) * .68, cz + Math.cos(k * Math.PI / 3) * .68]; for (let k = 0; k < 6; k++) seg(v(k), v(k + 1)); }
  for (const s of [-1, 1]) for (const cz of [3.7, 1.5, -.7, -2.9]) { const c = 3.1 * s; seg([c - s * .52, cz + .75], [c + s * .42, cz - .35]); seg([c + s * .42, cz - .35], [c - s * .42, cz - .62]); }
  inst(new THREE.CylinderGeometry(.017, .017, 1, 10), luz(3.6, 2.75, 1.45), tubos).castShadow = false; inst(new THREE.SphereGeometry(.026, 10, 8), mBranco, nos).castShadow = false; }

for (const z of [-1, 1]) caixa(W + .1, .26, .06, mPretoI, 0, H + .13, z * (Z + .02)).castShadow = false; for (const x of [-1, 1]) caixa(.06, .26, D, mPretoI, x * (X + .035), H + .13, 0).castShadow = false;   // fecha as frestas do forro
// luz real: o ambiente vem da captura da sala (abaixo); estes pontos dão direção e brilho
{ for (const z of [3.2, .2, -2.9]) { const p = new THREE.PointLight(0xfff6ea, 4.2, 14, 1.2); p.position.set(0, 2.15, z); world.add(p); }
  for (const [x, z] of [[-3.6, 1.6], [-3.6, -2.4], [3.6, 1.6], [3.6, -2.4]]) { const s = new THREE.SpotLight(0xfffaf2, 8.5, 8, 1.15, 1, 1.2); s.position.set(x * .82, H - .2, z); s.target.position.set(x * 1.12, .4, z); world.add(s, s.target); } }

// ---------- ar-condicionado, quadro, tomadas ----------
{ const g = new RoundedBoxGeometry(.24, .3, .95, 3, .05), m = mi(std({ color: 0xf7f7f5, roughness: .4 })), sl = new THREE.BoxGeometry(.03, .035, .82);
  for (const z of [-3.1, .1, 3.3]) { malha(g, m, X - .12, 2.83, z).castShadow = false; malha(sl, mPretoI, X - .2, 2.71, z); }
  caixa(.03, .38, .3, m, X - .015, 1.55, -.95); for (const z of [.6, 2, 3.6]) caixa(.012, .11, .07, m, X - .006, .45, z); for (const z of [-3.6, -.9, 1.6]) caixa(.012, .11, .07, m, -X + .006, .35, z); }
// placa "MORAR BEM, VIVER MELHOR." na parede branca esquerda
{ const c = document.createElement('canvas'); c.width = 1024; c.height = 440; const g = c.getContext('2d'); g.fillStyle = '#fdc300'; g.beginPath(); [[0, 0], [940, 0], [1024, 90], [1024, 440], [90, 440], [0, 350]].forEach(p => g.lineTo(...p)); g.fill();
  g.font = 'italic 900 118px Roboto, "Arial Narrow", Arial, sans-serif'; g.fillStyle = '#17171a'; g.fillText('MORAR BEM,', 230, 150, 730); g.fillStyle = '#fff'; g.fillText('VIVER', 90, 275, 420); g.fillText('MELHOR.', 390, 380, 580);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; plano(1.75, .75, mi(std({ map: t, transparent: true, roughness: .5 })), -X + .02, 2.68, -3.05, Math.PI / 2); }
// espelhos da parede esquerda (um só reflexo planar, com as emendas brancas por cima)
const EY0 = .5, EY1 = 2.12, espelho = new Reflector(new THREE.PlaneGeometry(8.9, EY1 - EY0), { textureWidth: MOVEL ? 768 : 1024, textureHeight: MOVEL ? 384 : 512, color: 0xd9dfe2, clipBias: .003, multisample: 4 });
espelho.rotation.y = Math.PI / 2; espelho.position.set(-X + .012, (EY0 + EY1) / 2, -.35); world.add(espelho);
for (const z of [-1.95, 1.2]) caixa(.012, EY1 - EY0 + .02, .3, mBranco, -X + .012, (EY0 + EY1) / 2, z);

// ---------- vidros ----------
const mVid = new THREE.MeshPhysicalMaterial({ color: 0x9fb0b4, roughness: .02, metalness: 0, transparent: true, opacity: .1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: .5 });
const vidro = (g, x, y, z, pai = world) => { const o = new THREE.Mesh(g, mVid); o.position.set(x, y, z); o.renderOrder = 3; pai.add(o); return o; };
const folhas = [];
let reflexo;
{ const barra = (w, h, x, y, d = .07) => caixa(w, h, d, mCaixilho, x, y, Z + .06);
  barra(W, .08, 0, HG); for (const s of [-1, 1]) { barra(X - 1, .06, s * (X + 1) / 2, .06); barra(.13, HG, s * 1.02, HG / 2, .12); barra(.08, HG, s * (X - .03), HG / 2); for (const f of [.3, .56, .79]) barra(.035, HG, s * (X - (X - 1) * f), HG / 2, .05); vidro(new THREE.PlaneGeometry(X - 1, HG), s * (X + 1) / 2, HG / 2, Z + .05); }
  caixa(2, .03, .3, mCaixilho, 0, .0, Z + .05);
  // reflexo planar do condomínio no vidro escuro (visto de fora)
  const pos = [], idx = []; [-1, 1].forEach((s, k) => { const a = s < 0 ? -X : 1, b = s < 0 ? -1 : X; pos.push(a, 0, 0, b, 0, 0, b, HG, 0, a, HG, 0); const i = k * 4; idx.push(i, i + 1, i + 2, i, i + 2, i + 3); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(16).fill(0), 2)); g.setIndex(idx); g.computeVertexNormals();
  const sh = { name: 'VidroFachada', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, olho: { value: V3(0, 0, 0) } },
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix * vec4(position,1.); vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 color, olho; uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 vW;
      void main(){ vec3 r = texture2DProj(tDiffuse, vUv).rgb; float c = abs(normalize(olho - vW).z); float f = .2 + .6 * pow(1. - c, 3.); gl_FragColor = vec4(r * f * color, .6 + f * .3);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` };
  reflexo = new Reflector(g, { textureWidth: MOVEL ? 640 : 1024, textureHeight: MOVEL ? 320 : 512, color: 0xffffff, clipBias: .003, multisample: MOVEL ? 0 : 4, shader: sh });
  Object.assign(reflexo.material, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); reflexo.position.z = Z + .075; reflexo.renderOrder = 4; world.add(reflexo);
  // portas
  for (const s of [-1, 1]) { const f = new THREE.Group(); vidro(new THREE.PlaneGeometry(.95, HG - .1), 0, HG / 2, 0, f); for (const x of [-.46, .46]) caixa(.045, HG - .06, .04, mCaixilho, x, HG / 2, 0, f); for (const y of [.05, HG - .06]) caixa(.95, .05, .04, mCaixilho, 0, y, 0, f);
    const px = malha(new THREE.CylinderGeometry(.014, .014, .75, 12), P.PM.cromo, -s * .38, 1.1, .05, f); f.position.set(s * .49, 0, Z + .02); f.userData = { x0: s * .49, s, k: 0 }; world.add(f); folhas.push(f); }
  // janela lateral
  const zm = (JAN.z0 + JAN.z1) / 2, lj = JAN.z1 - JAN.z0; vidro(new THREE.PlaneGeometry(lj, JAN.h), X + .08, JAN.h / 2, zm).rotation.y = Math.PI / 2;
  for (let i = 0; i <= 4; i++) caixa(.06, JAN.h, .035, mCaixilho, X + .08, JAN.h / 2, JAN.z0 + i * lj / 4); for (const y of [.03, JAN.h]) caixa(.06, .05, lj, mCaixilho, X + .08, y, zm); }

// ---------- letreiro, símbolo e vinil: todos saem do contorno vetorizado da logo ----------
const contorno = s => { const sh = new THREE.Shape(s.o.map(p => V2(...p))); s.h.forEach(h => sh.holes.push(new THREE.Path(h.map(p => V2(...p))))); return sh; };
const ehD = s => Math.max(...s.o.map(p => p[0])) < 1.2;
function letreiros(J) {
  const larg = 4.15, e = larg / J.aspecto, grp = new THREE.Group(), am = std({ color: 0xffb700, emissive: 0xff9d00, emissiveIntensity: .22, roughness: .35 }), br = std({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: .22, roughness: .35 });
  const ex = d => ({ depth: d, bevelEnabled: true, bevelThickness: .008, bevelSize: .006, bevelSegments: 2 });
  for (const [k, m] of [['amarelo', am], ['branco', br]]) for (const s of J[k]) malha(new THREE.ExtrudeGeometry(contorno(s), ex(.14)), m, 0, 0, 0, grp);
  grp.scale.setScalar(e); grp.position.set(-larg / 2 - .1, (HE + HG) / 2 - e * .5, Z + .19); world.add(grp);
  // símbolo luminoso da parede preta
  const D3 = J.amarelo.filter(ehD), g2 = new THREE.Group(), k = 1.22; const frente = luz(1.75, 1.32, .1), lado = luz(1.0, .62, .03);
  for (const s of D3) { const o = new THREE.Mesh(new THREE.ExtrudeGeometry(contorno(s), { depth: .07, bevelEnabled: false }), [frente, lado]); g2.add(o); }
  g2.scale.setScalar(k); g2.position.set(-.56 * k, 1.62, -Z + .13); world.add(g2);
  const p = new THREE.PointLight(0xffd21e, 2.6, 4, 1.6); p.position.set(0, 2.2, -Z + .7); world.add(p);
  // vinil inclinado da fachada
  const vinil = dir => { const c = document.createElement('canvas'); c.width = 2048; c.height = 1126; const g = c.getContext('2d'), y = v => 1126 - v / HG * 1126; const xx = v => dir ? v : 2048 - v;
    g.beginPath(); [[0, .2], [2048, .42], [2048, 1.34], [0, .64]].forEach(([a, b]) => g.lineTo(xx(a), y(b))); g.closePath(); g.clip(); g.fillStyle = '#f9bd00'; g.fillRect(0, 0, 2048, 1126);
    const des = (ox, oy, s, fill) => { for (const q of D3) { g.beginPath(); q.o.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](ox + a * s, oy - b * s)); g.closePath(); if (fill) { g.fillStyle = '#fff'; g.fill(); } else { g.strokeStyle = '#fff'; g.lineWidth = 15; g.stroke(); } } };
    if (dir) { des(150, 1210, 620, 0); des(820, 1190, 760, 1); des(1500, 1080, 760, 0); } else { des(-120, 1080, 760, 0); des(560, 1190, 760, 1); des(1350, 1210, 620, 0); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  for (const s of [-1, 1]) { const m = std({ map: vinil(s < 0), transparent: true, roughness: .5, side: THREE.DoubleSide }), o = plano(X - 1.05, HG, m, s * (X + 1) / 2, HG / 2, Z + .085); o.renderOrder = 5; o.receiveShadow = false; }
  // adesivo quadrado em cada folha da porta
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#ffc400'; for (const q of D3) { g.beginPath(); q.o.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](85 + a * 310, 412 - b * 310)); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; for (const f of folhas) { const o = new THREE.Mesh(new THREE.PlaneGeometry(.38, .38), std({ map: t, roughness: .5, side: THREE.DoubleSide })); o.position.set(0, 1.62, .012); f.add(o); }
}

// ---------- equipamentos nas posições das fotos ----------
const obst = [];                                                     // caixas de colisão [x0, x1, z0, z1]
function equipar() {
  const G = Math.PI / 180;
  const poe = (o, x, z, rot, folga = 0) => { o.position.set(x, 0, z); o.rotation.y = rot * G; o.traverse(c => { if (c.isMesh) c.castShadow = c.receiveShadow = true; }); world.add(o); o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); obst.push([b.min.x + folga, b.max.x - folga, b.min.z + folga, b.max.z - folga]); return o; };
  const kikos = (t, x, z, rot) => poe(criar(t), x, z, rot, .08);
  // parede esquerda: força
  kikos('smith', -4.15, 3.1, -90); kikos('pulley', -4.0, .35, 90); kikos('peit', -4.2, -1.75, 90); kikos('legpress', -4.05, -3.75, 90);
  // parede direita: esteiras de frente para a parede; elíptico e bikes de costas para ela
  for (const z of [4.1, 2.75, 1.4]) { const o = kikos('esteira', 3.88, z, -90); detalhesEsteira(o); }
  kikos('eliptico', 3.85, .25, 90); kikos('bike', 4.25, -.65, 90); kikos('spinning', 4.0, -1.5, 90);
  poe(P.bancoAjustavel(), 4.05, -2.4, -68); poe(P.bancoAjustavel(), 4.0, -3.3, -68); poe(P.poltrona(), 4.25, -4.3, -80);
  // fundo: supino diante do símbolo, colchonetes, barra W e expositor
  poe(P.supino(), 0, -4.15, 0); const c1 = poe(P.colchoneteParede(), 1.75, -4.9, 0); const c2 = P.colchoneteParede(); c2.position.set(1.75, 0, -4.83); world.add(c2);
  const bw = P.barraW(); bw.position.set(2.5, 0, -4.88); world.add(bw); poe(P.expositorBarras(), 2.5, -4.6, 0);
  poe(P.halteresPiso(), -4.4, 4.72 - .55, 0).visible = false; poe(P.anilhasPiso(), -2.35, 4.7, 0);
  for (const [x, z] of POSTES) obst.push([x - .06, x + .06, z - .06, z + .06]);
}
const matLona = mi(std({ color: 0x0b0b0c, roughness: .75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
function detalhesEsteira(o) {   // lona, bordas metálicas, painel e faixas vermelhas (o modelo 3D vem em cor única)
  const m = o.children[0], ray = new THREE.Raycaster(), hit = (a, d) => { ray.set(V3(...a).applyMatrix4(o.matrixWorld), V3(...d).transformDirection(o.matrixWorld)); return ray.intersectObject(m, true)[0]; };
  const alt = z => { const h = hit([0, 1, z], [0, -1, 0]); return h ? o.worldToLocal(h.point).y : .2; }, y0 = alt(-.05), y1 = alt(.75), z0 = -.3, z1 = .9;
  const lona = malha(new THREE.PlaneGeometry(.47, z1 - z0), matLona, 0, (y0 + y1) / 2 + .008, (z0 + z1) / 2, o); lona.rotation.x = -Math.PI / 2 + Math.atan2(y0 - y1, .8); lona.castShadow = false;
  for (const s of [-1, 1]) { const h = hit([s * 1, .13, .3], [-s, 0, 0]); if (!h) continue; const x = Math.abs(o.worldToLocal(h.point).x) + .004; for (const z of [.05, .42]) malha(new RoundedBoxGeometry(.014, .045, .28, 2, .006), P.PM.vermelho, s * x, .13, z, o); }
}
// sombras de contato pré-calculadas: sob os aparelhos e nos encontros de parede, piso e forro
function sombrasContato() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = 'rgba(0,0,0,.115)'; for (let i = 0; i < 24; i++) { const m = 6 + i * 1.9; g.beginPath(); g.roundRect(m, m, 128 - 2 * m, 128 - 2 * m, 20 - i * .6); g.fill(); } const m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: .72, depthWrite: false, toneMapped: false });
  for (const [a, b, d, e] of obst.slice(0, -POSTES.length)) { const o = plano((b - a) * 1.55, (e - d) * 1.55, m, (a + b) / 2, .004, (d + e) / 2); o.rotation.x = -Math.PI / 2; o.receiveShadow = false; o.renderOrder = 1; }
  const k = document.createElement('canvas'); k.width = 4; k.height = 64; const q = k.getContext('2d'), l = q.createLinearGradient(0, 0, 0, 64); l.addColorStop(0, 'rgba(0,0,0,.34)'); l.addColorStop(.35, 'rgba(0,0,0,.12)'); l.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = l; q.fillRect(0, 0, 4, 64);
  const mg = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(k), transparent: true, depthWrite: false, toneMapped: false }), f = (w, h, x, y, z, ry, rz) => { const o = plano(w, h, mg, x, y, z, ry); o.rotation.set(0, ry, rz, 'YXZ'); o.receiveShadow = false; o.renderOrder = 1; };
  for (const s of [-1, 1]) { const x = s * (X - .006), ry = -s * Math.PI / 2; f(D, .5, x, H - .25, 0, ry, 0); if (s < 0) f(D, .35, x, .175, 0, ry, Math.PI); else f(Z - JAN.z1, .35, x, .175, (Z + JAN.z1) / 2, ry, Math.PI); f(H, .4, x, H / 2, -Z + .2, ry, s * Math.PI / 2); f(H, .4, x, H / 2, Z - .2, ry, -s * Math.PI / 2); }
  f(W, .5, 0, H - .25, Z - .03, Math.PI, 0);
}
// ---------- poeira na luz ----------
const poeira = (() => { const n = 260, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(Math.random() - .5) * 9, .3 + Math.random() * 2.8, (Math.random() - .5) * 9], i * 3); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), r = x.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 32, 32);
  const o = new THREE.Points(g, new THREE.PointsMaterial({ size: .008, map: new THREE.CanvasTexture(c), color: 0xffe9c0, transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending })); o.frustumCulled = false; world.add(o); return o; })();
// feixes de luz suaves sob alguns spots
const feixes = (() => { const h = 2.6, g = new THREE.ConeGeometry(.62, h, 24, 1, true); g.translate(0, -h / 2, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vN, vV; varying float vH; void main(){ vec4 mv = modelViewMatrix*instanceMatrix*vec4(position,1.); vN = normalize(normalMatrix*mat3(instanceMatrix)*normal); vV = normalize(-mv.xyz); vH = -position.y/${h.toFixed(1)}; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: 'varying vec3 vN, vV; varying float vH; void main(){ float a = pow(clamp(abs(dot(vN,vV)/max(length(vN)*length(vV),1e-4)),1e-4,1.),2.) * pow(clamp(1.-vH,1e-4,1.),1.6) * .055; gl_FragColor = vec4(vec3(1.,.88,.66)*a, a); }' });
  const l = []; for (const x of [-3.95, 3.95]) for (const z of [-3.4, -1.5, .4, 2.3, 4.1]) l.push(mat4(x, H - .16, z, 0, 0, x < 0 ? -.2 : .2)); const o = inst(g, m, l); o.castShadow = o.receiveShadow = false; o.renderOrder = 6; return o; })();

// ---------- navegação em primeira pessoa ----------
const OLHO = 1.65, st = { pos: V3(-4.6, 0, Z + 11.5), yaw: -.36, pitch: .05, cinema: false };
const chao = (x, z) => z < Z + .3 ? 0 : ent.altura(x, z);
const dentro = () => st.pos.z < Z && Math.abs(st.pos.x) < X;
const bloqueado = (x, z) => {
  const r = .24; for (const [a, b, c, d] of obst) if (x > a - r && x < b + r && z > c - r && z < d + r) return true;
  if (Math.abs(x) < X + .45 && Math.abs(z) < Z + .45) { const sala = Math.abs(x) < X - r && Math.abs(z) < Z - .3; if (!sala && !(z > 0 && Math.abs(x) < .78)) return true; }
  return ent.bloqueado(x, z);
};
function mover(dx, dz) { const p = st.pos, preso = bloqueado(p.x, p.z); if (preso || !bloqueado(p.x + dx, p.z)) p.x += dx; if (preso || !bloqueado(p.x, p.z + dz)) p.z += dz; }
let tid = 0; const ease = t => t * t * (3 - 2 * t);
function tween(dur, f) { const id = tid, t0 = performance.now(); return new Promise(res => { const q = () => { if (id !== tid) return res(false); const k = Math.min(1, (performance.now() - t0) / (dur * 1000)); f(ease(k)); k < 1 ? requestAnimationFrame(q) : res(true); }; q(); }); }
function trecho(x, z, yaw, pitch, dur) { const a = st.pos.clone(), y0 = st.yaw, p0 = st.pitch; let d = yaw - y0; d = Math.atan2(Math.sin(d), Math.cos(d)); return tween(dur, k => { st.pos.x = a.x + (x - a.x) * k; st.pos.z = a.z + (z - a.z) * k; st.yaw = y0 + d * k; st.pitch = p0 + (pitch - p0) * k; }); }
const pararAuto = () => { tid++; if (st.cinema) { st.cinema = false; document.body.classList.remove('cinema'); } };
const vaiPara = p => Math.atan2(-(p[0] - st.pos.x), -(p[1] - st.pos.z));
async function entrar() { pararAuto(); if (await trecho(0, Z + 3.4, vaiPara([0, Z + 3.4]), 0, 2.4)) if (await trecho(0, Z + 1.2, 0, .02, 1.4)) await trecho(0, Z - 1, 0, .03, 1.8); }
async function sair() { pararAuto(); if (await trecho(0, 2.6, vaiPara([0, 2.6]), 0, 1.4)) if (await trecho(0, Z + 1.6, Math.PI, 0, 2)) await trecho(-1.5, Z + 8, 0, .04, 3); }
async function fachada() { pararAuto(); if (dentro()) { if (!await trecho(0, 2.6, Math.PI, 0, 1.2)) return; if (!await trecho(0, Z + 2, Math.PI, 0, 1.6)) return; } await trecho(-4.6, Z + 11.5, -.36, .05, 2.6); }
$('btn-porta').onclick = () => dentro() ? sair() : entrar(); $('btn-fachada').onclick = fachada;

// ---------- qualidade: ajuste automático pela placa de vídeo ----------
const NIVEIS = ['Leve', 'Médio', 'Cinema']; let nivel = 2, auto = !Q.has('q');
function qualidade(n) { nivel = n; fx.ativo = n > 0; renderer.toneMapping = n ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = n ? 1.05 : 1.45; fx.motion = n > (MOVEL ? 1 : 0); escala = MOVEL ? Math.min(devicePixelRatio, [1.5, 1.5, 2][n]) : [1, 1, Math.min(devicePixelRatio, 1.5)][n]; renderer.setPixelRatio(escala); renderer.setSize(innerWidth, innerHeight); fx.resize(innerWidth, innerHeight); ent.qualidade(n); $('btn-fx').textContent = 'Gráficos: ' + NIVEIS[n] + (auto ? ' (auto)' : ''); $('btn-fx').classList.toggle('ativo', n > 0); }
$('btn-fx').onclick = () => { auto = false; qualidade((nivel + 2) % 3); };
let somaT = 0, nQ = 0; const medir = dt => { if (!auto || !window.__pronto || document.hidden) return; somaT += dt; nQ++; if (somaT > 3) { const fps = nQ / somaT; somaT = nQ = 0; if (fps < (MOVEL ? 38 : 32)) { if (nivel > 0) qualidade(nivel - 1); else if (MOVEL && escala > 1.1) { escala = 1.1; renderer.setPixelRatio(escala); renderer.setSize(innerWidth, innerHeight); } } } };

// ---------- tour cinematográfico ----------
const CAM = [ // posição, alvo do olhar
  [[-6.5, 1.5, 21], [0, 1.6, 5]], [[-3.6, 1.45, 14.5], [0, 1.9, 5]], [[-1, 1.5, 9.4], [0, 2.1, 5]], [[0, 1.62, 6], [0, 1.9, -5]], [[0, 1.62, 4], [0, 2, -5]], [[-.5, 1.6, 2], [-4.2, 1.2, 1]], [[-1.2, 1.55, -.9], [-4.6, 1.3, -2.4]],
  [[-1.6, 1.5, -2.6], [-1, 1.4, -5]], [[.3, 1.55, -1.9], [.2, 2, -5]], [[2.2, 1.5, -2], [4.6, .9, -3.6]], [[2.1, 1.5, -.2], [4.6, 1, .2]], [[2.3, 1.55, 2], [4.6, 1, 3]], [[.6, 1.7, 3.4], [2, 1.5, -3]], [[-.6, 1.75, 4.2], [0, 2.1, -5]]];
const cP = new THREE.CatmullRomCurve3(CAM.map(c => V3(...c[0])), false, 'centripetal'), cL = new THREE.CatmullRomCurve3(CAM.map(c => V3(...c[1])), false, 'centripetal'), tL = V3(0, 0, 0), tP = V3(0, 0, 0); let t0C = 0, altC = null; const DUR = 62;
function iniciarCinema() { if (st.cinema) return pararAuto(); pararAuto(); document.exitPointerLock?.(); st.cinema = true; t0C = performance.now(); document.body.classList.add('cinema'); }
$('btn-cinema').onclick = iniciarCinema;
function passoCinema() { const k = Math.min(1, (performance.now() - t0C) / (DUR * 1000)), e = k * .8 + ease(k) * .2; cP.getPoint(e, tP); cL.getPoint(e, tL); st.pos.set(tP.x, 0, tP.z); altC = tP.y; const d = tL.clone().sub(tP); st.yaw = Math.atan2(-d.x, -d.z); st.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); if (k >= 1) pararAuto(); }

// ---------- entrada: mouse preso (FPS), arrasto e toque ----------
const teclas = {}; addEventListener('keydown', e => { teclas[e.code] = true; if (e.repeat) return; if (e.code === 'KeyC') iniciarCinema(); if (e.code === 'KeyG') $('btn-fx').click(); if (e.code === 'KeyH') faixaHex.visible = !faixaHex.visible; if (e.code === 'Escape') pararAuto(); });
addEventListener('keyup', e => teclas[e.code] = false); addEventListener('blur', () => { for (const k in teclas) teclas[k] = false; });
const el = renderer.domElement; let down = null, arr = false; const travado = () => document.pointerLockElement === el, lim = v => THREE.MathUtils.clamp(v, -1.35, 1.35);
el.addEventListener('pointerdown', e => { pararAuto(); if (down && e.pointerId !== down.id) return; down = { id: e.pointerId, x: e.clientX, y: e.clientY }; arr = false; });
addEventListener('pointermove', e => { if (travado()) { if (Math.abs(e.movementX) < 300) { st.yaw -= e.movementX * .0021; st.pitch = lim(st.pitch - e.movementY * .0021); } return; } if (!down || e.pointerId !== down.id) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (!arr && Math.abs(dx) + Math.abs(dy) < 5) return; arr = true; const g = e.pointerType === 'touch' ? -.0052 : .004; st.yaw += dx * g; st.pitch = lim(st.pitch + dy * g); down.x = e.clientX; down.y = e.clientY; });
addEventListener('pointercancel', e => { if (down?.id === e.pointerId) down = null; });
addEventListener('pointerup', e => { if (down && e.pointerId !== down.id) return; if (down && !arr && !travado()) { if (e.pointerType === 'mouse') el.requestPointerLock?.()?.catch?.(() => {}); else tocar(e); } down = null; });
function tocar(e) { const r = new THREE.Raycaster(); r.setFromCamera(V2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); const p = V3(0, 0, 0); if (!r.ray.intersectPlane(new THREE.Plane(V3(0, 1, 0), 0), p)) return; const d = p.sub(V3(st.pos.x, 0, st.pos.z)); d.y = 0; const dist = Math.min(d.length(), 6); d.normalize(); let feito = 0; tween(dist / 2.6, k => { const q = k * dist - feito; feito += q; mover(d.x * q, d.z * q); }); }
document.addEventListener('pointerlockchange', () => document.body.classList.toggle('fps', travado()));
aoRedimensionar(() => { camera.aspect = innerWidth / innerHeight; camera.fov = fovPara(66, camera.aspect); camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); fx.resize(innerWidth, innerHeight); });

// ---------- quadro ----------
const clock = new THREE.Clock(), vel = V3(0, 0, 0); let bal = 0, rotulo = '';
function quadro(dt, t) {
  if (st.cinema) passoCinema();
  else if (!renderer.xr.isPresenting) {
    altC = null; const f = (teclas.KeyW || teclas.ArrowUp ? 1 : 0) - (teclas.KeyS || teclas.ArrowDown ? 1 : 0) + joy.y, s = (teclas.KeyD || teclas.ArrowRight ? 1 : 0) - (teclas.KeyA || teclas.ArrowLeft ? 1 : 0) + joy.x; if (f || s) tid++;
    const n = Math.max(1, Math.hypot(f, s)), v = (teclas.ShiftLeft ? 4.6 : 2.5) / n, sy = Math.sin(st.yaw), cy = Math.cos(st.yaw), a = 1 - Math.exp(-dt * 11);
    vel.x += ((-sy * f + cy * s) * v - vel.x) * a; vel.z += ((-cy * f - sy * s) * v - vel.z) * a; if (vel.lengthSq() > 1e-4) mover(vel.x * dt, vel.z * dt); bal += Math.hypot(vel.x, vel.z) * dt;
  }
  if (!renderer.xr.isPresenting) { const y = altC ?? chao(st.pos.x, st.pos.z) + OLHO + Math.sin(bal * 4.4) * .012; st.pos.y = altC != null ? y : THREE.MathUtils.lerp(st.pos.y || y, y, Math.min(1, dt * 12)); camera.position.copy(st.pos); camera.rotation.set(st.pitch, st.yaw, 0, 'YXZ'); }
  const c = camera.position, fora = c.z > Z + .1; reflexo.visible = fora && nivel > 0; espelho.visible = !fora && nivel > 0 && c.x > -X; feixes.visible = poeira.visible = nivel > 0; reflexo.material.uniforms.olho?.value.copy(c); mVid.opacity = fora ? .12 : .05;
  const abre = Math.hypot(c.x, c.z - Z) < 3 ? 1 : 0; for (const f of folhas) { f.userData.k += (abre - f.userData.k) * Math.min(1, dt * 3); f.position.x = f.userData.x0 + f.userData.s * .93 * f.userData.k; }
  const pa = poeira.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { let y = pa.getY(i) - dt * .012; if (y < .1) y = 3; pa.setY(i, y); pa.setX(i, pa.getX(i) + Math.sin(t * .3 + i) * dt * .012); } pa.needsUpdate = true;
  ent.quadro(t, c); const r = dentro() ? 'Sair da academia' : 'Entrar na academia'; if (r !== rotulo) $('btn-porta').textContent = rotulo = r;
  if (renderer.xr.isPresenting || !fx.ativo) renderer.render(scene, camera); else fx.render(dt);
}
// luz ambiente capturada no centro da sala (duas passadas = luz rebatida nas paredes)
function capturar() {
  const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(.05, 80, rt), pm = new THREE.PMREMGenerator(renderer); cc.position.set(0, 1.7, -.3); scene.add(cc); const v = [reflexo, espelho, feixes, poeira].map(o => [o, o.visible]); v.forEach(([o]) => o.visible = false); const am = mChapaA.color.clone(); mChapaA.color.set(0xd8bf86); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; let ant;
  for (let i = 0; i < 3; i++) { for (const m of internos) { m.envMapIntensity = i ? (m.userData.ei ??= m.envMapIntensity * 2) : .12; } renderer.shadowMap.needsUpdate = i === 0; cc.update(renderer, scene); const e = pm.fromCubemap(rt.texture); for (const m of internos) { m.envMap = e.texture; m.needsUpdate = true; } ant?.dispose(); ant = e; }
  for (const m of internos) m.envMapIntensity = m.userData.ei; renderer.toneMapping = tm; mChapaA.color.copy(am); v.forEach(([o, k]) => o.visible = k); scene.remove(cc); rt.dispose();
}
(async () => { try {
  const [J] = await Promise.all([fetch('assets/letreiro.json').then(r => r.json()), preload(), document.fonts?.load?.('900 40px Roboto').catch(() => {})]);
  letreiros(J); equipar(); sombrasContato(); renderer.shadowMap.needsUpdate = true; capturar(); qualidade(Q.has('q') ? +Q.get('q') : MOVEL ? 1 : 2); iniciarToque({ menu: 'Menu', dica: 'Joystick anda · arraste para olhar', aoMover: pararAuto });
  renderer.setAnimationLoop(() => { const r = clock.getDelta(), dt = Math.min(r, .05); medir(r); quadro(dt, clock.elapsedTime); }); $('carregando').classList.add('oculto'); setTimeout(() => window.__pronto = true, 1500); window.__carregou = true;
} catch (e) { console.error(e); $('carregando-txt').textContent = 'Erro ao carregar: ' + e.message; } })();
window.__debug = { st, scene, camera, renderer, obst, bloqueado, mover, faixaHex, entrar, parar: () => renderer.setAnimationLoop(null), quadro, setCinema: k => { st.cinema = true; t0C = performance.now() - k * DUR * 1000; } };
