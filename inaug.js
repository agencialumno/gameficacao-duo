import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { preload, criar, fp } from './equip.js';
import * as M from './mats.js';
import { criarFx } from './fx.js';

const $ = id => document.getElementById(id);
const AM = 0xfed205;
// ---------- medidas da academia (100 m²) ----------
const wz0 = .6, wz1 = 3.4, wy0 = 1.0, wy1 = 2.5;
const L = 14.3, D = 7.0, H = 3.3, HE = 3.9, HG = 2.6, X = L / 2, Z = D / 2;

// ---------- renderer / cena ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, .05, 600);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .5;
const fx = criarFx(renderer, scene, camera); window.__fx = fx;

// ---------- materiais PBR ----------
const rub = M.borracha(), reb = M.reboco(), ond = M.ondulado(), con = M.concreto();
const rep = (t, x, y) => { t.repeat.set(x, y); return t; };
const rug = M.rugosidade();
const matPiso = new THREE.MeshStandardMaterial({ map: rub.map, normalMap: rub.normalMap, normalScale: new THREE.Vector2(.7, .7), roughness: .8, roughnessMap: rug, metalness: 0, envMapIntensity: .35, color: 0x262626 });
const matReboco = new THREE.MeshStandardMaterial({ map: rep(reb.map, 4, 1), normalMap: rep(reb.normalMap, 4, 1), roughness: .85, normalScale: new THREE.Vector2(.5, .5) });
const ondL = (r, c) => { const o = M.ondulado(c); rep(o.map, r, 1); rep(o.normalMap, r, 1); return new THREE.MeshStandardMaterial({ map: o.map, normalMap: o.normalMap, roughness: .45, metalness: .55, normalScale: new THREE.Vector2(1.4, 1.4) }); };
const matRipado = ondL(70, '#101113');
const matPretoParede = ondL(28, '#2a2c30');
const matAmareloFosco = new THREE.MeshStandardMaterial({ color: 0xf2b800, roughness: .42, metalness: .15 });
const matPreto = new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: .5, metalness: .6 });
const matLed = new THREE.MeshStandardMaterial({ color: 0xfff2c4, emissive: 0xffd983, emissiveIntensity: 1.7, roughness: .3 });
const matVidro = new THREE.MeshPhysicalMaterial({ color: 0x0b1a24, metalness: .1, roughness: .04, transparent: true, opacity: .26, side: THREE.DoubleSide, envMapIntensity: 2.2, clearcoat: 1 });
const matConcreto = new THREE.MeshStandardMaterial({ map: rep(con.map, 6, 6), normalMap: rep(con.normalMap, 6, 6), roughness: .9 });
const gramaCv = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#4c7e30'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${110 + Math.random() * 40},${100 + Math.random() * 30},50,.18)`; g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 22, 0, 7); g.fill(); } for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${40 + Math.random() * 40},${90 + Math.random() * 60},${30 + Math.random() * 30},.5)`; g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 3); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(70, 70); t.anisotropy = 8; return t; })();
const matGrama = new THREE.MeshStandardMaterial({ map: gramaCv, roughness: 1 });

const world = new THREE.Group(); scene.add(world);
let curvaExt, polen;
const add = (m, x, y, z, parent = world) => { m.position.set(x, y, z); parent.add(m); return m; };
const box = (w, h, d, mat, x, y, z, sombra = true) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.castShadow = m.receiveShadow = sombra; return add(m, x, y, z); };
const plano = (w, h, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.rotation.y = ry; m.receiveShadow = true; return add(m, x, y, z); };

