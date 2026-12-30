// Controles de toque compartilhados pelas duas páginas (iPhone, iPad e Android).
const Q = new URLSearchParams(location.search);
export const MOVEL = Q.get('toque') === '1' || matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
export const joy = { x: 0, y: 0 };                       // x: direita, y: frente (de -1 a 1)

// campo de visão: com o aparelho em pé, abre o ângulo vertical para não parecer um zoom
export const fovPara = (base, aspecto, minH = 58) => Math.min(88, Math.max(base, 2 * Math.atan(Math.tan(minH * Math.PI / 360) / aspecto) * 180 / Math.PI));

// o Safari só informa o tamanho certo um pouco depois de girar o aparelho ou recolher a barra de endereço
export function aoRedimensionar(fn) {
  let t; const f = () => { fn(); clearTimeout(t); t = setTimeout(fn, 350); };
  addEventListener('resize', f); addEventListener('orientationchange', f); visualViewport?.addEventListener('resize', f);
}

export function iniciarToque({ menu = 'Menu', dica = '', aoMover = () => {} } = {}) {
  if (!MOVEL) return;
  document.documentElement.classList.add('toque');
  const hud = document.getElementById('hud'), barra = document.getElementById('barra'), cria = (tag, id, txt = '') => { const e = document.createElement(tag); e.id = id; e.innerHTML = txt; hud.appendChild(e); return e; };
  // menu recolhido no canto; o botão de entrar e sair fica sempre à mão
  const bt = cria('button', 'btn-menu', '☰ ' + menu); bt.setAttribute('aria-expanded', 'false');
  const abre = v => { document.body.classList.toggle('menu', v); bt.setAttribute('aria-expanded', v); };
  bt.onclick = () => abre(!document.body.classList.contains('menu'));
  hud.appendChild(document.getElementById('btn-porta'));
  barra.addEventListener('click', e => { if (e.target.closest('button,a')) abre(false); });
  document.querySelector('canvas').addEventListener('pointerdown', () => abre(false));
  // joystick
  const base = cria('div', 'joystick', '<i></i>'), pino = base.firstChild; let id = null;
  const mexe = e => { const r = base.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * .72), y = (e.clientY - r.top - R) / (R * .72); const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } pino.style.transform = `translate(${x * R * .55}px,${y * R * .55}px)`; const m = Math.min(1, n), k = m < .14 ? 0 : (m - .14) / .86 / (m || 1); joy.x = x * k; joy.y = -y * k; };
  const solta = e => { if (e.pointerId !== id) return; id = null; joy.x = joy.y = 0; pino.style.transform = ''; };
  base.addEventListener('pointerdown', e => { e.stopPropagation(); if (id !== null) return; id = e.pointerId; try { base.setPointerCapture(id); } catch {} aoMover(); mexe(e); });
  base.addEventListener('pointermove', e => { e.stopPropagation(); if (e.pointerId === id) mexe(e); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) base.addEventListener(t, e => { e.stopPropagation(); solta(e); });
  addEventListener('blur', () => { id = null; joy.x = joy.y = 0; pino.style.transform = ''; });
  // sem zoom, seleção nem menu de contexto por cima da cena
  for (const t of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (!e.target.closest('#barra')) e.preventDefault(); }, { passive: false });
  // dicas curtas
  const aj = document.getElementById('ajuda'); aj.textContent = dica; setTimeout(() => aj.classList.add('some'), 9000);
  const gira = cria('div', 'gira', '⟲ Vire o celular para ver melhor'); setTimeout(() => gira.classList.add('some'), 7000);
  const sol = cria('div', 'perdeu', 'O celular liberou a memória do 3D.<button>Recarregar</button>'); sol.querySelector('button').onclick = () => location.reload();
  document.querySelector('canvas').addEventListener('webglcontextlost', e => { e.preventDefault(); document.body.classList.add('perdeu'); });
}
