import * as THREE from 'three';
import { MOVEL, joy, fovPara, aoRedimensionar, iniciarToque } from './toque.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { preload, criar } from './equip.js';
import { ORDEM, SPEC, medidas, zonasTexto, ZONA_ORDEM, layout, ancoras, AVISOS } from './combos.js';

const AMARELO = 0xfed205, H = 3.5, FONT = 'Roboto, Arial, sans-serif';
const $ = id => document.getElementById(id);

// ---------- renderer / cena ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, MOVEL ? 1.75 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);
const vrBtn = VRButton.createButton(renderer); navigator.xr?.isSessionSupported?.('immersive-vr').then(ok => ok && document.body.appendChild(vrBtn)).catch(() => {});   // o botão só aparece quando há óculos

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9cc8f0);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const camera = new THREE.PerspectiveCamera(fovPara(70, innerWidth / innerHeight), innerWidth / innerHeight, 0.05, 220);
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
camera.position.set(0, 1.65, 0);

// ---------- tween ----------
const tweens = [];
const ease = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
const tween = (dur, fn) => new Promise(res => tweens.push({ t: 0, dur, fn, res }));
function stepTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const w = tweens[i]; w.t += dt; const k = Math.min(1, w.t / w.dur); w.fn(ease(k));
    if (k >= 1) { tweens.splice(i, 1); w.res(); }
  }
}

