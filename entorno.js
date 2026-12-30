import * as THREE from 'three';
import * as M from './mats.js';
// Entorno real do condomínio: gramado, rampa de concreto, passeio, blocos residenciais, muro com trepadeira, palmeiras, poste e academia ao ar livre.
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), std = o => new THREE.MeshStandardMaterial(o);
const tela = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
let sem = 11; const R = () => (sem = sem * 16807 % 2147483647) / 2147483647, rr = (a, b) => a + R() * (b - a);
const tex = (c, rp) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rp) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

export function montarEntorno({ scene, world, sol, mConc, con, reb, GY, X, Z, movel }) {
  const dirSol = sol.position.clone().normalize(), inst = (g, m, l, cores) => { const o = new THREE.InstancedMesh(g, m, l.length); l.forEach((x, i) => { o.setMatrixAt(i, x); if (cores) o.setColorAt(i, cores[i]); }); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; world.add(o); return o; };
  const T = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V3(sx, sy, sz));
  const malha = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; world.add(o); return o; };
  // céu limpo
  const mCeu = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { sol: { value: dirSol } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 sol; float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec3 d = normalize(vP); float y = max(d.y,0.); vec3 c = mix(vec3(.62,.80,.97), vec3(.20,.47,.88), smoothstep(0.,.35,y)); c = mix(c, vec3(.07,.27,.68), smoothstep(.3,1.,y));
      vec2 q = d.xz/(y+.12); float w = n(q*1.1)*.5+n(q*2.6)*.3+n(q*6.)*.2; c = mix(c, vec3(1.), smoothstep(.62,.9,w)*.35*smoothstep(.02,.25,y));
      float s = max(dot(d,sol),0.); c += vec3(1.,.93,.8)*(pow(s,900.)*14.+pow(s,24.)*.16); if(d.y<0.) c = mix(vec3(.62,.80,.97), vec3(.24,.27,.17), smoothstep(0.,-.08,d.y)); gl_FragColor = vec4(c,1.); }` });
  const ceu = new THREE.Mesh(new THREE.SphereGeometry(450, 48, 24), mCeu); ceu.renderOrder = -10; scene.add(ceu);
  const cenaCeu = new THREE.Scene(); cenaCeu.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mCeu));
  scene.fog = new THREE.Fog(0xb9d6ee, 45, 330);

  // ---- pisos de concreto (contornos em planta) ----
  const bez = (a, b, c, d, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map(k => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k]); });
  const rampa = [[1.35, Z + .15], [-1.35, Z + .15], ...bez([-1.75, Z + .6], [-2.3, Z + 3.2], [1.2, Z + 6.6], [8.3, Z + 8.2]), ...bez([8.3, Z + 5.2], [5, Z + 4.6], [2.2, Z + 3], [1.5, Z + .9])];
  const passeio = [[8.1, -Z + 1], [10, -Z + 1], [10, 46], [8.1, 46]], calcada = [[-X - .9, Z + .15], [X + .9, Z + .15], [X + .9, Z + 1.05], [-X - .9, Z + 1.05]];
  const praca = [[-26, 22.5], [-7.4, 22.5], ...bez([-7.4, 22.5], [-5.5, 22.4], [-3.6, 25.2], [-1.5, 26.4], 8), ...bez([-1.5, 26.4], [2, 28], [6, 27], [8.1, 23], 10), [8.1, 40], [-26, 40]];
  const POL = [rampa, passeio, calcada, praca], dentroP = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  const altR = z => THREE.MathUtils.lerp(-.02, GY + .06, THREE.MathUtils.smoothstep(z, Z + .4, Z + 5));
  const altura = (x, z) => dentroP(rampa, x, z) ? altR(z) : POL.some(p => dentroP(p, x, z)) ? GY + .05 : GY;
  POL.forEach((p, k) => { const s = new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ExtrudeGeometry(s, { depth: k ? .2 : .3, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2);
    if (!k) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, a.getY(i) > .15 ? altR(a.getZ(i)) : GY - .1); g.computeVertexNormals(); }
    const m = mConc.clone(); m.color.set([0xb9bbbd, 0xd2cdc0, 0xcfcabd, 0xc9c0ae][k]); malha(g, m, 0, k ? GY - .15 + k * .002 : 0, 0).castShadow = false; });
  { const j = std({ color: 0x77736a, roughness: 1 }); for (let z = -2; z < 46; z += 2) malha(new THREE.BoxGeometry(1.9, .004, .015), j, 9.05, GY + .055, z).castShadow = false; }

  // ---- gramado: chão com manchas + tufos instanciados com vento ----
  const [gc, g] = tela(1024, 1024); g.fillStyle = '#74893f'; g.fillRect(0, 0, 1024, 1024); M.borrar(g, 1024, 1024, 18, g => { for (let i = 0; i < 170; i++) { g.fillStyle = `rgba(${i % 3 ? '92,124,50' : '165,148,96'},${rr(.12, .36)})`; for (const ox of [0, 1024, -1024]) { g.beginPath(); g.arc(rr(0, 1024) + ox, rr(0, 1024), rr(20, 100), 0, 7); g.fill(); } } });
  for (let i = 0; i < 60000; i++) { g.fillStyle = `hsla(${rr(66, 96)},${rr(35, 60)}%,${rr(16, 44)}%,.5)`; g.fillRect(rr(0, 1024), rr(0, 1024), 1.4, rr(2, 6)); }
  const tg = tex(gc, 1); tg.repeat.set(50, 50); const chao = malha(new THREE.PlaneGeometry(500, 500), std({ map: tg, roughness: 1, envMapIntensity: .7 }), 0, GY, 0); chao.rotation.x = -Math.PI / 2; chao.castShadow = false;
  const tempo = { value: 0 }; let tufos;
  { const pos = [], nor = [], ct = []; for (let k = 0; k < 5; k++) { const a = k * 1.26 + .3, x = Math.cos(a) * .035, z = Math.sin(a) * .035, h = .055 + (k % 3) * .018, w = .0055, lx = Math.cos(a) * .035, lz = Math.sin(a) * .035, px = -Math.sin(a) * w, pz = Math.cos(a) * w; pos.push(x - px, 0, z - pz, x + px, 0, z + pz, x + lx, h, z + lz); for (let i = 0; i < 3; i++) nor.push(0, 1, 0); ct.push(.62, .62, .62, .62, .62, .62, 1.15, 1.15, 1.05); }
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(ct, 3));
    const m = std({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, envMapIntensity: .7 }); m.onBeforeCompile = s => { s.uniforms.tempo = tempo; s.vertexShader = 'uniform float tempo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec4 wp = instanceMatrix*vec4(0.,0.,0.,1.); transformed.x += sin(tempo*1.6+wp.x*.7+wp.z*.5)*.18*position.y;').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * vec3(0.,1.,0.);'); };
    const l = [], c = []; let q = 0; while (l.length < 42000 && q++ < 120000) { const perto = q % 3, x = perto ? rr(-9, 8) : rr(-20, 12), z = perto ? rr(Z + .6, 24) : rr(-4, 40); if (altura(x, z) !== GY || (Math.abs(x) < X + .3 && z < Z + .3) || Math.sin(x * 1.1) * Math.cos(z * .9 + x * .4) > rr(.35, 1.1)) continue; l.push(T(x, GY - .004, z, 0, rr(0, 6.28), 0, rr(.8, 1.5), rr(.6, 1.45))); c.push(new THREE.Color().setHSL(rr(.18, .25), rr(.4, .56), rr(.24, .38))); }
    tufos = inst(b, m, l, c); tufos.castShadow = false; }

  // ---- folhagem por cartões (trepadeira do muro, árvores) ----
  const [fc, f] = tela(256, 256); for (let i = 0; i < 95; i++) { const a = rr(0, 6.28), d = Math.sqrt(R()) * 100; f.save(); f.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); f.rotate(rr(0, 6.28)); f.fillStyle = `hsl(${rr(78, 112)},${rr(36, 58)}%,${rr(20, 46)}%)`; f.beginPath(); f.ellipse(0, 0, rr(12, 21), rr(5, 9), 0, 0, 7); f.fill(); f.restore(); }
  const mFolha = std({ map: tex(fc), alphaTest: .5, side: THREE.DoubleSide, roughness: .85, envMapIntensity: .8 }), folhas = [], cf = [];
  const moita = (x, y, z, rx, ry, rz, n, s = .7) => { for (let i = 0; i < n; i++) { const a = rr(0, 6.28), v = Math.acos(rr(-1, 1)), r = Math.cbrt(rr(.25, 1)); const py = Math.cos(v) * r; folhas.push(T(x + Math.sin(v) * Math.cos(a) * r * rx, y + py * ry, z + Math.sin(v) * Math.sin(a) * r * rz, rr(-.9, .9), rr(0, 6.28), rr(0, 6.28), s * rr(.7, 1.35))); cf.push(new THREE.Color().setScalar(.5 + (py + 1) * .32)); } };
  // muro pré-moldado
  { const [c, k] = tela(512, 512); k.fillStyle = '#b3ada0'; k.fillRect(0, 0, 512, 512); M.borrar(k, 512, 512, 14, k => { for (let i = 0; i < 60; i++) { k.fillStyle = `rgba(${i % 2 ? '90,86,76' : '205,200,188'},.22)`; k.fillRect(rr(0, 512), rr(0, 512), rr(10, 60), rr(60, 240)); } }); k.fillStyle = 'rgba(50,48,42,.75)'; for (let y = 0; y < 512; y += 102) k.fillRect(0, y, 512, 4); k.fillStyle = '#a29c90'; k.fillRect(0, 0, 34, 512); k.fillStyle = 'rgba(40,38,34,.6)'; k.fillRect(34, 0, 3, 512);
    const muro = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), t = tex(c, 1); t.repeat.set(L / 2.5, 1); const o = malha(new THREE.BoxGeometry(L, 2.5, .14), std({ map: t, normalMap: con.normalMap, normalScale: new THREE.Vector2(.3, .3), roughness: .95 }), (x0 + x1) / 2, GY + 1.25, (z0 + z1) / 2); o.rotation.y = -Math.atan2(z1 - z0, x1 - x0); };
    muro(-X - .5, -1.2, -30, -1.2); muro(7.4, -9, 7.4, 1); muro(-30, -9, 7.4, -9); muro(7.4, -9, 40, -9);
    for (let z = -8.8; z < .9; z += .42) moita(7.35, GY + 2.45, z, .35, .42, .4, 16, .42); for (let x = -29; x < -5.5; x += 1.5) moita(x, GY + 2.7, -2.4, 1, .5 + R() * .7, .7, 14, .7); }
  const mCasca = std({ color: 0x5f4b39, roughness: 1 });
  for (const [x, z, h] of [[-9, -5.5, 5.4], [-14.5, -5, 6.4], [-20, -6, 5.6], [1, -13, 6], [-5, -14, 7], [13, -13, 6.5], [-24, 12, 6], [-22, 30, 6.5]]) { malha(new THREE.CylinderGeometry(.07, .15, h * .7, 8), mCasca, x, GY + h * .35, z); for (let k = 0; k < 5; k++) moita(x + rr(-1, 1), GY + h * rr(.62, .95), z + rr(-1, 1), 1.25, .85, 1.25, 48, .85); }
  inst(new THREE.PlaneGeometry(1, 1), mFolha, folhas, cf);

  // ---- palmeiras jovens ao longo do passeio ----
  { const [c, k] = tela(256, 64); k.lineCap = 'round'; for (let i = 0; i < 46; i++) { const x = 6 + i * 5.3, l = Math.sin(Math.min(1, i / 9) * 1.57) * (1 - Math.max(0, i - 30) / 24) * 29; for (const s of [-1, 1]) { k.strokeStyle = `hsl(${rr(62, 78)},${rr(58, 74)}%,${rr(30, 50)}%)`; k.lineWidth = 3.4; k.beginPath(); k.moveTo(x, 32); k.lineTo(x + 13, 32 + s * l); k.stroke(); } } k.strokeStyle = '#a5a13c'; k.lineWidth = 3; k.beginPath(); k.moveTo(0, 32); k.lineTo(250, 32); k.stroke();
    const n = 9, p = [], u = [], ix = []; for (let i = 0; i <= n; i++) { const t = i / n, x = t * 1.05, y = t * .75 - t * t * 1.0; for (const s of [-1, 0, 1]) { p.push(x, y - Math.abs(s) * .1, s * .2); u.push(t, .5 + s * .5); } if (i) for (const o of [0, 1]) { const a = (i - 1) * 3 + o; ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); b.setIndex(ix); b.computeVertexNormals();
    const l = [], tr = []; for (const [x, z, h] of [[10.7, 5.5, 1.9], [10.9, 9.2, 2.2], [10.7, 13, 1.8], [10.9, 17, 2.3], [10.7, 21.5, 2], [10.9, 27, 2.2], [6.9, 17.5, 2], [6.6, 31, 2], [-12, 20, 2.1], [-6, 42, 2.2], [1, 43, 2]]) { tr.push(T(x, GY + h / 2, z, 0, 0, 0, 1, h, 1)); for (let i = 0; i < 11; i++) l.push(T(x, GY + h - .03, z, 0, i * 2.4 + x, rr(-.25, .45), rr(.8, 1.15))); }
    inst(b, std({ map: tex(c), alphaTest: .35, side: THREE.DoubleSide, roughness: .7 }), l); inst(new THREE.CylinderGeometry(.03, .05, 1, 8), mCasca, tr); }

  // ---- blocos residenciais ----
  const nj = reb.normalMap.clone(); nj.repeat.set(1, 1); nj.needsUpdate = true;
  const ALU = std({ color: 0xe9ebec, roughness: .35, metalness: .3 }), VID = std({ color: 0x1d2c3a, roughness: .08, metalness: .55, envMapIntensity: 1.5 }), COR = std({ color: 0xffffff, roughness: .9 }), ACM = std({ color: 0xe4e4e0, roughness: .5 });
  const mold = [], vid = [], cort = [], cc = [], ac = [], marc = [];
  const paredeTex = (() => { const [c, k] = tela(512, 512); k.fillStyle = '#c9bfb0'; k.fillRect(0, 0, 512, 512); for (let i = 0; i < 26000; i++) { const v = rr(150, 225); k.fillStyle = `rgba(${v},${v - 9},${v - 22},.35)`; k.fillRect(rr(0, 512), rr(0, 512), rr(1, 4), rr(1, 3)); } return c; })();
  // bloco: fachadas detalhadas com molduras, vidro, cortina e ar-condicionado instanciados
  function bloco(cx, cz, w, d, ry, det = true) { const h = 14.2, t = tex(paredeTex, 1), n2 = reb.normalMap.clone(); t.repeat.set(w / 3, h / 3); n2.repeat.set(w / 1.6, h / 1.6); n2.needsUpdate = true; const base = T(cx, GY, cz, 0, ry), o = malha(new THREE.BoxGeometry(w, h, d), std({ map: t, normalMap: n2, normalScale: new THREE.Vector2(.9, .9), roughness: .95 }), 0, 0, 0); o.applyMatrix4(base.clone().multiply(T(0, h / 2, 0)));
    const add = (l, m) => l.push(base.clone().multiply(m)); const face = (larg, prof, rot) => { const nn = Math.floor(larg / 3.3), R0 = new THREE.Matrix4().makeRotationY(rot);
      const F = (l, x, y, z, sx, sy, sz) => add(l, R0.clone().multiply(T(x, y, prof + z, 0, 0, 0, sx, sy, sz)));
      for (let a = 1; a < 5; a++) F(marc, 0, a * 2.75 + .12, .012, larg, .05, .03); for (let i = 0; i < nn; i += 4) F(marc, -larg / 2 + (i + 1) * larg / nn, h / 2, .02, larg / nn * .96, h, .035);
      for (let a = 0; a < 5; a++) for (let i = 0; i < nn; i++) { const x = -larg / 2 + (i + .5) * larg / nn, y = 1.65 + a * 2.75, lw = (i + a) % 5 === 3 ? .8 : 1.5, lh = 1.15; F(vid, x, y, .05, lw, lh, .02); for (const s of [-1, 1]) { F(mold, x + s * lw / 2, y, .07, .05, lh + .05, .07); F(mold, x, y + s * lh / 2, .07, lw + .05, .05, .07); } F(mold, x, y, .07, .04, lh, .05); F(mold, x, y - lh / 2 - .04, .1, lw + .16, .05, .14);
        if (det && R() < .7) { const k = rr(.25, .5), sd = R() < .5 ? -1 : 1; F(cort, x + sd * lw * (.5 - k / 2), y, .062, lw * k, lh, .006); cc.push(new THREE.Color().setHSL(rr(.06, .6), rr(.02, .18), rr(.42, .74))); } if (det && R() < .2) F(ac, x + lw / 2 + .42, y - .15, .2, .75, .52, .3); } };
    face(w, d / 2, 0); face(w, d / 2, Math.PI); face(d, w / 2, Math.PI / 2); face(d, w / 2, -Math.PI / 2); add(marc, T(0, h + .1, 0, 0, 0, 0, w + .3, .25, d + .3)); }
  bloco(12.6 + 5.5, 19, 11, 34, 0); bloco(-24, 58, 34, 11, .05); bloco(14, 62, 30, 11, -.04); bloco(-46, 34, 11, 36, 0); bloco(46, 48, 11, 40, 0, false); bloco(-34, -32, 40, 11, 0, false); bloco(20, -30, 34, 11, 0, false);
  const cb = new THREE.BoxGeometry(1, 1, 1); inst(cb, ALU, mold).castShadow = false; inst(cb, VID, vid).castShadow = false; inst(cb, COR, cort, cc).castShadow = false; inst(cb, ACM, ac); inst(cb, std({ color: 0xa89a8c, normalMap: nj, roughness: .95 }), marc).castShadow = false;
  // morros verdes
  { const [c, k] = tela(256, 256); k.fillStyle = '#3f5f35'; k.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { k.fillStyle = `hsla(${rr(88, 128)},${rr(25, 45)}%,${rr(14, 36)}%,.55)`; k.beginPath(); k.arc(rr(0, 256), rr(0, 256), rr(2, 7), 0, 7); k.fill(); } const t = tex(c, 1); t.repeat.set(26, 8);
    const morro = (cx, cz, L, h, ry, s) => { const q = new THREE.PlaneGeometry(L, 90, 90, 18), a = q.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i) / L, v = a.getY(i) / 90 + .5, cr = (Math.cos(x * Math.PI) ** .7 || 0) * (.62 + .22 * Math.sin(x * 9 + s) + .1 * Math.sin(x * 23 + s * 2) + .05 * Math.sin(x * 61)); a.setXYZ(i, a.getX(i), v * h * cr + Math.sin(x * 120 + v * 30) * .6, -v * 90); } q.computeVertexNormals(); const o = malha(q, std({ map: t, roughness: 1, side: THREE.DoubleSide }), cx, GY - 1, cz); o.rotation.y = ry; o.castShadow = o.receiveShadow = false; };
    morro(-40, 150, 420, 72, Math.PI, 1); morro(130, 60, 300, 60, -Math.PI / 2, 3); morro(-20, -120, 460, 46, 0, 5); }

  // ---- poste de concreto com fiação e luminária ----
  { const mp = std({ color: 0xa9a59b, roughness: .95 }), pr = std({ color: 0x141416, roughness: .6 }); malha(new THREE.CylinderGeometry(.1, .17, 9, 14), mp, 6.6, GY + 4.5, -6.5);
    const cabo = (a, b, q, r = .012) => { const m = V3(...a).lerp(V3(...b), .5); m.y -= q; malha(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(...a), m, V3(...b)), 24, r, 5), pr).receiveShadow = false; };
    cabo([6.6, 6.9, -6.5], [12.4, 12.6, 24], 2.6, .035); for (let i = 0; i < 4; i++) { cabo([6.6, 6.2 + i * .35, -6.5], [12.5, 10 + i * .5, 8 + i * 5], .7); cabo([6.6, 6.2 + i * .35, -6.5], [-30, 7 + i * .4, -12], 1.6); }
    malha(new THREE.CylinderGeometry(.045, .06, 4.2, 10), pr, 7.5, GY + 2.1, 20); for (const s of [-1, 1]) { malha(new THREE.BoxGeometry(.7, .05, .05), pr, 7.5 + s * .35, GY + 4.15, 20); malha(new THREE.CylinderGeometry(.16, .1, .3, 6), std({ color: 0xe8e4d6, roughness: .4 }), 7.5 + s * .7, GY + 3.95, 20); malha(new THREE.ConeGeometry(.24, .13, 6), pr, 7.5 + s * .7, GY + 4.17, 20); } }
  // ---- academia ao ar livre (azul e amarela), paraciclo, bicicleta, tampa, lixeira ----
  { const az = std({ color: 0x17428c, roughness: .4, metalness: .3 }), am = std({ color: 0xf2c200, roughness: .4 }), aco = std({ color: 0x4f555b, roughness: .4, metalness: .7 }), c = (r, h, m, x, y, z, rx = 0, rz = 0) => { const o = malha(new THREE.CylinderGeometry(r, r, h, 14), m, x, y, z); o.rotation.set(rx, 0, rz); return o; };
    const roda = (x, y, z, rx, ry) => { const q = new THREE.Group(); q.add(new THREE.Mesh(new THREE.TorusGeometry(.34, .022, 10, 36), am)); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, .68, 8), am); b.rotation.z = i * Math.PI / 3; q.add(b); } q.position.set(x, y, z); q.rotation.set(rx, ry, 0); q.traverse(o => o.castShadow = true); world.add(q); };
    const gx = 4.6, gz = 15.4; c(.065, 1.75, az, gx, GY + .87, gz); c(.04, 1.5, az, gx, GY + 1.62, gz, 0, Math.PI / 2); roda(gx - .8, GY + 1.72, gz, 1.1, .3); roda(gx + .8, GY + 1.72, gz, 1.1, -.4); roda(gx, GY + 1.86, gz - .2, .95, 0);
    const bx = 2.3, bz = 12.6; for (const [a, b] of [[-.6, 0], [.6, 0]]) c(.05, .55, az, bx + a, GY + .27, bz + b); malha(new THREE.BoxGeometry(1.7, .05, .36), az, bx, GY + .57, bz);
    for (let i = 0; i < 5; i++) { const o = malha(new THREE.TorusGeometry(.21, .012, 6, 20, Math.PI), aco, -9.6 + i * .42, GY + .42, 15.4); o.rotation.y = 1.3; for (const s of [-1, 1]) c(.012, .42, aco, -9.6 + i * .42 + s * .21 * Math.cos(1.3), GY + .21, 15.4 - s * .21 * Math.sin(1.3)); }
    { const q = new THREE.Group(), pr = std({ color: 0x15161a, roughness: .7 }), rx = std({ color: 0x5b2c7d, roughness: .4 }), tb = (a, b, r, m) => { const d = V3(...b).sub(V3(...a)), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m); o.position.copy(V3(...a).addScaledVector(d, .5)); o.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); q.add(o); }; for (const x of [-.5, .5]) { const o = new THREE.Mesh(new THREE.TorusGeometry(.3, .025, 10, 36), pr); o.position.set(x, .32, 0); q.add(o); for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.002, .002, .58, 4), aco); b.position.set(x, .32, 0); b.rotation.z = i * .52; q.add(b); } }
      tb([-.5, .32, 0], [-.12, .3, 0], .013, rx); tb([-.12, .3, 0], [-.2, .72, 0], .015, rx); tb([-.12, .3, 0], [.38, .68, 0], .017, rx); tb([-.18, .64, 0], [.36, .74, 0], .015, rx); tb([-.5, .32, 0], [-.18, .62, 0], .011, rx); tb([.5, .32, 0], [.35, .88, 0], .015, pr); tb([.33, .9, -.28], [.33, .9, .28], .012, pr); const sl = new THREE.Mesh(new THREE.SphereGeometry(.1, 14, 10), std({ color: 0x35c9b4, roughness: .8 })); sl.scale.set(1.3, .5, .9); sl.position.set(-.21, .78, 0); q.add(sl); q.position.set(-10.3, GY, 16.6); q.rotation.y = 1.35; q.traverse(o => o.castShadow = true); world.add(q); }
    malha(new THREE.CylinderGeometry(.45, .45, .04, 36), mConc, -.6, GY + .02, 15.8); const lx = std({ color: 0x1c5a3a, roughness: .55 }); malha(new THREE.BoxGeometry(.6, .95, .6), lx, 6.15, GY + .5, 4.4); malha(new THREE.BoxGeometry(.66, .07, .68), lx, 6.15, GY + 1, 4.42); }

  // pólen no contraluz
  const n = 300, pg = new THREE.BufferGeometry(), pp = new Float32Array(n * 3); for (let i = 0; i < n; i++) pp.set([rr(-13, 11), rr(0, 4), rr(Z + 1, 26)], i * 3); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const polen = new THREE.Points(pg, new THREE.PointsMaterial({ size: .022, color: 0xfff6d8, transparent: true, opacity: .5, depthWrite: false })); polen.frustumCulled = false; world.add(polen);
  const caixas = [[4.3, 4.9, 15.1, 15.7], [1.4, 3.2, 12.3, 12.9], [-10, -7.5, 15, 15.8], [-10.8, -9.8, 16.1, 17.1], [5.8, 6.5, 4, 4.8], [7.4, 7.6, 19.9, 20.1], [12.4, 25, 1.8, 36.2], [-30, -5.4, -1.4, -1], [7.2, 7.6, -9, 1.1]];
  return { cenaCeu, altura, bloqueado: (x, z) => x < -26 || x > 26 || z > 44 || z < -8.7 || caixas.some(([a, b, c, d]) => x > a - .25 && x < b + .25 && z > c - .25 && z < d + .25),
    qualidade: k => { tufos.count = (movel ? [9000, 16000, 28000] : [12000, 28000, tufos.instanceMatrix.count])[k]; }, quadro: (t, c) => { tempo.value = t; ceu.position.copy(c); for (let i = 0; i < n; i++) { pp[i * 3] += .004; if (pp[i * 3] > 11) pp[i * 3] = -13; pp[i * 3 + 1] += Math.sin(t + i) * .0012; } pg.attributes.position.needsUpdate = true; } };
}
