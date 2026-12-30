import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Desfoque de movimento por reprojeção: reconstrói a posição no mundo pela profundidade e
// compara com a matriz de projeção do quadro anterior.
const MotionShader = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, invVP: { value: new THREE.Matrix4() }, prevVP: { value: new THREE.Matrix4() }, forca: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform mat4 invVP, prevVP; uniform float forca; varying vec2 vUv;
  void main(){
    float d = texture2D(tDepth, vUv).x;
    vec4 w = invVP * vec4(vUv*2.-1., d*2.-1., 1.); w /= w.w;
    vec4 p = prevVP * w; p /= p.w;
    vec2 v = (vUv - (p.xy*.5+.5)) * .5 * forca;
    float l = length(v); if (l > .04) v *= .04 / l;
    vec4 c = vec4(0.);
    for (int i = 0; i < 14; i++) { float t = float(i)/13. - .5; c += texture2D(tDiffuse, vUv + v*t); }
    c /= 14.; if (!(c.r >= 0. && c.g >= 0. && c.b >= 0.) || c.r + c.g + c.b > 3000.) c = vec4(0., 0., 0., 1.); gl_FragColor = c;
  }`,
};
class MotionPass extends ShaderPass {
  constructor() { super(MotionShader); this.vp = new THREE.Matrix4(); this.prev = new THREE.Matrix4(); this.primeiro = true; }
  render(renderer, writeBuffer, readBuffer, dt, mask) {
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    super.render(renderer, writeBuffer, readBuffer, dt, mask);
  }
}

// Color grading em HDR: lift/gamma/gain, split-tone, contraste, saturação, vinheta, grão e aberração cromática leve.
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, tempo: { value: 0 }, sombra: { value: new THREE.Color(.98, 1, 1.03) }, luz: { value: new THREE.Color(1.02, 1.0, .97) }, contraste: { value: 1 }, sat: { value: 1.06 }, ganho: { value: 1 }, vinheta: { value: .16 }, grao: { value: .006 }, ca: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float tempo, contraste, sat, ganho, vinheta, grao, ca; uniform vec3 sombra, luz; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
  void main(){
    vec2 c = vUv - .5; float r2 = dot(c,c);
    vec2 o = c * r2 * ca * 40.;
    vec3 col = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
    col *= ganho;
    float l = dot(col, vec3(.2126,.7152,.0722));
    col *= mix(sombra, luz, smoothstep(.05, 1.2, l));
    col = max((col - .18) * contraste + .18, 0.);
    float l2 = dot(col, vec3(.2126,.7152,.0722)); col = mix(vec3(l2), col, sat);
    col += .034 * (1. - exp(-col / .016)) ;   // compensa o pé do tone mapping neutro, que esmagaria os pretos
    col *= 1. - vinheta * smoothstep(.18, .85, r2 * 2.2);
    col += (h(vUv * 1500. + tempo) - .5) * grao;
    gl_FragColor = vec4(col, 1.);
  }`,
};
export const PRESETS = {
  cinema: { sombra: [.92, 1.0, 1.08], luz: [1.08, 1.0, .88], contraste: 1.1, sat: 1.12, ganho: 1.0 },
  quente: { sombra: [1.0, .97, .93], luz: [1.12, 1.0, .82], contraste: 1.06, sat: 1.18, ganho: 1.04 },
  neutro: { sombra: [1, 1, 1], luz: [1, 1, 1], contraste: 1.0, sat: 1.0, ganho: 1.0 },
};

export function criarFx(renderer, scene, camera, amostras = 4) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: amostras, depthTexture: new THREE.DepthTexture(size.x, size.y) });
  const composer = new EffectComposer(renderer, rt);
  const base = new RenderPass(scene, camera), motion = new MotionPass(), bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), .22, .45, 1.25), grade = new ShaderPass(GradeShader), out = new OutputPass();
  [base, motion, bloom, grade, out].forEach(p => composer.addPass(p));
  const vp = new THREE.Matrix4(), prev = new THREE.Matrix4(); let tem = false;
  const api = {
    ativo: true, bloom: true, motion: true, grade: true,
    preset(n) { const p = PRESETS[n], u = grade.uniforms; u.sombra.value.set(...p.sombra); u.luz.value.set(...p.luz); u.contraste.value = p.contraste; u.sat.value = p.sat; u.ganho.value = p.ganho; },
    resize(w, h) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); },
    render(dt) {
      camera.updateMatrixWorld(); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      motion.uniforms.invVP.value.copy(vp).invert(); motion.uniforms.prevVP.value.copy(tem ? prev : vp); prev.copy(vp); tem = true;
      motion.enabled = api.motion; bloom.enabled = api.bloom; grade.enabled = api.grade;
      grade.uniforms.tempo.value = (grade.uniforms.tempo.value + dt * 37) % 1000;
      composer.render(dt);
    },
  };
  return api;
}