// ---------- fade (piscada / transição) ----------
const fadeMat = new THREE.MeshBasicMaterial({ color: 0, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
const fadeMesh = new THREE.Mesh(new THREE.SphereGeometry(.4, 16, 12), fadeMat);
fadeMesh.renderOrder = 999; fadeMesh.visible = false; camera.add(fadeMesh);
let fadeVal = 0;
function fade(to, dur) {
  const from = fadeVal; fadeMesh.visible = true;
  return tween(dur, k => { fadeVal = from + (to - from) * k; fadeMat.opacity = fadeVal; }).then(() => { fadeMesh.visible = fadeVal > .001; });
}

// ---------- texturas ----------
const texLoader = new THREE.TextureLoader();
const load = url => new Promise(r => texLoader.load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; r(t); }));
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function hexDraw(bg, line, lw = 3) {
  return (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = line; g.lineWidth = lw;
    const r = w / 8, hh = r * Math.sqrt(3);
    for (let y = -1; y < h / (hh / 2) + 2; y++) for (let x = -1; x < 5; x++) {
      const cx = x * r * 3 + ((y & 1) ? r * 1.5 : 0), cy = y * hh / 2; g.beginPath();
      for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
      g.closePath(); g.stroke();
    }
  };
}
const texPiso = canvasTex(256, 256, hexDraw('#0e0e0f', '#2c2c2e'));
const texParede = canvasTex(256, 256, hexDraw('#101011', '#232326', 2));
const texGlow = canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(254,210,5,.9)'); gr.addColorStop(.4, 'rgba(254,210,5,.25)'); gr.addColorStop(1, 'rgba(254,210,5,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
const texNoite = canvasTex(1024, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#06101f'); gr.addColorStop(.7, '#1d3550'); gr.addColorStop(1, '#3a5774'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#0a0f16'; for (let x = 0; x < w; x += 46) { const bh = 40 + (x * 37 % 90); g.fillRect(x, h - bh, 40, bh); }
  g.fillStyle = 'rgba(254,210,5,.55)'; for (let i = 0; i < 160; i++) g.fillRect((i * 97) % w, h - 10 - (i * 53) % 110, 3, 4);
});
texNoite.wrapS = texNoite.wrapT = THREE.ClampToEdgeWrapping; texNoite.colorSpace = THREE.SRGBColorSpace;
const ruido = (g, w, h, n, cor, a, tam = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = cor.replace('A', (Math.random() * a).toFixed(2)); g.fillRect(Math.random() * w, Math.random() * h, tam, tam); } };
const texRipado = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#0b0c0d'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 64) { g.fillStyle = '#141517'; g.fillRect(x + 6, 0, 46, h); g.fillStyle = '#2b2d31'; g.fillRect(x + 6, 0, 3, h); g.fillStyle = '#050505'; g.fillRect(x + 52, 0, 6, h); }
});
const texGrama = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#4f7a2c'; g.fillRect(0, 0, w, h); ruido(g, w, h, 5000, 'rgba(30,70,15,A)', .6, 3); ruido(g, w, h, 3000, 'rgba(140,170,70,A)', .5, 2); });
const texConcreto = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#b8b8b0'; g.fillRect(0, 0, w, h); ruido(g, w, h, 4000, 'rgba(90,90,85,A)', .35, 2); g.strokeStyle = '#8d8d86'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); });
const texPredio = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#bdb6a8'; g.fillRect(0, 0, w, h); ruido(g, w, h, 6000, 'rgba(120,110,95,A)', .3, 2);
  for (let y = 24; y < h - 40; y += 96) for (let x = 24; x < w - 40; x += 80) { g.fillStyle = '#f2f2f0'; g.fillRect(x - 4, y - 4, 58, 70); g.fillStyle = '#3d5568'; g.fillRect(x, y, 50, 62); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, y, 18, 62); }
});
const texCeu = canvasTex(8, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2f78d0'); gr.addColorStop(.5, '#6fb0ee'); gr.addColorStop(.52, '#cfe6fb'); gr.addColorStop(1, '#cfe6fb'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
texCeu.wrapS = texCeu.wrapT = THREE.ClampToEdgeWrapping;
let texSimbolo, texLogo, imgLogo, LETREIRO;

// ---------- painéis 3D (canvas) ----------
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function wrap(g, text, x, y, maxW, lh) {
  const words = text.split(' '); let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y); y += lh; line = w; } else line = t; }
  if (line) { g.fillText(line, x, y); y += lh; } return y;
}
function makePanel(wm, hm, pw, ph, draw) {
  const c = document.createElement('canvas'); c.width = pw; c.height = ph; const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wm, hm), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, side: THREE.DoubleSide }));
  mesh.userData = { pw, ph, buttons: [], redraw() { g.clearRect(0, 0, pw, ph); mesh.userData.buttons = []; draw(g, mesh.userData.buttons, pw, ph); tex.needsUpdate = true; } };
  return mesh;
}
function button(g, btns, x, y, w, h, label, onClick, { fill = '#1c1c1c', color = '#fff', size = 34, stroke } = {}) {
  rr(g, x, y, w, h, 14); g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = 3; g.strokeStyle = stroke; g.stroke(); }
  g.fillStyle = color; g.font = `700 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + w / 2, y + h / 2 + 2);
  btns.push({ x, y, w, h, onClick });
}

// ---------- estado ----------
let S = { id: null, world: null, hot: {}, zonas: [], banner: null, portas: null, portaK: 0 };
let busy = false, tourIdx = -1;
const hitTargets = [];       // esferas clicáveis dos pontos
const teleportaveis = [];

// ---------- cartão de informação ----------
const cardState = { key: null };
const card = makePanel(1.5, .95, 1280, 810, (g, btns, pw, ph) => {
  const tx = zonasTexto(S.id)[cardState.key]; if (!tx) return;
  const n = S.zonas.indexOf(cardState.key) + 1;
  rr(g, 8, 8, pw - 16, ph - 16, 36); g.fillStyle = 'rgba(8,8,8,.94)'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#fed205'; g.stroke();
  g.fillStyle = '#fed205'; g.font = `700 30px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillText(`COMBO ${SPEC[S.id].nome}  ·  PONTO ${n} DE ${S.zonas.length}`, 64, 92);
  g.fillStyle = '#fff'; g.font = `800 62px ${FONT}`; wrap(g, tx.titulo, 64, 180, pw - 128, 70);
  g.fillStyle = '#d8d8d8'; g.font = `400 38px ${FONT}`; wrap(g, tx.corpo, 64, 270, pw - 128, 54);
  button(g, btns, pw - 300, 40, 240, 64, 'FECHAR ✕', closeCard, { size: 28, fill: '#2a2a2a' });
  button(g, btns, 64, ph - 130, 300, 78, '◀ ANTERIOR', () => stepTour(-1), { size: 32 });
  button(g, btns, pw - 424, ph - 130, 360, 78, 'PRÓXIMA ▶', () => stepTour(1), { size: 34, fill: '#fed205', color: '#000' });
});
card.visible = false; scene.add(card);
function openCard(key) {
  cardState.key = key; card.userData.redraw(); card.visible = true;
  const head = new THREE.Vector3(); camera.getWorldPosition(head);
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
  card.position.copy(head).addScaledVector(dir, 1.7); card.position.y = Math.max(1.5, head.y - .05);
  card.lookAt(head.x, card.position.y, head.z);
}
function closeCard() { card.visible = false; tourIdx = -1; }
function stepTour(d) {
  if (!S.zonas.length) return;
  tourIdx = tourIdx < 0 ? (d > 0 ? 0 : S.zonas.length - 1) : (tourIdx + d + S.zonas.length) % S.zonas.length;
  irPara(S.zonas[tourIdx]);
}
async function irPara(key) {
  if (moving) return;
  const h = S.hot[key]; card.visible = false;
  await moverPara(h.stand, h.pos);
  tourIdx = S.zonas.indexOf(key); openCard(key);
}

