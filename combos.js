import { fp } from './equip.js';
// Dados dos combos. Medidas e capacidade vêm das propostas (slide do combo).
// ATENÇÃO: posições e quantidades dos equipamentos são provisórias (estimadas da planta 3D das propostas).
export const ORDEM = ['uno', 'duo', 'triple', 'prime', 'elite'];

export const SPEC = {
  uno:    { nome: 'UNO',    L: 12.9,  D: 2.44,  area: '29,74',  cap: 12 },
  duo:    { nome: 'DUO',    L: 12.9,  D: 4.88,  area: '59,49',  cap: 22 },
  triple: { nome: 'TRIPLE', L: 12.19, D: 7.32,  area: '89,23',  cap: 35 },
  prime:  { nome: 'PRIME',  L: 12.19, D: 9.76,  area: '118,97', cap: 45 },
  elite:  { nome: 'ELITE',  L: 12.19, D: 12.2,  area: '148,72', cap: 55 },
};
const fmt = n => String(n).replace('.', ',');
export const medidas = id => `${fmt(SPEC[id].L)} × ${fmt(SPEC[id].D)} m`;

// ---------- textos por zona ----------
const ACESS = 'Puxador reto (60 cm), puxador corda, puxador romano, puxador tornozelo, puxador triângulo, Step Light e colchonetes.';
const LIVRES = {
  base: 'Halteres de 10 kg, anilhas de 2,5 / 5 / 10 / 20 kg, barra W cromada de 1,20 m e suportes para barras e halteres.',
  elite: 'Halteres de 10 kg, dumbbells de 14 a 30 kg com rack, anilhas de 2,5 / 5 / 10 / 20 kg, barra W cromada de 1,20 m e suportes.',
};
const CARDIO = {
  uno: 'Esteira profissional e bicicleta profissional.',
  duo: 'Esteira, bicicleta e bike spinning profissionais.',
  triple: 'Esteira, bicicleta, bike spinning e elíptico profissionais.',
  prime: 'Esteira, bicicleta, bike spinning e elíptico profissionais.',
  elite: 'Esteira, bike ergométrica KR9.6, bicicleta, bike spinning, elíptico e escada profissional.',
};
const FORCA = {
  uno: 'Estação multifuncional e banco multi posições.',
  duo: 'Cross com Smith, cadeira adutora/abdutora, cadeira flexora/extensora, banco multi posições e banco supino.',
  triple: 'Cross com Smith, leg press, peitoral dorsal, adutora/abdutora, flexora/extensora, pulley com remada, banco multi posições e banco supino.',
  prime: 'Cross angular, cross com Smith, glúteo máximo, leg press, peitoral dorsal, adutora/abdutora, flexora/extensora, pulley com remada e bancos.',
  elite: 'Cross angular, cross com Smith, elevação pélvica, glúteo máximo, leg press, peitoral dorsal, desenvolvimento, puxada alta/supino, adutora/abdutora, flexora/extensora, pulley com remada e bancos.',
};
export function zonasTexto(id) {
  const s = SPEC[id];
  return {
    estrutura: { titulo: 'Estrutura modular inteligente', corpo: `Montada sob medida no local, com pé-direito de 3,50 m para mais conforto térmico. ${medidas(id)} · ${s.area} m² · capacidade de aproximadamente ${s.cap} usuários simultâneos. Se o condomínio já tem uma sala, a academia pode ser montada nela.` },
    cardio: { titulo: 'Zona Cardio', corpo: `${CARDIO[id]} Equipamentos 100% profissionais, pensados para desempenho e durabilidade.` },
    forca: { titulo: 'Zona Força', corpo: FORCA[id] },
    livres: { titulo: 'Pesos livres', corpo: id === 'elite' ? LIVRES.elite : LIVRES.base },
    acess: { titulo: 'Puxadores e acessórios', corpo: ACESS },
    app: { titulo: 'Tecnologia e manutenção', corpo: 'Manutenção preventiva inclusa. O app Duo Fitness monta a série de treino usando as máquinas que existem no seu condomínio.' },
  };
}
export const ZONA_ORDEM = ['estrutura', 'cardio', 'forca', 'livres', 'acess', 'app'];

