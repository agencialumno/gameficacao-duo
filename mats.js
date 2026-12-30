import * as THREE from 'three';
// Texturas procedurais com mapa de normais (PBR). Tudo gerado em canvas, sem arquivos externos.
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const reseed = s => { seed = s; };

// altura (tons de cinza) -> mapa de normais (Sobel)
export function normalDe(hc, forca = 2) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data, out = cv(w, h), g = out.getContext('2d'), dst = g.createImageData(w, h);
  const H = (x, y) => src[((((y + h) % h) * w) + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
    const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
    let nx = -dx * forca, ny = dy * forca, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4; dst.data[i] = (nx * .5 + .5) * 255; dst.data[i + 1] = (ny * .5 + .5) * 255; dst.data[i + 2] = (nz * .5 + .5) * 255; dst.data[i + 3] = 255;
  }
  g.putImageData(dst, 0, 0); const t = new THREE.CanvasTexture(out); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const cor = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
// desfoque por redução e ampliação: o Safari não aplica ctx.filter
export function borrar(g, w, h, raio, desenha) {
  let a = cv(Math.ceil(w / raio), Math.ceil(h / raio)), q = a.getContext('2d'); q.scale(1 / raio, 1 / raio); desenha(q);
  for (let k = raio / 2; k > 1.5; k /= 2) { const b = cv(Math.ceil(w / k), Math.ceil(h / k)), r = b.getContext('2d'); r.imageSmoothingQuality = 'high'; r.drawImage(a, 0, 0, b.width, b.height); a = b; }
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, w, h);
}
const nuvens = (g, w, h, n, rmin, rmax, cor, a) => borrar(g, w, h, 12, q => { for (let i = 0; i < n; i++) { q.fillStyle = cor.replace('A', (rnd() * a).toFixed(3)); q.beginPath(); q.arc(rnd() * w, rnd() * h, rmin + rnd() * (rmax - rmin), 0, 7); q.fill(); } });

