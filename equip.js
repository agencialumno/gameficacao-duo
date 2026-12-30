import * as THREE from 'three';
import { rackHalteres, bancoAjustavel } from './pecas.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const std = (c, m, r, extra = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r, side: THREE.DoubleSide, ...extra });
export const MAT = {
  grafite: std(0x474a50, .6, .42),
  cromo: std(0xbfc3ca, .95, .2),
  vermelho: std(0xb3202a, .1, .55),
  preto: std(0x141414, .2, .6),
  amarelo: std(0xfed205, .2, .5, { emissive: 0x3a3000 }),
};

// tipo -> modelo, rotação base (graus; leva a frente do cardio para -z) e material
export const TIPOS = {
  esteira: { m: 'esteira' }, bike: { m: 'bike', r: -90 }, spinning: { m: 'spinning', r: -90 }, ergo: { m: 'ergo', r: 90 },
  eliptico: { m: 'eliptico', r: -90 }, stair: { m: 'stair' }, step: { m: 'step' },
  rackHalt: { comp: true, fp: [1.62, .62] }, banco: { comp: true, fp: [.6, 1.35] }, bancoSup: { m: 'bancosupino' },
  smith: { m: 'smith' }, crossang: { m: 'crossang' }, legpress: { m: 'legpress' }, adut: { m: 'adut' }, flex: { m: 'flex' },
  peit: { m: 'peit' }, pulley: { m: 'pulley' }, gluteo: { m: 'gluteo' }, elev: { m: 'elev' }, desenv: { m: 'desenv' }, puxadaalta: { m: 'puxadaalta' },
  suportehalteres: { m: 'suportehalteres' }, suportebarras: { m: 'suportebarras' },
  anilhas: { comp: true, fp: [.95, .5] }, colchonetes: { comp: true, fp: [1.5, .8] }, puxadores: { comp: true, fp: [1.4, .2] },
};
const MODELOS = ['esteira', 'bike', 'spinning', 'ergo', 'eliptico', 'stair', 'colchonete', 'step', 'rackdumbell', 'suportebarras', 'suportehalteres', 'bancomulti', 'bancosupino', 'barraw', 'anilha', 'dumbell', 'halter', 'puxreto', 'puxromano', 'puxtornozelo', 'puxcorda', 'puxtriangulo', 'adut', 'flex', 'crossang', 'smith', 'desenv', 'elev', 'gluteo', 'legpress', 'peit', 'pulley', 'puxadaalta'];
const MAT_DE = { anilha: 'preto', barraw: 'cromo', dumbell: 'vermelho', halter: 'vermelho', puxreto: 'cromo', puxromano: 'cromo', puxtornozelo: 'preto', puxcorda: 'preto', puxtriangulo: 'preto', colchonete: 'preto', step: 'preto', bancomulti: 'preto', bancosupino: 'preto' };

const cache = {}; let manifest = {};
export async function preload() {
  const loader = new GLTFLoader();
  manifest = await (await fetch('models/manifest.json')).json();
  await Promise.all(MODELOS.map(async n => { cache[n] = (await loader.loadAsync(`models/${n}.glb`)).scene; cache[n].traverse(o => { if (o.isMesh && !o.geometry.attributes.normal) o.geometry.computeVertexNormals(); }); }));
}
// pegada no piso [largura x, profundidade z] já considerando a rotação base e a do item (graus)
export function fp(tipo, r = 0) {
  const d = TIPOS[tipo]; let [w, p] = d.comp ? d.fp : [manifest[d.m].ext[0], manifest[d.m].ext[2]];
  const tot = Math.abs(((d.r || 0) + r) % 180); return tot === 90 ? [p, w] : [w, p];
}
const peca = (nome, mat, rot = 0) => {
  const o = cache[nome].clone(true); const m = MAT[mat || MAT_DE[nome] || 'grafite'];
  o.traverse(c => { if (c.isMesh) c.material = m; }); o.rotation.y = rot * Math.PI / 180; return o;
};
export function criar(tipo) {
  const d = TIPOS[tipo]; if (!d) throw new Error('tipo desconhecido: ' + tipo);
  const g = new THREE.Group();
  if (!d.comp) { g.add(peca(d.m, null, d.r || 0)); return g; }
  if (tipo === 'rackHalt') g.add(rackHalteres());
  else if (tipo === 'banco') g.add(bancoAjustavel());
  else if (tipo === 'anilhas') {
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const p = peca('anilha'); p.rotation.x = -Math.PI / 2; p.position.set(s * .25, .015 + i * .032, 0); g.add(p); }
  } else if (tipo === 'colchonetes') {
    [0, 1].forEach(i => { const p = peca('colchonete', i ? 'amarelo' : 'grafite'); p.position.set(0, i * .055, 0); g.add(p); });
  } else if (tipo === 'puxadores') {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.4, .04, .04), MAT.cromo); rail.position.set(0, 1.7, 0); g.add(rail);
    const put = (n, x, y, rx = 0, rz = 0) => { const p = peca(n); p.position.set(x, y, 0); p.rotation.x = rx; p.rotation.z = rz; g.add(p); };
    put('puxcorda', -.55, .78); put('puxtriangulo', -.2, 1.36); put('puxromano', .15, 1.6); put('puxreto', .5, 1.5); put('puxtornozelo', .6, 1.4);
  }
  return g;
}