// ---------- layout estratégico ----------
// Porta no centro da fachada (x = 0). Corredor central livre da porta até a parede do fundo.
// Esquerda: cardio. Direita: musculação. Fundo: pesos livres. Folgas generosas entre os equipamentos.
export const CORREDOR = 1.0;
const rep = (t, n, zona, r = 0) => Array.from({ length: n }, () => ({ t, zona, r }));
const w1 = (t, zona, r = 0) => ({ t, zona, r });
const rectDe = it => { const [w, d] = fp(it.t, it.r || 0); return { x0: it.x - w / 2, x1: it.x + w / 2, z0: it.z - d / 2, z1: it.z + d / 2 }; };
const colide = (a, b, cl) => a.x0 < b.x1 + cl && a.x1 > b.x0 - cl && a.z0 < b.z1 + cl && a.z1 > b.z0 - cl;

// linhas alinhadas, com espaço igual entre os itens; sai da borda z0 em direção dir (+1 frente, -1 fundo)
function linhas(list, blk, { gx = .4, gz = .65 } = {}) {
  const placed = [], sobra = []; let q = [...list], z = blk.z0;
  while (q.length) {
    const row = []; let x = 0, rowD = 0;
    while (q.length) {
      const [w, d] = fp(q[0].t, q[0].r || 0);
      if (x + w > blk.x1 - blk.x0 + 1e-6) { if (row.length) break; sobra.push(q.shift()); continue; }
      row.push({ it: q.shift(), w, d }); x += w + gx; rowD = Math.max(rowD, row.at(-1).d);
    }
    if (!row.length) break;
    const zEnd = z + blk.dir * rowD;
    if ((blk.dir > 0 && zEnd > blk.zLim + 1e-6) || (blk.dir < 0 && zEnd < blk.zLim - 1e-6)) { sobra.push(...row.map(r => r.it), ...q); q = []; break; }
    const gap = (blk.x1 - blk.x0 - row.reduce((a, r) => a + r.w, 0)) / (row.length + 1), cap = Math.min(gap, 1.4);
    const gg = row.length > 1 ? cap : gap;
    let cx = blk.x0 + (blk.x1 - blk.x0 - row.reduce((a, r) => a + r.w, 0) - gg * (row.length - 1)) / 2;
    for (const r of row) { placed.push({ ...r.it, x: cx + r.w / 2, z: z + blk.dir * r.d / 2 }); cx += r.w + gg; }
    z = zEnd + blk.dir * gz;
  }
  return { placed, sobra, z };
}
// encaixa o que sobrou em qualquer espaço livre dos blocos (folga mínima cl entre equipamentos)
function encaixar(list, blocos, placed, cl = .4) {
  const rest = [];
  for (const it0 of list) {
    let ok = false;
    for (const rot of [it0.r || 0, (it0.r || 0) + 90, (it0.r || 0) - 90]) {
      const it = { ...it0, r: rot }, [w, d] = fp(it.t, rot);
      for (const b of blocos) {
        const zs = []; for (let z = Math.min(b.z0, b.zLim); z <= Math.max(b.z0, b.zLim); z += .1) zs.push(z);
        if (b.dir < 0) zs.reverse();
        for (const z of zs) { if (ok) break; for (let x = b.x0 + w / 2; x <= b.x1 - w / 2 + 1e-6 && !ok; x += .1) {
          const c = { ...it, x, z }, r = rectDe(c);
          if (r.z0 < Math.min(b.z0, b.zLim) - 1e-6 || r.z1 > Math.max(b.z0, b.zLim) + 1e-6) continue;
          if (!placed.some(p => colide(r, rectDe(p), cl))) { placed.push(c); ok = true; }
        } }
        if (ok) break;
      }
      if (ok) break;
    }
    if (!ok) rest.push(it0);
  }
  return rest;
}
const LISTAS = {
  uno:    { cardio: [w1('esteira', 'cardio'), ...rep('bike', 2, 'cardio')], forca: [w1('crossang', 'forca'), w1('banco', 'forca')], livres: [w1('rackHalt', 'livres'), w1('anilhas', 'livres')], acess: [w1('colchonetes', 'acess'), w1('step', 'acess')] },
  duo:    { cardio: [w1('esteira', 'cardio'), w1('esteira', 'cardio'), w1('bike', 'cardio'), w1('spinning', 'cardio'), w1('spinning', 'cardio')], forca: [w1('smith', 'forca'), w1('adut', 'forca'), w1('flex', 'forca'), w1('bancoSup', 'forca'), w1('banco', 'forca')], livres: [w1('rackHalt', 'livres'), w1('anilhas', 'livres'), w1('suportebarras', 'livres')], acess: [w1('colchonetes', 'acess'), w1('step', 'acess')] },
  triple: { cardio: [...rep('esteira', 2, 'cardio'), ...rep('eliptico', 2, 'cardio'), w1('bike', 'cardio'), w1('spinning', 'cardio')], forca: ['smith', 'legpress', 'peit', 'adut', 'flex', 'pulley', 'bancoSup', 'banco'].map(t => w1(t, 'forca')), livres: [w1('rackHalt', 'livres'), w1('anilhas', 'livres'), w1('suportebarras', 'livres')], acess: [w1('colchonetes', 'acess'), w1('step', 'acess')] },
  prime:  { cardio: [...rep('esteira', 3, 'cardio'), ...rep('eliptico', 2, 'cardio'), ...rep('bike', 2, 'cardio'), ...rep('spinning', 2, 'cardio')], forca: ['smith', 'crossang', 'legpress', 'peit', 'adut', 'flex', 'pulley', 'gluteo', 'bancoSup', 'banco'].map(t => w1(t, 'forca')), livres: [w1('rackHalt', 'livres'), w1('anilhas', 'livres'), w1('suportebarras', 'livres'), w1('suportehalteres', 'livres')], acess: [w1('colchonetes', 'acess'), w1('step', 'acess')] },
  elite:  { cardio: [...rep('esteira', 3, 'cardio'), ...rep('ergo', 1, 'cardio'), ...rep('eliptico', 2, 'cardio'), ...rep('stair', 1, 'cardio'), ...rep('bike', 2, 'cardio'), ...rep('spinning', 2, 'cardio')], forca: ['smith', 'crossang', 'legpress', 'peit', 'adut', 'flex', 'pulley', 'gluteo', 'elev', 'desenv', 'puxadaalta', 'bancoSup', 'banco'].map(t => w1(t, 'forca')), livres: [w1('rackHalt', 'livres'), w1('anilhas', 'livres'), w1('suportebarras', 'livres'), w1('suportehalteres', 'livres')], acess: [w1('colchonetes', 'acess'), w1('step', 'acess')] },
};
export const AVISOS = {};
export function layout(id) {
  const { L, D } = SPEC[id], li = LISTAS[id], estreita = D < 5, lane = estreita ? .85 : CORREDOR;
  const xl0 = -L / 2 + .55, xl1 = -lane, xr0 = lane, xr1 = L / 2 - .55, fr = D / 2 - .55, fundo = -D / 2 + .12;
  const placed = []; let sobras = [];
  const rotCardio = D < 3 ? 90 : 180;
  // fundo: pesos livres à esquerda do corredor, força pesada (Smith/Cross) à direita
  const pesados = li.forca.filter(i => i.t === 'smith'), resto = li.forca.filter(i => !pesados.includes(i));
  const bL = { x0: xl0, x1: xl1, z0: fundo, dir: 1, zLim: fundo + (estreita ? D - 1.0 : 1.9) }, bR = { x0: xr0, x1: xr1, z0: fundo, dir: 1, zLim: fundo + (estreita ? D - 1.0 : 1.9) };
  if (!estreita) {
    const a = linhas(li.livres, bL), b = linhas(pesados, bR); placed.push(...a.placed, ...b.placed); sobras.push(...a.sobra, ...b.sobra);
    const zl = Math.max(...a.placed.map(p => rectDe(p).z1), fundo), zr = Math.max(...b.placed.map(p => rectDe(p).z1), fundo);
    // cardio à esquerda a partir do vidro, força restante à direita a partir do fundo
    const c = linhas(li.cardio.map(i => ({ ...i, r: rotCardio })), { x0: xl0, x1: xl1, z0: fr, dir: -1, zLim: zl + .9 });
    const f = linhas(resto, { x0: xr0, x1: xr1, z0: zr + .9, dir: 1, zLim: fr });
    placed.push(...c.placed, ...f.placed); sobras.push(...c.sobra, ...f.sobra, ...li.acess);
    const livreL = { x0: xl0, x1: xl1, z0: fr, dir: -1, zLim: zl + .9 }, livreR = { x0: xr0, x1: xr1, z0: zr + .9, dir: 1, zLim: fr };
    sobras = encaixar(sobras, [livreL, livreR], placed); sobras = encaixar(sobras, [livreL, livreR], placed, .25);
  } else {
    // salas estreitas: tudo encostado no fundo, de cada lado do corredor
    const z1 = D < 3 ? fundo + D - 1.0 : fundo + D - 1.25;
    const bl = { x0: xl0, x1: xl1, z0: fundo, dir: 1, zLim: z1 }, br = { x0: xr0, x1: xr1, z0: fundo, dir: 1, zLim: z1 };
    const c = linhas(li.cardio.map(i => ({ ...i, r: rotCardio })), bl), f = linhas([...pesados, ...resto, ...li.livres], br, { gx: .4 });
    placed.push(...c.placed, ...f.placed); sobras = [...c.sobra, ...f.sobra, ...li.acess];
    sobras = encaixar(sobras, [bl, br], placed, .3); sobras = encaixar(sobras, [bl, br], placed, .2);
  }
  if (sobras.length) AVISOS[id] = sobras.map(s => s.t);
  // puxadores fixos na parede esquerda
  const zs = placed.filter(p => p.x < 0).map(p => p.z); const zm = zs.length ? (Math.min(...zs) + Math.max(...zs)) / 2 : 0;
  placed.push({ t: 'puxadores', x: -L / 2 + .12, z: zm, r: 90, zona: 'acess' });
  return placed;
}