// ---------- céu, sol, luzes ----------
const ceu = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, toneMapped: false,
  uniforms: { sol: { value: new THREE.Vector3(.35, .55, .75).normalize() } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 vP; uniform vec3 sol; void main(){ float h = clamp(vP.y,0.,1.);
    vec3 topo = vec3(.06,.3,.9), meio = vec3(.3,.6,.96), hor = vec3(.93,.95,.96);
    vec3 c = mix(hor, meio, smoothstep(0.,.18,h)); c = mix(c, topo, smoothstep(.15,.7,h));
    float s = max(dot(vP, sol),0.); c += vec3(1.,.9,.7) * (pow(s,600.)*8. + pow(s,16.)*.18);
    gl_FragColor = vec4(c*1.0,1.); }`,
}));
scene.add(ceu);
const sol = new THREE.DirectionalLight(0xfff0d8, 2.4); sol.position.set(9, 21, 25); sol.castShadow = true;
Object.assign(sol.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 90 }); sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -.0004; sol.shadow.normalBias = .04;
scene.add(sol); scene.add(sol.target);
scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x4a5a3a, .4));
const fill = new THREE.HemisphereLight(0xfff0d0, 0x2a2a2a, .5); scene.add(fill);   // enchimento interno

// ---------- chão externo, caminho, entorno ----------
{
  const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), matGrama); g.rotation.x = -Math.PI / 2; g.position.y = -.04; g.receiveShadow = true; scene.add(g);
  const calcada = new THREE.Mesh(new THREE.PlaneGeometry(L + 6, 2.6), matConcreto); calcada.rotation.x = -Math.PI / 2; calcada.position.set(0, .012, Z + 1.4); calcada.receiveShadow = true; world.add(calcada);
  // caminho curvo (fita)
  const curva = curvaExt = new THREE.CatmullRomCurve3([[0, 0, Z + 2.6], [0, 0, Z + 6], [-2.2, 0, Z + 12], [-1, 0, Z + 19], [3.5, 0, Z + 27], [4, 0, Z + 40]].map(p => new THREE.Vector3(...p)));
  const pts = curva.getSpacedPoints(60), pos = [], uv = [], idx = [];
  pts.forEach((p, i) => { const t = curva.getTangent(i / 60), n = new THREE.Vector3(-t.z, 0, t.x), w = 1.5; pos.push(p.x + n.x * w, .02, p.z + n.z * w, p.x - n.x * w, .02, p.z - n.z * w); uv.push(0, i / 60 * 14, 1, i / 60 * 14); if (i) { const a = i * 2; idx.push(a - 2, a - 1, a, a - 1, a + 1, a); } });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const mc = matConcreto.clone(); mc.map = con.map.clone(); mc.map.repeat.set(1, 1); mc.normalMap = con.normalMap.clone(); mc.normalMap.repeat.set(1, 1); mc.map.needsUpdate = mc.normalMap.needsUpdate = true;
  const caminho = new THREE.Mesh(geo, mc); caminho.receiveShadow = true; world.add(caminho);
  // prédios do condomínio
  const jan = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#d9d2c3'; g.fillRect(0, 0, 256, 512); for (let y = 0; y < 12; y++) for (let x = 0; x < 5; x++) { g.fillStyle = Math.random() > .8 ? '#8fa8b4' : '#4a5d6a'; g.fillRect(14 + x * 48, 18 + y * 40, 30, 24); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(14 + x * 48, 18 + y * 40 + 24, 30, 4); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const predio = (x, z, w, h, d, ry = 0) => { const t = jan.clone(); t.needsUpdate = true; t.repeat.set(w / 12, h / 28); const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ map: t, roughness: .9 })); m.position.set(x, h / 2, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; world.add(m); };
  // ---- bloco residencial real (à direita da academia): reboco cinza granulado, janelas com caixilho branco e cortinas ----
  const reb2 = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#b3aea2'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 14000; i++) { const v = 120 + Math.random() * 100; g.fillStyle = `rgba(${v},${v - 4},${v - 12},.55)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2 + Math.random() * 2); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
  const nrm2 = M.normalDe((() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { const v = 60 + Math.random() * 140; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 0, 7); g.fill(); } return c; })(), 2.4);
  const janT = (() => { const c = document.createElement('canvas'); c.width = 340; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#b3aea2'; g.fillRect(0, 0, 340, 300); const jx = 100, jy = 70, jw = 140, jh = 150; g.fillStyle = '#e8e8e4'; g.fillRect(jx - 5, jy - 5, jw + 10, jh + 10); g.fillStyle = '#26364a'; g.fillRect(jx, jy, jw, jh);
    const cor = ['#e9e4da', '#d7d0c4', '#c9b9b0'][Math.floor(Math.random() * 3)]; g.fillStyle = cor; g.globalAlpha = .85; g.fillRect(jx + 3, jy + 3, jw * .5, jh - 6); g.globalAlpha = 1; g.fillStyle = '#e8e8e4'; g.fillRect(jx + jw / 2 - 2, jy, 4, jh); g.fillRect(jx, jy + jh * .55, jw, 4);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(jx - 5, jy + jh + 5, jw + 10, 5); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; })();
  const BL = 46, BH = 15, bx = X + 11;
  const corpo = new THREE.Mesh(new THREE.BoxGeometry(8, BH, BL), new THREE.MeshStandardMaterial({ color: 0xb3aea2, roughness: .95 })); corpo.position.set(bx + 4, BH / 2, Z + 8); corpo.castShadow = corpo.receiveShadow = true; world.add(corpo);
  janT.repeat.set(BL / 3.4, BH / 3); const fachB = new THREE.Mesh(new THREE.PlaneGeometry(BL, BH), new THREE.MeshStandardMaterial({ map: janT, normalMap: (nrm2.repeat.set(BL / 2.5, BH / 2.5), nrm2), roughness: .95, metalness: 0, normalScale: new THREE.Vector2(.25, .25) })); fachB.rotation.y = -Math.PI / 2; fachB.position.set(bx - .02, BH / 2, Z + 8); fachB.receiveShadow = true; world.add(fachB);
  // aparelhos de ar-condicionado na fachada (instanciados)
  { const g = new THREE.BoxGeometry(.5, .35, .25), m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xe9e9e6, roughness: .5 }), 14), mt = new THREE.Matrix4(); for (let k = 0; k < 14; k++) { mt.makeTranslation(bx - .15, 3.1 + (k % 4) * 3, Z + 8 - BL / 2 + 3 + k * 3.1); m.setMatrixAt(k, mt); } world.add(m); }
  // muro de concreto à esquerda e tela de árvores ao fundo
  { const mc = new THREE.MeshStandardMaterial({ map: rep(con.map.clone(), 4, 1), normalMap: rep(con.normalMap.clone(), 4, 1), color: 0xd6cfc2, roughness: .95 }); mc.map.needsUpdate = mc.normalMap.needsUpdate = true; const mu = new THREE.Mesh(new THREE.BoxGeometry(.25, 2.4, 20), mc); mu.position.set(-X - 6, 1.2, -1); mu.castShadow = mu.receiveShadow = true; world.add(mu); }
  // ---- aparelho de ginástica ao ar livre (azul com rodas amarelas) ----
  { const az = new THREE.MeshStandardMaterial({ color: 0x1d3f8f, roughness: .45, metalness: .5 }), am = new THREE.MeshStandardMaterial({ color: 0xf1c40f, roughness: .35, metalness: .3 }), gx = X + 4.2, gz = Z + 8.5;
    const poste = (x, z, h) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, h, 10), az); m.position.set(x, h / 2, z); m.castShadow = true; world.add(m); };
    poste(gx - 1.4, gz, 1.2); poste(gx, gz, 2.2); poste(gx + 1.4, gz, 1.0);
    const barra = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 3.2, 10), az); barra.rotation.z = Math.PI / 2; barra.position.set(gx, 1.9, gz); world.add(barra);
    [[gx - 1.0, 2.0], [gx + .1, 2.05], [gx + 1.1, 1.95]].forEach(([x, y], k) => { const w = new THREE.Mesh(new THREE.TorusGeometry(.45, .035, 8, 28), am); w.position.set(x, y, gz + (k - 1) * .05); w.rotation.set(Math.PI / 2 - .35 * (k - 1), 0, 0); w.castShadow = true; world.add(w); });
    box(2.2, .08, .5, az, gx - 1.1, .65, gz + .45); }
  // paraciclo e palmeiras jovens
  { const mt = new THREE.MeshStandardMaterial({ color: 0x777b80, metalness: .8, roughness: .35 }); for (let k = 0; k < 4; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.28, .014, 6, 16, Math.PI), mt); t.position.set(-X - 1.5 + k * .55, .3, Z + 6.5); t.rotation.y = .2; world.add(t); } }
  { const tr = new THREE.MeshStandardMaterial({ color: 0x6b5b45, roughness: 1 }), fo = new THREE.MeshStandardMaterial({ color: 0x8ab72a, roughness: .7, side: THREE.DoubleSide });
    for (let k = 0; k < 9; k++) { const x = bx - 2.2 - (k % 2) * .8, z = Z + 1 + k * 3.3, h = 2.4 + (k % 3) * .5; const t = new THREE.Mesh(new THREE.CylinderGeometry(.04, .06, h, 8), tr); t.position.set(x, h / 2, z); t.castShadow = true; world.add(t);
      for (let f = 0; f < 7; f++) { const fl = new THREE.Mesh(new THREE.ConeGeometry(.12, 1.3, 4), fo); fl.position.set(x + Math.cos(f * .9) * .45, h + .1, z + Math.sin(f * .9) * .45); fl.rotation.set(Math.sin(f * .9) * 1.2, 0, -Math.cos(f * .9) * 1.2); fl.castShadow = true; world.add(fl); } } }
  // caminhos de concreto: ao longo do prédio e laje no primeiro plano
  { const cn = matConcreto, p1 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 50), cn); p1.rotation.x = -Math.PI / 2; p1.position.set(bx - 2.0, .02, Z + 18); p1.receiveShadow = true; world.add(p1);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(26, 7), cn); p2.rotation.x = -Math.PI / 2; p2.position.set(-1, .02, Z + 36); p2.receiveShadow = true; world.add(p2); }
  // árvores
  const arv = (x, z, h) => { const t = new THREE.Mesh(new THREE.CylinderGeometry(.1, .17, h * .5, 7), new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 1 })); t.position.set(x, h * .25, z); t.castShadow = true; world.add(t);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(h * (.3 - i * .035), 2), new THREE.MeshStandardMaterial({ color: [0x2f6b2a, 0x3c8133, 0x2a5f27, 0x4a9040][i], roughness: 1 })); f.position.set(x + (i % 2 - .5) * .5, h * .55 + i * h * .08, z + (i - 1.5) * .25); f.castShadow = true; f.receiveShadow = true; world.add(f); } };
  [[-X - 9, Z - 6, 6], [-X - 11, Z + 2, 6.5], [-X - 8, -6, 6], [-14, Z + 22, 5.5], [-X - 10, -12, 7], [8, -14, 6], [-2, -16, 6]].forEach(a => arv(...a));
  // montanhas ao fundo (silhueta com perspectiva atmosférica)
  const mont = (cor, z, h, esc) => { const sh = new THREE.Shape(); sh.moveTo(-320, 0); let x = -320; while (x < 320) { sh.lineTo(x, h * (.35 + .65 * Math.abs(Math.sin(x * .017 * esc) * Math.cos(x * .006 + z)))); x += 14; } sh.lineTo(320, 0); const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: cor, fog: false })); m.position.set(0, 0, z); scene.add(m); };
}