// borracha EPDM: grânulos claros e escuros
export function borracha() {
  const w = 512, c = cv(w, w), g = c.getContext('2d'), hc = cv(w, w), hg = hc.getContext('2d');
  g.fillStyle = '#2a2b2e'; g.fillRect(0, 0, w, w); hg.fillStyle = '#808080'; hg.fillRect(0, 0, w, w);
  nuvens(g, w, w, 60, 40, 120, 'rgba(70,70,76,A)', .08); nuvens(g, w, w, 40, 30, 90, 'rgba(10,10,12,A)', .15);
  for (let i = 0; i < 14000; i++) {
    const x = rnd() * w, y = rnd() * w, r = .6 + rnd() * 1.6, k = rnd();
    g.fillStyle = k < .06 ? `rgba(${180 + rnd() * 60},${60 + rnd() * 40},${40},${.5})` : k < .14 ? 'rgba(120,120,128,.5)' : `rgba(${14 + rnd() * 30},${14 + rnd() * 30},${16 + rnd() * 30},.8)`;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    hg.fillStyle = `rgba(${rnd() > .5 ? 255 : 0},${rnd() > .5 ? 255 : 0},0,.0)`; const v = 90 + rnd() * 150; hg.fillStyle = `rgb(${v},${v},${v})`; hg.beginPath(); hg.arc(x, y, r, 0, 7); hg.fill();
  }
  return { map: cor(c), normalMap: normalDe(hc, 1.6) };
}
// reboco / microcimento bege acinzentado
export function reboco() {
  const w = 512, c = cv(w, w), g = c.getContext('2d'), hc = cv(w, w), hg = hc.getContext('2d');
  g.fillStyle = '#c6c0b4'; g.fillRect(0, 0, w, w); hg.fillStyle = '#808080'; hg.fillRect(0, 0, w, w);
  nuvens(g, w, w, 90, 30, 110, 'rgba(150,142,128,A)', .22); nuvens(g, w, w, 70, 30, 100, 'rgba(235,230,220,A)', .2);
  nuvens(hg, w, w, 120, 6, 40, 'rgba(255,255,255,A)', .25); nuvens(hg, w, w, 120, 6, 40, 'rgba(0,0,0,A)', .25);
  for (let i = 0; i < 6000; i++) { const v = 100 + rnd() * 80; hg.fillStyle = `rgb(${v},${v},${v})`; hg.fillRect(rnd() * w, rnd() * w, 2, 2); }
  return { map: cor(c), normalMap: normalDe(hc, 1.2) };
}
// chapa ondulada (perfil trapezoidal) - altura em X
export function ondulado(corBase = '#151618') {
  const w = 256, h = 64, c = cv(w, h), g = c.getContext('2d'), hc = cv(w, h), hg = hc.getContext('2d');
  g.fillStyle = corBase; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x++) { const p = (x % 64) / 64, v = p < .15 ? p / .15 : p < .5 ? 1 : p < .65 ? 1 - (p - .5) / .15 : 0; hg.fillStyle = `rgb(${40 + v * 175},${40 + v * 175},${40 + v * 175})`; hg.fillRect(x, 0, 1, h); const s = 1 + v * .5; g.fillStyle = `rgba(255,255,255,${(v - .3) * .05})`; g.fillRect(x, 0, 1, h); }
  nuvens(g, w, h, 12, 8, 24, 'rgba(255,255,255,A)', .05);
  return { map: cor(c), normalMap: normalDe(hc, 3) };
}
// piso/rua de concreto
export function concreto() {
  const w = 512, c = cv(w, w), g = c.getContext('2d'), hc = cv(w, w), hg = hc.getContext('2d');
  g.fillStyle = '#b4b3ab'; g.fillRect(0, 0, w, w); hg.fillStyle = '#808080'; hg.fillRect(0, 0, w, w);
  nuvens(g, w, w, 80, 20, 90, 'rgba(110,110,104,A)', .18); nuvens(g, w, w, 80, 20, 90, 'rgba(230,230,222,A)', .15);
  for (let i = 0; i < 9000; i++) { const v = 90 + rnd() * 90; hg.fillStyle = `rgb(${v},${v},${v})`; hg.fillRect(rnd() * w, rnd() * w, 2, 2); }
  return { map: cor(c), normalMap: normalDe(hc, 1.4) };
}
// rugosidade (variação) para o piso: canal G
export function rugosidade() {
  const w = 256, c = cv(w, w), g = c.getContext('2d'); g.fillStyle = 'rgb(0,214,0)'; g.fillRect(0, 0, w, w);
  nuvens(g, w, w, 60, 20, 80, 'rgba(0,150,0,A)', .5); nuvens(g, w, w, 60, 20, 80, 'rgba(0,255,0,A)', .4);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// grafismo diagonal amarelo/branco do vinil da fachada
export function vinil() {
  const w = 2048, h = 256, c = cv(w, h), g = c.getContext('2d');
  g.clearRect(0, 0, w, h);
  const faixa = (x, larg, cor) => { g.fillStyle = cor; g.beginPath(); g.moveTo(x, h); g.lineTo(x + larg, h); g.lineTo(x + larg + 120, 0); g.lineTo(x + 120, 0); g.fill(); };
  let x = -100, i = 0; while (x < w) { const l = 70 + ((i * 53) % 90); faixa(x, l, i % 3 === 0 ? '#ffffff' : '#fdc200'); x += l + (i % 2 ? 26 : 10); i++; }
  g.fillStyle = 'rgba(0,0,0,.0)';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// feixe de luz (gradiente) para planos aditivos
export function feixe() {
  const c = cv(64, 256), g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(255,240,200,.85)'); gr.addColorStop(.6, 'rgba(255,235,190,.25)'); gr.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
  const g2 = g.createLinearGradient(0, 0, 64, 0); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(.5, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = g2; g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