// ---------- menu de pulso (VR) ----------
const wrist = makePanel(.26, .41, 520, 820, (g, btns, pw, ph) => {
  rr(g, 4, 4, pw - 8, ph - 8, 30); g.fillStyle = 'rgba(8,8,8,.93)'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#fed205'; g.stroke();
  if (imgLogo) g.drawImage(imgLogo, 40, 30, pw - 80, (pw - 80) * imgLogo.height / imgLogo.width);
  g.fillStyle = '#fed205'; g.font = `700 28px ${FONT}`; g.textAlign = 'center'; g.fillText('ESCOLHA O COMBO', pw / 2, 175);
  ORDEM.forEach((id, i) => button(g, btns, 40, 200 + i * 82, pw - 80, 70, SPEC[id].nome, () => setCombo(id),
    id === S.id ? { fill: '#fed205', color: '#000', size: 36 } : { size: 36 }));
  button(g, btns, 40, 625, pw - 80, 70, '▶ TOUR GUIADO', () => stepTour(1), { fill: '#fed205', color: '#000', size: 30 });
  button(g, btns, 40, 710, pw - 80, 70, 'ENTRAR / SAIR', alternarPorta, { size: 30, stroke: '#fed205' });
});
wrist.visible = false; wrist.position.set(0, .12, .02); wrist.rotation.x = -.9;