// ---------- casca do prédio ----------
const casca = new THREE.Group(); world.add(casca);
{
  const e = .22;
  box(L + .5, HE, e, matRipado, 0, HE / 2, -Z - e / 2);                       // fundo
  box(e, HE, D + e, matRipado, -X - e / 2, HE / 2, 0);
  box(L + .6, .3, D + .6, matPreto, 0, HE + .15, 0);                           // laje/telhado
  box(e, wy0, D + e, matRipado, X + e / 2, wy0 / 2, 0); box(e, HE - wy1, D + e, matRipado, X + e / 2, (HE + wy1) / 2, 0);
  box(e, wy1 - wy0, wz0 + Z + e / 2, matRipado, X + e / 2, (wy0 + wy1) / 2, (-Z - e / 2 + wz0) / 2); box(e, wy1 - wy0, Z - wz1 + e / 2, matRipado, X + e / 2, (wy0 + wy1) / 2, (wz1 + Z + e / 2) / 2);
  box(L + .3, HE - HG, e, matRipado, 0, HG + (HE - HG) / 2, Z + e / 2);        // faixa do letreiro (frente)
  box(L + .5, .12, e + .1, matPreto, 0, .06, Z + e / 2);                       // rodapé frente
  box(e + .1, .12, D, matPreto, X + e / 2, .06, 0);
  // reboco interno do fundo + teto de forro
  plano(L, H, matPretoParede, 0, H / 2, -Z + .01);
  const rebE = new THREE.MeshStandardMaterial({ map: (reb.map.clone(), reb.map), normalMap: reb.normalMap, roughness: .8, color: 0xffffff, emissive: 0x2a2a28, normalScale: new THREE.Vector2(.5, .5) });
  const pe = (w, h, x, y, z, ry) => { const m = plano(w, h, rebE, x, y, z, ry); return m; };
  pe(D, H, -X + .01, H / 2, 0, Math.PI / 2);                                  // parede esquerda (musculação)
  // parede direita com janela alta (cardio)
  const xr = X - .01;
  pe(D, wy0, xr, wy0 / 2, 0, -Math.PI / 2); pe(D, H - wy1, xr, (H + wy1) / 2, 0, -Math.PI / 2);
  pe(wz0 + Z, wy1 - wy0, xr, (wy0 + wy1) / 2, (-Z + wz0) / 2, -Math.PI / 2); pe(Z - wz1, wy1 - wy0, xr, (wy0 + wy1) / 2, (wz1 + Z) / 2, -Math.PI / 2);
}