// pontos de informação: um por zona, alinhados em altura, ordem do tour = ordem da visita
export function ancoras(id, itens) {
  const { L, D } = SPEC[id], A = {};
  const cen = z => { const l = itens.filter(i => i.zona === z); return l.length ? { x: l.reduce((a, i) => a + i.x, 0) / l.length, z: l.reduce((a, i) => a + i.z, 0) / l.length } : null; };
  const est = D < 5;
  A.estrutura = est ? { x: -1.6, z: 0 } : { x: 0, z: D / 2 - 2.0 };
  for (const z of ['cardio', 'forca', 'livres', 'acess']) { const c = cen(z); if (c) A[z] = c; }
  A.app = est ? { x: 1.6, z: 0 } : { x: 0, z: -D / 2 + .9 };
  const ks = Object.keys(A);
  for (let it = 0; it < 30; it++) for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    const a = A[ks[i]], b = A[ks[j]], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d < 2.4) { const m = (2.4 - d) / 2, ux = d ? dx / d : 1, uz = est ? 0 : (d ? dz / d : 0); if (est || (ks[i] !== 'estrutura' && ks[i] !== 'app')) { a.x -= ux * m; a.z -= uz * m; } if (est || (ks[j] !== 'estrutura' && ks[j] !== 'app')) { b.x += ux * m; b.z += uz * m; } }
  }
  for (const k of ks) { A[k].x = Math.max(-L / 2 + 1, Math.min(L / 2 - 1, A[k].x)); A[k].z = Math.max(-D / 2 + .7, Math.min(D / 2 - 1, A[k].z)); }
  const fundo = -D / 2 + 2.2;
  for (const k of ks) {
    const a = A[k];
    if (Math.abs(a.x) < 1.2) a.stand = { x: 0, z: Math.min(D / 2 - .9, a.z + 2.6) };
    else a.stand = { x: Math.sign(a.x) * .35, z: a.z < fundo ? Math.min(D / 2 - .9, a.z + 2.6) : a.z };
  }
  return A;
}