// ---------- controles VR ----------
const raycaster = new THREE.Raycaster();
const marcador = new THREE.Mesh(new THREE.RingGeometry(.15, .2, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: AMARELO }));
marcador.visible = false; scene.add(marcador);
const factory = new XRControllerModelFactory();
const controles = [0, 1].map(i => {
  const c = renderer.xr.getController(i);
  c.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -6)]), new THREE.LineBasicMaterial({ color: AMARELO })));
  c.addEventListener('connected', e => { c.userData.hand = e.data.handedness; anexarMenu(); });
  c.addEventListener('selectstart', () => { c.userData.mira = true; });
  c.addEventListener('selectend', () => {
    c.userData.mira = false;
    const m = new THREE.Matrix4().identity().extractRotation(c.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(c.matrixWorld); raycaster.ray.direction.set(0, 0, -1).applyMatrix4(m);
    if (!interagir()) { if (marcador.visible) teleportar(marcador.position); }
    marcador.visible = false;
  });
  rig.add(c);
  try { const grip = renderer.xr.getControllerGrip(i); grip.add(factory.createControllerModel(grip)); rig.add(grip); } catch (e) { /* sem modelo */ }
  return c;
});
function anexarMenu() {
  const alvo = controles.find(c => c.userData.hand === 'left') || controles[0];
  controles.forEach(c => { if (c !== alvo) c.remove(wrist); }); alvo.add(wrist);
}
function atualizarMira() {
  marcador.visible = false;
  for (const c of controles) {
    if (!c.userData.mira) continue;
    const m = new THREE.Matrix4().identity().extractRotation(c.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(c.matrixWorld); raycaster.ray.direction.set(0, 0, -1).applyMatrix4(m);
    const ui = [card, wrist].filter(p => p.visible);
    if (raycaster.intersectObjects([...ui, ...hitTargets])[0]) continue;
    const hit = raycaster.intersectObjects(teleportaveis)[0];
    if (hit) { marcador.position.copy(hit.point).setY(.01); marcador.visible = true; }
  }
}
// retorna true se o raio acertou uma interface/ponto
function interagir() {
  const ui = [card, wrist].filter(p => p.visible);
  const hit = raycaster.intersectObjects([...ui, ...hitTargets])[0]; if (!hit) return false;
  const o = hit.object;
  if (o.userData.zona) { stepToKey(o.userData.zona); return true; }
  if (o.userData.acao) { (o.userData.acao === 'entrar' ? entrar : sair)(); return true; }
  const u = o.userData, px = hit.uv.x * u.pw, py = (1 - hit.uv.y) * u.ph;
  const b = u.buttons.find(b => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h); if (b) b.onClick();
  return true;
}
function stepToKey(k) { tourIdx = S.zonas.indexOf(k); irPara(k); }

renderer.xr.addEventListener('sessionstart', () => { $('hud').classList.add('oculto'); wrist.visible = true; rig.position.y = 0; wrist.userData.redraw(); });
renderer.xr.addEventListener('sessionend', () => { $('hud').classList.remove('oculto'); wrist.visible = false; camera.position.set(0, 1.65, 0); });

// ---------- movimento ----------
let yaw = 0, pitch = 0, moving = false;
const dentro = p => p.z < SPEC[S.id].D / 2;
const clampP = (x, z, pz) => {
  const { L, D } = SPEC[S.id], zi = D / 2 - .4, zo = D / 2 + .5;
  if (z > zi && z < zo) { if (Math.abs(x) > .8) z = (pz ?? z) < D / 2 ? zi : zo; else return [x, z]; }
  if (z <= zi) return [Math.max(-L / 2 + .5, Math.min(L / 2 - .5, x)), Math.max(-D / 2 + .5, z)];
  return [Math.max(-L / 2 - 12, Math.min(L / 2 + 12, x)), Math.min(D / 2 + 18, z)];
};
const trecho = (b, yaw1, pitch1, dur) => { const a = rig.position.clone(), y0 = yaw, p0 = pitch; let d = yaw1 - y0; d = Math.atan2(Math.sin(d), Math.cos(d));
  return tween(dur, k => { rig.position.set(a.x + (b.x - a.x) * k, 0, a.z + (b.z - a.z) * k); yaw = y0 + d * k; pitch = p0 + (pitch1 - p0) * k; }); };
async function moverPara(destino, olhar) {
  if (moving) return; moving = true;
  const { D } = SPEC[S.id], [x, z] = clampP(destino.x, destino.z, destino.z), cruza = dentro(rig.position) !== (z < D / 2);
  if (renderer.xr.isPresenting) {
    await fade(1, .18); rig.position.set(x, 0, z); await fade(0, .3);
  } else {
    const face = p => olhar ? Math.atan2(-(olhar.x - p.x), -(olhar.z - p.z)) : yaw;
    if (cruza) {
      const entrando = z < D / 2, f = entrando ? 0 : Math.PI;
      await trecho(new THREE.Vector3(0, 0, entrando ? D / 2 + 1.3 : D / 2 - 1.3), f, 0, .9 + .12 * rig.position.distanceTo(new THREE.Vector3(0, 0, entrando ? D / 2 + 1.3 : D / 2 - 1.3)));
      await trecho(new THREE.Vector3(0, 0, entrando ? D / 2 - 1.3 : D / 2 + 1.3), f, 0, 1.4);
    }
    const p = new THREE.Vector3(x, 0, z);
    await trecho(p, olhar ? face(p) : yaw, olhar ? -.02 : pitch, olhar || cruza ? 1.5 : .7);
  }
  moving = false;
}
const entrar = () => { const { D } = SPEC[S.id]; return D < 5 ? moverPara({ x: 0, z: D / 2 - .9 }, new THREE.Vector3(-3.5, 1.4, -D * .25)) : moverPara({ x: 0, z: D / 2 - 3.2 }, new THREE.Vector3(0, 1.6, -D / 2)); };
const sair = () => moverPara({ x: 0, z: SPEC[S.id].D / 2 + 6 }, new THREE.Vector3(0, 2, SPEC[S.id].D / 2 - 5));
const alternarPorta = () => dentro(rig.position) ? sair() : entrar();
const teleportar = p => moverPara(p);

// ---------- mundo ----------
const plane = (g, w, h, mat, x, y, z, ry = 0, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); g.add(m); return m; };
const boxm = (g, w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); return m; };
const glowSprite = (g, size, x, y, z, op = .5) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(size, size, 1); s.position.set(x, y, z); g.add(s); return s; };
function simbolo(g, h, x, y, z, ry, cor = 0xffffff) {
  const w = h * texSimbolo.image.width / texSimbolo.image.height;
  plane(g, w, h, new THREE.MeshBasicMaterial({ map: texSimbolo, color: cor, transparent: true, toneMapped: false }), x, y, z, ry);
}
function rotulo(txt) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  rr(g, 6, 14, 500, 100, 50); g.fillStyle = 'rgba(0,0,0,.78)'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fed205'; g.stroke();
  g.fillStyle = '#fff'; g.font = `700 52px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 256, 66);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, toneMapped: false })); s.scale.set(.8, .2, 1); return s;
}
const ROTULO = { estrutura: 'ESTRUTURA', cardio: 'CARDIO', forca: 'FORÇA', livres: 'PESOS LIVRES', acess: 'ACESSÓRIOS', app: 'APP E MANUTENÇÃO' };

const matPreto = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: .85 });
const matAmarelo = new THREE.MeshStandardMaterial({ color: AMARELO, roughness: .55, emissive: 0x2a2300 });
const matLed = new THREE.MeshBasicMaterial({ color: AMARELO, toneMapped: false });
const matEspelho = new THREE.MeshStandardMaterial({ color: 0xc4ccd4, metalness: 1, roughness: .04, envMapIntensity: 1.4 });
const matVidro = new THREE.MeshStandardMaterial({ color: 0x0a1c28, metalness: .9, roughness: .05, transparent: true, opacity: .3 });

const mb = (map, o = {}) => new THREE.MeshBasicMaterial({ map, toneMapped: false, ...o });
function letreiro(g, largura, x, y, z) {
  const grp = new THREE.Group(), esc = largura / LETREIRO.aspecto;
  const mats = { amarelo: new THREE.MeshStandardMaterial({ color: 0xfec400, emissive: 0x6b5200, roughness: .4, metalness: .1 }), branco: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x666666, roughness: .4 }) };
  for (const cor of ['amarelo', 'branco']) for (const s of LETREIRO[cor]) {
    const sh = new THREE.Shape(s.o.map(p => new THREE.Vector2(p[0], p[1])));
    s.h.forEach(h => sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1])))));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: .07, bevelEnabled: true, bevelThickness: .006, bevelSize: .004, bevelSegments: 1, curveSegments: 1 });
    grp.add(new THREE.Mesh(geo, mats[cor]));
  }
  grp.scale.set(esc, esc, esc * 1.2); grp.position.set(x - largura / 2, y - esc / 2, z); g.add(grp); return grp;
}
function arvore(g, x, z, h = 4 + Math.random() * 2) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(.1, .16, h * .55, 6), new THREE.MeshBasicMaterial({ color: 0x5b4330 })); t.position.set(x, h * .275, z); g.add(t);
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(h * (.26 - i * .04), 1), new THREE.MeshBasicMaterial({ color: [0x2f6b2a, 0x3c8133, 0x2a5f27][i] })); f.position.set(x + (i - 1) * .25, h * .6 + i * h * .13, z + (i % 2 ? .2 : -.2)); g.add(f); }
}
function predio(g, x, y, z, ww, hh, dd, ry = 0) {
  const t = texPredio.clone(); t.needsUpdate = true; t.repeat.set(ww / 6, hh / 6);
  const m = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, dd), mb(t)); m.position.set(x, y, z); m.rotation.y = ry; g.add(m);
}
const matVidroDia = new THREE.MeshStandardMaterial({ color: 0x0a1822, metalness: .95, roughness: .06, transparent: true, opacity: .32, side: THREE.DoubleSide, envMapIntensity: 1.6 });
const matMoldura = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: .6, metalness: .3 });

function construir(id) {
  if (S.world) { scene.remove(S.world); S.world.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  hitTargets.length = 0; teleportaveis.length = 0;
  const { L, D } = SPEC[id], w = new THREE.Group(); scene.add(w); S.world = w; S.id = id;
  const HG = 2.6, HE = H + .4, zf = D / 2;                       // topo do vidro, altura externa, plano da fachada

  // piso de borracha preta
  const tp = texPiso.clone(); tp.needsUpdate = true; tp.repeat.set(L / 1.4, D / 1.4);
  const piso = plane(w, L, D, new THREE.MeshStandardMaterial({ map: tp, roughness: .85, metalness: .05 }), 0, 0, 0, 0, -Math.PI / 2); teleportaveis.push(piso);
  boxm(w, L, .01, .07, matLed, 0, .006, -D / 2 + .05);

  // paredes internas
  const parede = ww => { const t = texParede.clone(); t.needsUpdate = true; t.repeat.set(ww / 1.4, H / 1.4); return new THREE.MeshStandardMaterial({ map: t, roughness: .8, metalness: .1 }); };
  plane(w, L, H, parede(L), 0, H / 2, -D / 2);
  plane(w, D, H, parede(D), -L / 2, H / 2, 0, Math.PI / 2);
  plane(w, D, H, matAmarelo, L / 2, H / 2, 0, -Math.PI / 2);
  const mw = L * .28, mh = 2.2;
  for (const s of [-1, 1]) { plane(w, mw + .12, mh + .12, matLed, s * L * .3, 1.55, -D / 2 + .005); plane(w, mw, mh, matEspelho, s * L * .3, 1.55, -D / 2 + .012); }
  simbolo(w, 1.9, 0, 1.95, -D / 2 + .015, 0); glowSprite(w, 4.6, 0, 1.95, -D / 2 + .03, .45);
  simbolo(w, Math.min(2.2, D * .8), -L / 2 + .015, 1.95, 0, Math.PI / 2); glowSprite(w, 4.6, -L / 2 + .03, 1.95, 0, .35);
  simbolo(w, Math.min(2.2, D * .8), L / 2 - .015, 1.95, 0, -Math.PI / 2, 0x000000);

  // fachada (vidro + porta central deslizante), vista de dentro e de fora
  const doorW = 1.8, painel = (x0, x1) => { const ww = x1 - x0; plane(w, ww, HG - .35, matVidroDia, (x0 + x1) / 2, (HG + .35) / 2, zf); };
  painel(-L / 2, -doorW / 2); painel(doorW / 2, L / 2);
  plane(w, doorW, HG - 2.1, matVidroDia, 0, (HG + 2.1) / 2, zf);                                    // bandeira sobre a porta
  const portas = [-1, 1].map(s => { const p = plane(w, doorW / 2, 1.75, matVidroDia, s * doorW / 4, .35 + .875, zf + .02); p.userData.base = s * doorW / 4; p.userData.dir = s; return p; });
  S.portas = portas;
  const nM = Math.round(L / 2);
  for (let i = 0; i <= nM; i++) { const x = -L / 2 + i * L / nM; if (Math.abs(x) > doorW / 2 + .1 || i === 0 || i === nM) boxm(w, .08, HG, .1, matMoldura, x, HG / 2, zf); }
  for (const s of [-1, 1]) boxm(w, .08, 2.1, .1, matMoldura, s * doorW / 2, 1.05, zf);
  boxm(w, L, .08, .1, matMoldura, 0, HG, zf); boxm(w, L, .08, .1, matMoldura, 0, .35, zf); boxm(w, doorW, .06, .1, matMoldura, 0, 2.1, zf);
  const rip = (ww, hh, rx) => { const t = texRipado.clone(); t.needsUpdate = true; t.repeat.set(ww / 1.2, 1); return new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide }); };
  plane(w, L, H - HG, matPreto, 0, (H + HG) / 2, zf, Math.PI);                                       // faixa preta por dentro
  plane(w, L, .35, matPreto, 0, .175, zf, Math.PI);
  // casca externa: container ripado
  plane(w, L + .2, HE - HG, rip(L + .2), 0, (HE + HG) / 2, zf + .1);                                 // faixa do letreiro
  plane(w, L + .2, .35, rip(L + .2), 0, .175, zf + .1);
  plane(w, L + .2, HE, rip(L + .2), 0, HE / 2, -zf - .1, Math.PI);
  plane(w, D + .2, HE, rip(D + .2), -L / 2 - .1, HE / 2, 0, -Math.PI / 2);
  plane(w, D + .2, HE, rip(D + .2), L / 2 + .1, HE / 2, 0, Math.PI / 2);
  plane(w, L + .2, D + .2, matPreto, 0, HE, 0, 0, -Math.PI / 2).userData.roof = true;                                     // telhado (visto de cima não importa)
  boxm(w, L + .24, .06, .08, matMoldura, 0, HG, zf + .1); boxm(w, L + .24, .08, .1, matMoldura, 0, HE, zf + .1);
  letreiro(w, Math.min(5.4, L * .44), 0, (HG + HE) / 2, zf + .12);
  // teto interno + luzes
  plane(w, L, D, matPreto, 0, H, 0, 0, Math.PI / 2);
  const nS = Math.max(2, Math.round(D / 2.4));
  for (let i = 0; i < nS; i++) boxm(w, L * .8, .05, .12, matLed, 0, H - .03, -D / 2 + (i + .5) * D / nS);
  boxm(w, L, .06, .06, matLed, 0, H - .06, -D / 2 + .04); boxm(w, .06, .06, D, matLed, -L / 2 + .04, H - .06, 0); boxm(w, .06, .06, D, matLed, L / 2 - .04, H - .06, 0);
  scene.children.filter(o => o.userData.luz).forEach(o => scene.remove(o));
  [-1, 0, 1].forEach(s => { const pl = new THREE.PointLight(0xfff0c8, 5, 13, 1.6); pl.position.set(s * L / 3, H - .5, 0); pl.userData.luz = true; scene.add(pl); });
  const hemi = new THREE.HemisphereLight(0xffffff, 0x5a6a50, .8); hemi.userData.luz = true; scene.add(hemi);

  // área externa: grama, calçada, prédios, árvores, céu
  const tg = texGrama.clone(); tg.needsUpdate = true; tg.repeat.set(60, 60);
  const grama = plane(w, 160, 160, mb(tg), 0, -.02, 0, 0, -Math.PI / 2); teleportaveis.push(grama);
  const tc = texConcreto.clone(); tc.needsUpdate = true; tc.repeat.set((L + 3) / 1.5, 1.7);
  const cal = plane(w, L + 3, 2.6, mb(tc), 0, .005, zf + 1.4, 0, -Math.PI / 2); teleportaveis.push(cal);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 24, 16), new THREE.MeshBasicMaterial({ map: texCeu, side: THREE.BackSide, depthWrite: false, fog: false })); sky.renderOrder = -1; w.add(sky);
  predio(w, L / 2 + 11, 7, 2, 12, 14, 14); predio(w, -8, 8, -zf - 16, 22, 16, 10); predio(w, L / 2 + 8, 6, -zf - 22, 16, 12, 9);
  [[-L / 2 - 2.5, zf + 4], [L / 2 + 3, zf + 7], [-L / 2 - 5, zf + 11], [L / 2 + 6, zf + 3], [-L / 2 - 3, -zf - 4], [L / 2 + 4, -zf - 5], [-4, zf + 15], [6, zf + 17]].forEach(([x, z]) => arvore(w, x, z));

  // equipamentos
  const itens = layout(id);
  if (AVISOS[id]) console.warn(`[${id}] sem espaço: ${AVISOS[id].join(', ')}`);
  for (const it of itens) { const o = criar(it.t); o.position.set(it.x, 0, it.z); o.rotation.y = it.r * Math.PI / 180; w.add(o); }

  // placa de título na calçada (do lado de fora)
  const ban = makePanel(2.6, .85, 1300, 426, (g, b, pw, ph) => {
    rr(g, 6, 6, pw - 12, ph - 12, 40); g.fillStyle = 'rgba(0,0,0,.82)'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fed205'; g.stroke();
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.font = `800 120px ${FONT}`;
    const w1 = g.measureText('COMBO ').width, w2 = g.measureText(SPEC[id].nome).width, x0 = (pw - w1 - w2) / 2;
    g.fillStyle = '#fff'; g.fillText('COMBO ', x0, 190); g.fillStyle = '#fed205'; g.fillText(SPEC[id].nome, x0 + w1, 190);
    g.fillStyle = '#ddd'; g.textAlign = 'center'; g.font = `500 44px ${FONT}`;
    g.fillText(`${medidas(id)}  ·  ${SPEC[id].area} m²  ·  ~${SPEC[id].cap} usuários`, pw / 2, 300);
    g.fillStyle = '#fed205'; g.font = `700 38px ${FONT}`; g.fillText('Entre pela porta para conhecer a academia', pw / 2, 370);
  });
  ban.userData.redraw(); ban.position.set(Math.min(L / 2 - 1, 4.2), 1.55, zf + 4.2); ban.scale.setScalar(.8);
  const pe = boxm(w, .08, 1.0, .08, matMoldura, ban.position.x, .5, ban.position.z - .02); w.add(ban); S.banner = ban;

  // pontos de informação: pendurados no teto, todos na mesma altura, na ordem da visita
  S.hot = {}; S.zonas = [];
  const anc = ancoras(id, itens), YO = 3.05;
  const orbe = (k, label, x, z, y, acao) => {
    const g = new THREE.Group(); g.position.set(x, y, z); w.add(g);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(.12, 20, 16), matLed));
    const halo = glowSprite(g, .9, 0, 0, 0, .8);
    if (!acao) boxm(g, .015, H - y, .015, matLed, 0, (H - y) / 2, 0);
    const lab = rotulo(label); lab.position.y = -.3; g.add(lab);
    const hit = new THREE.Mesh(new THREE.SphereGeometry(.5, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hit.userData[acao ? 'acao' : 'zona'] = acao || k; g.add(hit); hitTargets.push(hit);
    return { g, halo, y };
  };
  ZONA_ORDEM.forEach((k, i) => {
    const a = anc[k]; if (!a) return;
    const o = orbe(k, `${S.zonas.length + 1}  ${ROTULO[k]}`, a.x, a.z, YO);
    S.hot[k] = { pos: new THREE.Vector3(a.x, 1.4, a.z), stand: new THREE.Vector3(a.stand.x, 0, a.stand.z), ...o }; S.zonas.push(k);
  });
  S.extra = [orbe('entrar', 'ENTRAR', 0, zf + 1.7, 2.35, 'entrar'), orbe('sair', 'SAIR', 0, zf - .7, 2.45, 'sair')];
}

// ---------- troca de combo ----------
async function setCombo(id, primeira = false) {
  if (busy || (id === S.id && !primeira)) return; busy = true; card.visible = false; tourIdx = -1;
  if (!primeira) await fade(1, .4);
  construir(id);
  const { D } = SPEC[id]; rig.position.set(0, 0, D / 2 + 9.5); yaw = 0; pitch = .04; S.portaK = 0;
  atualizarHud(); wrist.userData.redraw();
  history.replaceState(null, '', `?combo=${id}`);
  await fade(0, .8);
  if (!renderer.xr.isPresenting) { const z0 = rig.position.z; await tween(2.2, k => rig.position.z = z0 + (D / 2 + 7.2 - z0) * k); }
  busy = false;
}

// ---------- HUD (desktop/celular) ----------
function montarHud() {
  const c = $('combos');
  ORDEM.forEach(id => { const b = document.createElement('button'); b.textContent = SPEC[id].nome; b.dataset.id = id; b.onclick = () => setCombo(id); c.appendChild(b); });
  $('btn-tour').onclick = () => stepTour(1);
  $('btn-porta').onclick = alternarPorta;
}
function atualizarHud() {
  document.querySelectorAll('#combos button').forEach(b => b.classList.toggle('ativo', b.dataset.id === S.id));
  const s = SPEC[S.id];
  $('stats').innerHTML = `<div class="stat">Medidas <b>${medidas(S.id)}</b></div><div class="stat">Área <b>${s.area} m²</b></div><div class="stat">Capacidade <b>~${s.cap} usuários</b></div>`;
}

// ---------- desktop: olhar, andar, clicar ----------
const el = renderer.domElement; let down = null, arrastou = false;
const travado = () => document.pointerLockElement === el;
el.addEventListener('pointerdown', e => { if (down && e.pointerId !== down.id) return; down = { id: e.pointerId, x: e.clientX, y: e.clientY }; arrastou = false; });
el.addEventListener('pointermove', e => {
  if (renderer.xr.isPresenting) return;
  if (travado()) { if (!moving) { yaw -= e.movementX * .0022; pitch = Math.max(-1.35, Math.min(1.35, pitch - e.movementY * .0022)); } return; }
  if (!down || e.pointerId !== down.id) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.abs(dx) + Math.abs(dy) > 4) arrastou = true;
  if (!moving) { yaw -= dx * .005; pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * .005)); } down.x = e.clientX; down.y = e.clientY;
});
el.addEventListener('pointercancel', () => down = null);
el.addEventListener('pointerup', e => {
  if (down && e.pointerId !== down.id) return;
  if (!arrastou && !renderer.xr.isPresenting) {
    const t = travado();
    raycaster.setFromCamera(t ? new THREE.Vector2(0, 0) : new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
    if (!interagir()) { if (e.pointerType !== 'mouse') { const hit = raycaster.intersectObjects(teleportaveis)[0]; if (hit) teleportar(hit.point); } else if (!t) el.requestPointerLock?.()?.catch?.(() => {}); }   // toque no piso = andar até lá; clique no vazio = modo jogo (mouse preso, estilo FPS)
  }
  down = null;
});
document.addEventListener('pointerlockchange', () => document.body.classList.toggle('fps', travado()));
const keys = {}; addEventListener('keydown', e => keys[e.code] = true); addEventListener('keyup', e => keys[e.code] = false);
aoRedimensionar(() => { camera.aspect = innerWidth / innerHeight; camera.fov = fovPara(70, camera.aspect); camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .1), t = clock.elapsedTime;
  stepTweens(dt);
  for (const h of [...Object.values(S.hot), ...(S.extra || [])]) h.halo.material.opacity = .65 + .25 * Math.sin(t * 3 + h.g.position.x);
  if (S.portas) {
    const { D } = SPEC[S.id], p = rig.position, perto = Math.abs(p.x) < 1.6 && p.z > D / 2 - 2.6 && p.z < D / 2 + 3;
    S.portaK += ((perto ? 1 : 0) - S.portaK) * Math.min(1, dt * 4);
    for (const pt of S.portas) pt.position.x = pt.userData.base + pt.userData.dir * S.portaK * .85;
    $('btn-porta').textContent = p.z < D / 2 ? 'Sair da academia' : 'Entrar na academia';
  }
  if (!renderer.xr.isPresenting) {
    if (!moving && S.id) {
      const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + joy.y, s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joy.x;
      if (f || s) { const sp = 2.2 * dt; const [x, z] = clampP(rig.position.x + (-Math.sin(yaw) * f + Math.cos(yaw) * s) * sp, rig.position.z + (-Math.cos(yaw) * f - Math.sin(yaw) * s) * sp, rig.position.z); rig.position.x = x; rig.position.z = z; }
    }
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }
  atualizarMira();
  renderer.render(scene, camera);
});

// ---------- início ----------
[texSimbolo, texLogo] = await Promise.all([load('assets/simbolo.png'), load('assets/logo.png')]);
imgLogo = texLogo.image;
await preload();
LETREIRO = await (await fetch('assets/letreiro.json')).json();
montarHud(); iniciarToque({ menu: 'Combos', dica: 'Joystick anda · arraste para olhar · toque nos pontos amarelos' });
const pedido = (new URLSearchParams(location.search).get('combo') || 'prime').toLowerCase();
await setCombo(ORDEM.includes(pedido) ? pedido : 'prime', true);
$('carregando').classList.add('oculto');
window.__pronto = true;
window.__debug = { entrar, sair, moverPara, topo: on => { S.world.traverse(o => { if (o.userData.roof || (o.isMesh && o.position.y > H - .15 && o.position.y < H + .1 && !o.parent.userData.hot)) o.visible = !on; }); scene.environmentIntensity = on ? 2.2 : .55; }, setCombo, stepTour, S, rig, camera, renderer, scene, THREE, setView: (y, p) => { yaw = y; pitch = p; } };