// ---------- piso instanciado (placas de borracha 0,60 m) ----------
{
  const n = Math.ceil(L / .6), m = Math.ceil(D / .6), tot = n * m;
  const geo = new THREE.BoxGeometry(.596, .03, .596), inst = new THREE.InstancedMesh(geo, matPiso, tot); inst.receiveShadow = true;
  const mt = new THREE.Matrix4(), cor = new THREE.Color(); let i = 0;
  for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) { mt.makeTranslation(-X + .3 + a * .6, -.012, -Z + .3 + b * .6); inst.setMatrixAt(i, mt); const v = .78 + Math.random() * .34; inst.setColorAt(i, cor.setScalar(v * .8)); i++; }
  inst.instanceMatrix.needsUpdate = true; inst.instanceColor.needsUpdate = true; world.add(inst);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(L + .4, D + .4), new THREE.MeshBasicMaterial({ color: 0x050505 })); base.rotation.x = -Math.PI / 2; base.position.y = -.03; world.add(base);
}
// ---------- forro de ripas amarelas (instanciado) + vigas + LEDs hexagonais + spots ----------
const spots = [];   // posições dos spots para luzes e feixes
{
  const ripas = [], passo = .33, nr = Math.floor(D / passo);
  const rg = new THREE.BoxGeometry(L, .05, .29), ri = new THREE.InstancedMesh(rg, matAmareloFosco, nr), mt = new THREE.Matrix4();
  for (let i = 0; i < nr; i++) { mt.makeTranslation(0, H + .02, -Z + .17 + i * passo); ri.setMatrixAt(i, mt); } ri.castShadow = false; ri.receiveShadow = true; world.add(ri);
  // fundo escuro do forro (vazio entre ripas)
  const f = new THREE.Mesh(new THREE.PlaneGeometry(L, D), new THREE.MeshBasicMaterial({ color: 0x1a1400 })); f.rotation.x = Math.PI / 2; f.position.y = H + .06; world.add(f);
  // vigas pretas (ao longo de x)
  const zs = [-2.9, -1.0, 1.0, 2.9];
  zs.forEach(z => { box(L - .1, .22, .3, matPreto, 0, H - .13, z, false); });
  // spots de trilho: instanciados
  const sg = new THREE.CylinderGeometry(.06, .075, .2, 12); sg.translate(0, -.1, 0);
  const sI = new THREE.InstancedMesh(sg, matPreto, zs.length * 7), lg = new THREE.CircleGeometry(.055, 16); lg.rotateX(Math.PI / 2); lg.translate(0, -.2, 0);
  const lI = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.4, 1.0), toneMapped: false }), zs.length * 7);
  let k = 0; const q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1);
  zs.forEach((z, zi) => { for (let a = 0; a < 7; a++) { const x = -X + .9 + a * ((L - 1.8) / 6), tz = z + (zi < 2 ? -1 : 1) * .0; e.set(((zi % 2) ? .35 : -.35) * (1), 0, 0); q.setFromEuler(e); mt.compose(new THREE.Vector3(x, H - .24, z), q, sc); sI.setMatrixAt(k, mt); lI.setMatrixAt(k, mt); spots.push(new THREE.Vector3(x, H - .24, z)); k++; } });
  world.add(sI); world.add(lI);
  // LEDs hexagonais (clusters de 3), emissivos, instanciados
  const hg = new THREE.RingGeometry(.27, .31, 6, 1); hg.rotateX(Math.PI / 2); hg.translate(0, -.03, 0);
  const hI = new THREE.InstancedMesh(hg, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.4, 1.9), toneMapped: false, side: THREE.DoubleSide }), 15 * 3); let h = 0;
  [-1.95, 0, 1.95].forEach(z => { for (let c = 0; c < 5; c++) { const cx = -X + 2.2 + c * ((L - 4.4) / 4); [[0, 0], [.6, .34], [.6, -.34]].map(([a, b]) => [a * .96, b * .96]).forEach(([dx, dz]) => { mt.makeTranslation(cx + dx - .3, H - .02, z + dz * (z === 0 ? 1 : 1)); hI.setMatrixAt(h++, mt); }); } });
  world.add(hI);
}
// luzes reais (poucas): spots quentes sobre a área de treino + fill dos LEDs
{
  const alvos = [[-3.5, 1.5], [-3.5, -2.4], [0, -2.4], [3.5, -2.4], [3.5, 0.3], [-1, 0.5]];
  alvos.forEach(([x, z]) => { const s = new THREE.SpotLight(0xfff4e6, 90, 9, .62, .6, 1.6); s.position.set(x, H - .3, z + .5); s.target.position.set(x, 0, z); world.add(s); world.add(s.target); });
  [[-3.6, 0], [0, 0], [3.6, 0]].forEach(([x, z]) => { const p = new THREE.PointLight(0xffd88a, 3.5, 8, 1.8); p.position.set(x, H - .3, z); world.add(p); });
}
// ---------- feixes volumétricos falsos (cones aditivos instanciados) ----------
const feixes = (() => {
  const geo = new THREE.ConeGeometry(.95, H - .25, 28, 1, true); geo.translate(0, -(H - .25) / 2, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { cor: { value: new THREE.Color(1., .86, .6) }, k: { value: .06 } },
    vertexShader: `varying vec3 vN, vV; varying float vH;
      void main(){
        #ifdef USE_INSTANCING
        mat4 im = instanceMatrix;
        #else
        mat4 im = mat4(1.);
        #endif
        vec4 mv = modelViewMatrix * im * vec4(position,1.); vN = normalize(normalMatrix * mat3(im) * normal); vV = normalize(-mv.xyz); vH = clamp(-position.y / ${(H - .25).toFixed(2)}, 0., 1.); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN, vV; varying float vH; uniform vec3 cor; uniform float k;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float a = f * (1.-vH) * (1.-vH*.4) * k; gl_FragColor = vec4(cor * a, a); }`,
  });
  const tgt = [[-3.5, 1.5], [-3.5, -2.4], [0, -2.4], [3.5, -2.4], [3.5, 0.3], [-1, 0.5], [-5.2, -.8], [1.8, 1.4]];
  const inst = new THREE.InstancedMesh(geo, mat, tgt.length), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  tgt.forEach(([x, z], i) => { e.set(0, 0, 0); q.setFromEuler(e); const s = .8 + (i % 3) * .2; mt.compose(new THREE.Vector3(x, H - .25, z - .25), q, new THREE.Vector3(s, 1, s)); inst.setMatrixAt(i, mt); });
  inst.frustumCulled = false; world.add(inst); return inst;
})();
// ---------- colunas amarelas ----------
[[-3.6, 2.7], [1.0, 2.7], [-1.2, -.4]].forEach(([x, z]) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, H, 16), new THREE.MeshStandardMaterial({ color: 0xe9b800, roughness: .4, metalness: .1 })); c.castShadow = c.receiveShadow = true; add(c, x, H / 2, z); });

// ---------- painel hexagonal com D luminoso, mirror, letreiro interno ----------
let espelho;
{
  const PW = 3.4, PH = 2.5, px = 0, py = 1.6;
  const logo = new THREE.TextureLoader().load('assets/simbolo.png'); logo.colorSpace = THREE.SRGBColorSpace; logo.anisotropy = 8;
  const lm = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), new THREE.MeshBasicMaterial({ map: logo, transparent: true, toneMapped: false, color: new THREE.Color(1.9, 1.7, 1.2) })); add(lm, px, py, -Z + .03);

}
// ar-condicionado split
[[X - .13, 2.85, -1.8, Math.PI / 2], [-X + .13, 2.85, 1.2, Math.PI / 2], [X - .13, 2.85, 2.0, Math.PI / 2]].forEach(([x, y, z, ry]) => { const m = box(1.0, .3, .22, new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: .5 }), x, y, z); m.rotation.y = ry; });

// ---------- fachada de vidro com portas de correr ----------
const folhas = [];
{
  const fr = (w, h, x, y, z) => box(w, h, .1, matPreto, x, y, z, false);
  // painel frontal: vidro esquerdo e direito + portas
  const vid = (w, x) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, HG), matVidro); m.position.set(x, HG / 2, Z + .02); world.add(m); return m; };
  vid(X - .9, -(X + .9) / 2); vid(X - .9, (X + .9) / 2);
  for (const s of [-1, 1]) { const f = new THREE.Group(); const gv = new THREE.Mesh(new THREE.PlaneGeometry(.9, HG - .08), matVidro); gv.position.set(0, HG / 2, 0); f.add(gv);
    [[.9, .07, 0, .035], [.9, .07, 0, HG - .04]].forEach(([w, h, x, y]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, .06), matPreto); b.position.set(x, y, 0); f.add(b); });
    [-.45, .45].forEach(x => { const b = new THREE.Mesh(new THREE.BoxGeometry(.06, HG, .06), matPreto); b.position.set(x, HG / 2, 0); f.add(b); });
    const pux = new THREE.Mesh(new THREE.BoxGeometry(.03, .9, .04), new THREE.MeshStandardMaterial({ color: 0xbfc3ca, metalness: 1, roughness: .2 })); pux.position.set(-s * .33, 1.05, .04); f.add(pux);
    f.position.set(s * .45, 0, Z + .05); f.userData = { x0: s * .45, s }; world.add(f); folhas.push(f); }
  // montantes e travessas
  const nm = 8; for (let i = 0; i <= nm; i++) { const x = -X + i * L / nm; if (Math.abs(x) < 1) continue; fr(.07, HG, x, HG / 2, Z + .03); }
  fr(L, .09, 0, HG, Z + .03); fr(L, .08, 0, .04, Z + .03); fr(.1, HG, -.92, HG / 2, Z + .03); fr(.1, HG, .92, HG / 2, Z + .03); fr(1.9, .1, 0, HG - .03, Z + .03);
  { const w = wz1 - wz0, vd = new THREE.Mesh(new THREE.PlaneGeometry(w, wy1 - wy0), matVidro); vd.rotation.y = Math.PI / 2; vd.position.set(X + .02, (wy0 + wy1) / 2, (wz0 + wz1) / 2); world.add(vd);
    [wz0, (wz0 + wz1) / 2, wz1].forEach(z => box(.08, wy1 - wy0 + .06, .06, matPreto, X, (wy0 + wy1) / 2, z, false)); box(.08, .06, w, matPreto, X, wy0, (wz0 + wz1) / 2, false); box(.08, .06, w, matPreto, X, wy1, (wz0 + wz1) / 2, false); }
  // vinil diagonal amarelo/branco na parte baixa do vidro
  const vin = M.vinil(); vin.wrapS = THREE.RepeatWrapping; vin.repeat.set(1.15, 1);
  const vm = new THREE.MeshStandardMaterial({ map: vin, transparent: true, roughness: .5, side: THREE.DoubleSide, emissive: 0x151100, emissiveMap: vin, polygonOffset: true, polygonOffsetFactor: -1 });
  [[-(X + .9) / 2, X - .9], [(X + .9) / 2, X - .9]].forEach(([x, w]) => plano(w, .85, vm, x, .5, Z + .035));
  
}
// ---------- letreiro 3D ----------
let LETREIRO;
async function letreiro(largura, x, y, z) {
  LETREIRO = await (await fetch('assets/letreiro.json')).json();
  const grp = new THREE.Group(), esc = largura / LETREIRO.aspecto;
  const mats = { amarelo: new THREE.MeshStandardMaterial({ color: 0xfec400, emissive: 0xffb300, emissiveIntensity: .55, roughness: .32, metalness: .2 }), branco: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: .45, roughness: .3, metalness: .1 }) };
  for (const cor of ['amarelo', 'branco']) for (const s of LETREIRO[cor]) {
    const sh = new THREE.Shape(s.o.map(p => new THREE.Vector2(p[0], p[1]))); s.h.forEach(h => sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1])))));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .08, bevelEnabled: true, bevelThickness: .007, bevelSize: .005, bevelSegments: 2, curveSegments: 2 }), mats[cor]); m.castShadow = true; grp.add(m);
  }
  grp.scale.set(esc, esc, esc * 1.2); grp.position.set(x - largura / 2, y - esc / 2, z); world.add(grp);
}

// ---------- equipamentos Kikos (modelos reais) ----------
const CLEAR = { dropped: [] };
function equipar() {
  const col = [];     // retângulos ocupados
  const poe = (tipo, x, z, rot) => { const o = criar(tipo); o.position.set(x, 0, z); o.rotation.y = rot * Math.PI / 180; o.traverse(c => { if (c.isMesh) { c.castShadow = c.receiveShadow = true; } }); world.add(o); return o; };
  const fila = (tipos, zFn, rot, x0, x1, gap = .22) => {
    let x = x0;
    for (const t of tipos) { const [w, p] = fp(t, rot); if (x + w > x1 + 1e-6) { CLEAR.dropped.push(t); continue; } poe(t, x + w / 2, zFn(p), rot); x += w + gap; }
  };
  const fundo = p => -Z + p / 2 + .12, frente = p => Z - 1.05 - p / 2;
  const colu = (lista, xf, z0, z1, rot, gap = .12) => { let z = z0; for (const t of lista) { const [w, p] = fp(t, rot); if (z + p > z1 + 1e-6) { CLEAR.dropped.push(t); continue; } poe(t, xf(w), z + p / 2, rot); z += p + gap; } };
  // parede esquerda (microcimento): musculação voltada para o salão
  colu(['crossang', 'puxadaalta', 'pulley', 'peit', 'legpress'], w => -X + .15 + w / 2, -Z + .25, Z - .3, -90, .1);
  // parede direita (janela): cardio voltado para a parede — bikes/elípticos ao fundo, 3 esteiras à frente
  colu(['eliptico', 'eliptico', 'bike', 'esteira', 'esteira', 'esteira'], w => X - .25 - w / 2, -Z + .3, Z - .3, 90, .08);
  { const sobra = CLEAR.dropped.splice(0); fila(sobra, fundo, 180, -X + 2.4, X - 2.5, .2); }
  // salão: banco supino com anilhas, bancos ajustáveis perto do vidro, rack de halteres no fundo
  poe('bancoSup', -3.7, -1.4, -90); poe('anilhas', -3.4, -2.35, 90);
  poe('banco', -1.0, 2.2, 0); poe('banco', 3.3, 2.0, 0);
  { const [w, p] = fp('rackHalt', 180); poe('rackHalt', 3.0, -Z + p / 2 + .1, 180); }
}
// ---------- poeira em suspensão ----------
const poeira = (() => {
  const n = 700, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), v = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * (L - .6); p[i * 3 + 1] = .3 + Math.random() * (H - .5); p[i * 3 + 2] = (Math.random() - .5) * (D - .6); v[i * 3] = (Math.random() - .5) * .03; v[i * 3 + 1] = (Math.random() - .5) * .015 + .004; v[i * 3 + 2] = (Math.random() - .5) * .03; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,240,210,1)'); gr.addColorStop(1, 'rgba(255,240,210,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .022, map: new THREE.CanvasTexture(c), transparent: true, opacity: .45, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false }));
  pts.userData.v = v; pts.frustumCulled = false; world.add(pts); return pts;
})();


// ================= EFEITOS DA ÁREA EXTERNA =================
const tempoU = { value: 0 };
scene.fog = new THREE.FogExp2(0xcfdde8, .0055);                       // névoa atmosférica: profundidade e luz volumétrica de distância
{
  // --- grama instanciada (3 mil tufos por região, balançando ao vento) ---
  const blade = new THREE.ConeGeometry(.018, .16, 3); blade.translate(0, .08, 0);
  const gm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85 });
  gm.onBeforeCompile = sh => { sh.uniforms.tempo = tempoU; sh.vertexShader = 'uniform float tempo;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec4 wp = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
    transformed.x += sin(tempo*1.7 + wp.x*.8 + wp.z*.6) * .07 * position.y * 3.;
    transformed.z += cos(tempo*1.3 + wp.x*.5) * .04 * position.y * 3.;`); };
  const zonas = [[-18, 18, Z + 3.2, Z + 12, 3500], [-18, -7, Z + 3.2, Z + 34, 1500], [7, 18, Z + 3.2, Z + 34, 1500], [-30, 30, -Z - 3, -Z - 14, 2000]];
  const tot = zonas.reduce((a, z) => a + z[4], 0), gi = new THREE.InstancedMesh(blade, gm, tot), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(); let i = 0;
  for (const [x0, x1, z0, z1, n] of zonas) for (let k = 0; k < n; k++) {
    const x = x0 + Math.random() * (x1 - x0), z = z0 + Math.random() * (z1 - z0);
    if (z > Z + 3 && z < Z + 8 && Math.abs(x) < 2.2) { k--; continue; }                       // não cobrir o caminho
    e.set((Math.random() - .5) * .3, Math.random() * 6.28, (Math.random() - .5) * .3); q.setFromEuler(e); const s = .55 + Math.random() * .5;
    mt.compose(new THREE.Vector3(x, -.04, z), q, new THREE.Vector3(s, s * (.8 + Math.random() * .8), s)); gi.setMatrixAt(i, mt); gi.setColorAt(i, c.setHSL(.24 + Math.random() * .06, .5, .22 + Math.random() * .16)); i++;
  }
  gi.count = i; gi.receiveShadow = true; world.add(gi);
  // --- cercas-vivas (arbustos instanciados) ao longo da calçada ---
  const bush = new THREE.IcosahedronGeometry(.42, 2), bm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 });
  const bi = new THREE.InstancedMesh(bush, bm, 34); let b = 0;
  for (let k = 0; k < 34; k++) { const side = k < 17 ? -1 : 1, x = side * (2.4 + (k % 17) * .72); if (Math.abs(x) > X + 3) continue; mt.compose(new THREE.Vector3(x, .28, Z + 2.85), q.identity(), new THREE.Vector3(1 + Math.random() * .3, .7 + Math.random() * .4, 1)); bi.setMatrixAt(b, mt); bi.setColorAt(b, c.setHSL(.29 + Math.random() * .04, .6, .06 + Math.random() * .04)); b++; }
  bi.count = b; bi.castShadow = bi.receiveShadow = true; world.add(bi);
  // --- postes de luz (instanciados), cabeça emissiva ---
  const poste = new THREE.CylinderGeometry(.04, .05, 3.6, 8); poste.translate(0, 1.8, 0);
  const cab = new THREE.SphereGeometry(.16, 12, 8); cab.translate(0, 3.7, 0);
  const pts = []; for (let k = 0; k < 8; k++) { const t = k / 7; pts.push([-1 + 3.2 * Math.sin(t * 3) + (k % 2 ? 2.4 : -2.4) * 0, Z + 3 + t * 22]); }
  const caminhoPts = [[-3.4, Z + 3.5], [3.4, Z + 3.5], [-4.6, Z + 12], [3.6, Z + 15], [-3.0, Z + 24], [5.6, Z + 25]];
  const pI = new THREE.InstancedMesh(poste, new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: .5, metalness: .7 }), caminhoPts.length), hI = new THREE.InstancedMesh(cab, new THREE.MeshStandardMaterial({ color: 0xfff1c9, emissive: 0xffd58a, emissiveIntensity: 3 }), caminhoPts.length);
  caminhoPts.forEach(([x, z], k) => { mt.makeTranslation(x, 0, z); pI.setMatrixAt(k, mt); hI.setMatrixAt(k, mt); }); pI.castShadow = true; world.add(pI); world.add(hI);
  // --- balizas de LED no caminho e fita de LED sob o letreiro ---
  const bal = new THREE.CylinderGeometry(.045, .045, .22, 8), bl = new THREE.InstancedMesh(bal, new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xffc860, emissiveIntensity: 3.5 }), 40);
  for (let k = 0; k < 20; k++) { const t = k / 20, p = curvaExt.getPoint(t * .55), tg = curvaExt.getTangent(t * .55); for (const sd of [-1, 1]) { mt.makeTranslation(p.x - tg.z * 1.75 * sd, .12, p.z + tg.x * 1.75 * sd); bl.setMatrixAt(k * 2 + (sd > 0 ? 1 : 0), mt); } }
  world.add(bl);
  const fita = new THREE.Mesh(new THREE.BoxGeometry(L - .4, .035, .035), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.1), toneMapped: false })); fita.position.set(0, HG + .1, Z + .3); world.add(fita);
  // --- poças com reflexo planar do prédio e do céu ---
  [[-2.6, Z + 2.0, 1.6], [3.4, Z + 1.7, 1.1], [1.2, Z + 6.8, .9], [-3.8, Z + 11.5, 1.2]].forEach(([x, z, r]) => {
    const p = new Reflector(new THREE.CircleGeometry(r, 36), { textureWidth: 512, textureHeight: 512, color: 0x8a9aa4, clipBias: .003 }); p.rotation.x = -Math.PI / 2; p.scale.set(1.5, 1, 1); p.position.set(x, .026, z); world.add(p); });
  // --- feixes de sol (fake volumétrico) entre as árvores ---
  const lg = new THREE.ConeGeometry(1.3, 20, 24, 1, true); lg.translate(0, -10, 0);
  const lm = feixes.material.clone(); lm.uniforms = { cor: { value: new THREE.Color(1, .9, .65) }, k: { value: .035 } }; lm.vertexShader = lm.vertexShader.replace(/\(H - \.25\)|\d+\.\d+;/, m => m); 
  lm.vertexShader = lm.vertexShader.replace(/vH = clamp\(-position\.y \/ [\d.]+, 0\., 1\.\)/, 'vH = clamp(-position.y / 20., 0., 1.)');
  const sd = sol.position.clone().normalize(), li = new THREE.InstancedMesh(lg, lm, 7); li.frustumCulled = false;
  const qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), sd.clone().negate());
  [[-11, Z + 9], [-7, Z + 16], [8, Z + 13], [13, Z + 20], [-14, Z + 22], [4, Z + 24], [-4, Z + 30]].forEach(([x, z], k) => { mt.compose(new THREE.Vector3(x + sd.x * 20, 20 * sd.y, z + sd.z * 20), qq, new THREE.Vector3(1 + (k % 3) * .4, 1, 1 + (k % 3) * .4)); li.setMatrixAt(k, mt); }); world.add(li);
  // --- partículas externas: pólen e folhinhas à luz do sol ---
  const n = 900, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), vv = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { p[k * 3] = (Math.random() - .5) * 34; p[k * 3 + 1] = .3 + Math.random() * 7; p[k * 3 + 2] = Z + 1 + Math.random() * 30; vv[k * 3] = .3 + Math.random() * .4; vv[k * 3 + 1] = (Math.random() - .5) * .1; vv[k * 3 + 2] = (Math.random() - .5) * .2; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const cv2 = document.createElement('canvas'); cv2.width = cv2.height = 32; const x2 = cv2.getContext('2d'), gr = x2.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(1, 'rgba(255,250,220,0)'); x2.fillStyle = gr; x2.fillRect(0, 0, 32, 32);
  const po = new THREE.Points(g, new THREE.PointsMaterial({ size: .06, map: new THREE.CanvasTexture(cv2), transparent: true, opacity: .75, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); po.frustumCulled = false; po.userData.v = vv; world.add(po); polen = po;
}

// ---------- navegação ----------
const st = { pos: new THREE.Vector3(-6, 1.7, Z + 17), yaw: -.2, pitch: -.03, cinema: false, tween: 0 };
const hojeLook = () => { camera.position.copy(st.pos); camera.rotation.set(st.pitch, st.yaw, 0, 'YXZ'); };
const dentro = () => st.pos.z < Z - .15 && Math.abs(st.pos.x) < X;
function clampP(p, de) {
  const mx = X - .55, mz = Z - .55;
  const cruzando = (de.z > Z - .2) !== (p.z > Z - .2) || (p.z > Z - .5 && p.z < Z + .5 && Math.abs(p.x) < 1.2);
  if (p.z < Z + .45 && p.z > Z - .45 && Math.abs(p.x) > .75 && Math.abs(de.x) <= X) p.z = de.z;          // parede de vidro
  if (p.z <= Z - .45) { p.x = THREE.MathUtils.clamp(p.x, -mx, mx); p.z = Math.max(p.z, -mz); }
  else if (p.z > Z + .45) { p.z = Math.max(p.z, Z + .9); p.z = Math.min(p.z, Z + 60); p.x = THREE.MathUtils.clamp(p.x, -40, 40); if (p.z < Z + 1.2 && Math.abs(p.x) > X + 3) p.x = THREE.MathUtils.clamp(p.x, -X - 3, X + 3); }
  p.y = 1.7;
}
let tweenId = 0;
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const aguarde = ms => new Promise(r => setTimeout(r, ms));
function irPara(x, z, dur = 1.6, ylook = null) {
  const id = ++tweenId, a = st.pos.clone(), b = new THREE.Vector3(x, 1.7, z), t0 = performance.now();
  return new Promise(res => { const f = () => { if (id !== tweenId) return res(); const k = Math.min(1, (performance.now() - t0) / (dur * 1000)); st.pos.lerpVectors(a, b, ease(k)); if (k < 1) requestAnimationFrame(f); else res(); }; f(); });
}
async function olharPara(yaw, pitch, dur = 1.2) { const y0 = st.yaw, p0 = st.pitch, t0 = performance.now(); let dy = ((yaw - y0 + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return new Promise(res => { const f = () => { const k = Math.min(1, (performance.now() - t0) / (dur * 1000)), e = ease(k); st.yaw = y0 + dy * e; st.pitch = p0 + (pitch - p0) * e; if (k < 1) requestAnimationFrame(f); else res(); }; f(); }); }
async function entrar() { st.cinema = false; await irPara(0, Z + 3.2, 2.2); await olharPara(Math.PI, -.03, .6); await irPara(0, Z - .2, 1.6); await irPara(0, Z - 2.4, 1.4); $('btn-porta').textContent = 'Sair da academia'; }
async function sair() { st.cinema = false; await olharPara(0, -.02, .6); await irPara(0, Z + .9, 1.6); await irPara(0, Z + 7, 2.2); $('btn-porta').textContent = 'Entrar na academia'; }
async function fachada() { st.cinema = false; await olharPara(-.2, -.03, .5); await irPara(-6, Z + 17, 2.4); }
$('btn-porta').onclick = () => dentro() ? sair() : entrar();
$('btn-fachada').onclick = fachada;
$('btn-fx').onclick = alternaFx;
function alternaFx() { fx.ativo = !fx.ativo; $('btn-fx').textContent = 'Gráficos: ' + (fx.ativo ? 'Cinema' : 'Leve'); $('btn-fx').classList.toggle('ativo', fx.ativo); }

// ---------- tour cinematográfico (câmera em spline) ----------
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const CAM = {
  pos: [V3(-6, 1.9, Z + 17), V3(-3.5, 1.8, Z + 10), V3(-.8, 1.7, Z + 5.5), V3(0, 1.62, Z + .6), V3(0, 1.62, 2.6), V3(-1.6, 1.62, .9), V3(-3.2, 1.6, 1.2), V3(-4.6, 1.55, -.3), V3(-2.5, 1.6, -1.5), V3(.8, 1.6, -.8), V3(3.3, 1.6, .9), V3(4.8, 1.65, 1.6)],
  look: [V3(0, 2.8, Z), V3(0, 3, Z), V3(0, 3.1, Z), V3(0, 1.6, 0), V3(-2, 1.4, -3), V3(-3.4, 1.2, 3), V3(-5, 1.1, 3.1), V3(-3.8, 1.1, -3.6), V3(0, 1.4, -3.9), V3(3.2, 1.2, -3.2), V3(4.6, 1.2, -3.4), V3(-1, 1.6, -1)],
};
let cinemaT0 = 0; const CIN_DUR = 70;
function iniciarCinema() {
  if (st.cinema) { st.cinema = false; document.body.classList.remove('cinema'); return; }
  st.cinema = true; cinemaT0 = performance.now(); document.body.classList.add('cinema');
}
$('btn-cinema').onclick = iniciarCinema;
const cPos = () => new THREE.CatmullRomCurve3(CAM.pos, false, 'centripetal'), cLook = () => new THREE.CatmullRomCurve3(CAM.look, false, 'centripetal');
let curvaPos, curvaLook; const tmpL = new THREE.Vector3();
function passoCinema() {
  curvaPos ||= cPos(); curvaLook ||= cLook();
  const k = Math.min(1, (performance.now() - cinemaT0) / (CIN_DUR * 1000)), e = k * k * (3 - 2 * k) * .35 + k * .65;
  curvaPos.getPoint(e, st.pos); curvaLook.getPoint(e, tmpL);
  const d = tmpL.clone().sub(st.pos); st.yaw = Math.atan2(-d.x, -d.z); st.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  if (k >= 1) { st.cinema = false; document.body.classList.remove('cinema'); }
}

// ---------- entrada do usuário ----------
const teclas = {};
addEventListener('keydown', e => { teclas[e.code] = true; if (e.code === 'KeyC') iniciarCinema(); if (e.code === 'KeyG') alternaFx(); if (st.cinema && e.code === 'Escape') { st.cinema = false; document.body.classList.remove('cinema'); } });
addEventListener('keyup', e => teclas[e.code] = false);
const el = renderer.domElement; let down = null, arrastou = false;
const travado = () => document.pointerLockElement === el;
el.addEventListener('pointerdown', e => { if (st.cinema) { st.cinema = false; document.body.classList.remove('cinema'); } down = { x: e.clientX, y: e.clientY }; arrastou = false; tweenId++; });
el.addEventListener('pointermove', e => {
  if (travado()) { st.yaw -= e.movementX * .0022; st.pitch = THREE.MathUtils.clamp(st.pitch - e.movementY * .0022, -1.35, 1.35); return; }
  if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.abs(dx) + Math.abs(dy) > 3) arrastou = true; st.yaw -= dx * .0042; st.pitch = THREE.MathUtils.clamp(st.pitch - dy * .0042, -1.3, 1.3); down = { x: e.clientX, y: e.clientY }; });
el.addEventListener('pointerup', e => { if (down && !arrastou && !travado() && !renderer.xr.isPresenting) el.requestPointerLock && el.requestPointerLock(); down = null; });   // clique = modo jogo (mouse preso, estilo FPS); ESC solta
document.addEventListener('pointerlockchange', () => document.body.classList.toggle('fps', travado()));
async function caminhar(x, z) {
  const p = new THREE.Vector3(x, 1.7, z), de = st.pos.clone(); const cruza = dentro() !== (z < Z - .15);
  if (cruza) { if (dentro()) { await irPara(0, Z - .6, 1); await irPara(0, Z + 1, 1.2); } else { await irPara(0, Z + 2.2, 1.2); await irPara(0, Z - .2, 1.2); } }
  clampP(p, st.pos); await irPara(p.x, p.z, Math.max(.7, Math.min(2.8, st.pos.distanceTo(p) / 3.2)));
}
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); fx.resize(innerWidth, innerHeight); });

// ---------- loop ----------
const clock = new THREE.Clock(); const vel = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .1), t = clock.elapsedTime;
  if (st.cinema) passoCinema();
  else if (!renderer.xr.isPresenting) {
    const f = (teclas.KeyW || teclas.ArrowUp ? 1 : 0) - (teclas.KeyS || teclas.ArrowDown ? 1 : 0), s = (teclas.KeyD ? 1 : 0) - (teclas.KeyA ? 1 : 0);
    if (f || s) { tweenId++; const sp = (teclas.ShiftLeft ? 4.2 : 2.2) * dt; const fw = V3(-Math.sin(st.yaw), 0, -Math.cos(st.yaw)), rt = V3(Math.cos(st.yaw), 0, -Math.sin(st.yaw)); const n = st.pos.clone().addScaledVector(fw, f * sp).addScaledVector(rt, s * sp); clampP(n, st.pos); st.pos.copy(n); }
    if (teclas.ArrowLeft) st.yaw += dt * 1.6; if (teclas.ArrowRight) st.yaw -= dt * 1.6;
  }
  if (!renderer.xr.isPresenting) hojeLook();
  // portas de correr abrem por proximidade
  const dPorta = Math.hypot(st.pos.x, st.pos.z - Z), alvo = dPorta < 3.4 ? 1 : 0;
  folhas.forEach(f => { f.userData.k = (f.userData.k || 0) + (alvo - (f.userData.k || 0)) * Math.min(1, dt * 3.2); f.position.x = f.userData.x0 + f.userData.s * .88 * f.userData.k * (f.userData.s > 0 ? 1 : 1); f.position.z = Z + .05 + (f.userData.s > 0 ? .04 : 0); });
  // poeira
  const pa = poeira.geometry.attributes.position, v = poeira.userData.v;
  for (let i = 0; i < pa.count; i++) { let x = pa.getX(i) + v[i * 3] * dt * 4, y = pa.getY(i) + v[i * 3 + 1] * dt * 4 + Math.sin(t * .5 + i) * .0007, z = pa.getZ(i) + v[i * 3 + 2] * dt * 4; if (x > L / 2 - .3 || x < -L / 2 + .3) v[i * 3] *= -1; if (z > D / 2 - .3 || z < -D / 2 + .3) v[i * 3 + 2] *= -1; if (y > H - .1) y = .3; if (y < .2) y = H - .3; pa.setXYZ(i, x, y, z); }
  pa.needsUpdate = true;
  tempoU.value = t;
  { const pa2 = polen.geometry.attributes.position, v2 = polen.userData.v; for (let i = 0; i < pa2.count; i++) { let x = pa2.getX(i) + v2[i * 3] * dt, y = pa2.getY(i) + v2[i * 3 + 1] * dt + Math.sin(t + i) * .002, z = pa2.getZ(i) + v2[i * 3 + 2] * dt; if (x > 17) x = -17; if (y > 7.5 || y < .2) y = 1 + Math.random() * 5; pa2.setXYZ(i, x, y, z); } pa2.needsUpdate = true; }
  // cintilar leve dos feixes
  feixes.material.uniforms.k.value = .055 + Math.sin(t * .8) * .004;
  // dentro/fora: sol e enchimento
  const interno = dentro(); fill.intensity += ((interno ? .55 : .05) - fill.intensity) * Math.min(1, dt * 2);
  ceu.position.copy(camera.position);
  if (renderer.xr.isPresenting || !fx.ativo) renderer.render(scene, camera); else fx.render(dt);
});

// ---------- init ----------
(async () => {
  try {
    await preload(); equipar(); await letreiro(5.4, 0, (HG + HE) / 2 - .02, Z + .26);
    hojeLook(); $('carregando').classList.add('oculto'); window.__pronto = true;
  } catch (e) { console.error(e); $('carregando-txt').textContent = 'Erro ao carregar: ' + e.message; }
})();
window.__debug = { st, entrar, sair, fachada, irPara, olharPara, iniciarCinema, CLEAR, camera, scene, setCinema: k => { st.cinema = true; cinemaT0 = performance.now() - k * CIN_DUR * 1000; }, parar: () => renderer.setAnimationLoop(null), renderUm: () => { fx.ativo ? fx.render(.016) : renderer.render(scene, camera); } };
