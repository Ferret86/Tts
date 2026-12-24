// Renders one living world on a full-screen canvas: scene pass, bloom, grade.
import { VERT, HEAD, COPY, GRADE } from './common.js';
import prison from './prison.js';
import gauntlet from './gauntlet.js';
import zombie from './zombie.js';
import island from './island.js';
import mars from './mars.js';

export const SCENES = {
  'prison-escape': prison,
  'escape-room-gauntlet': gauntlet,
  'zombie-apocalypse': zombie,
  'island-survival': island,
  'mars-colony': mars
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class World {
  constructor(canvas, { maxPixels = 1.1e6, still = false } = {}) {
    this.canvas = canvas;
    this.still = still;
    this.maxPixels = maxPixels;
    this.quality = 1;
    this.programs = new Map();
    this.now = { prog: 0, danger: 0, end: 0, dim: 1, sx: 0, sy: 0, zoom: 1, px: 0, py: 0 };
    this.goal = { ...this.now };
    this.fade = 0;
    this.time = 40;
    this.scene = null;
    this.next = null;
    this.running = false;
    this.slow = 0;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.gl = gl;
    this.ok = Boolean(gl);
    if (!gl) return;
    this.hdr = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    gl.getExtension('OES_texture_float_linear');
    this.parallel = gl.getExtension('KHR_parallel_shader_compile');
    this.setup();
    canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); this.running = false; });
    canvas.addEventListener('webglcontextrestored', () => { this.programs.clear(); this.setup(); this.start(); });
  }

  setup() {
    const gl = this.gl;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.blur = this.compile(COPY);
    this.grade = this.compile(GRADE);
    this.targets = null;
    this.size = '';
  }

  compile(fragment) {
    const gl = this.gl;
    const program = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fragment]].map(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      return shader;
    });
    gl.bindAttribLocation(program, 0, 'p');
    gl.linkProgram(program);
    return { program, shaders, uniforms: null };
  }

  ready(entry) {
    const gl = this.gl;
    if (entry.uniforms) return true;
    if (this.parallel && !gl.getProgramParameter(entry.program, this.parallel.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(entry.program, gl.LINK_STATUS)) {
      const log = entry.shaders.map((shader) => gl.getShaderInfoLog(shader)).join('\n');
      throw new Error(`World shader failed: ${log || gl.getProgramInfoLog(entry.program)}`);
    }
    entry.uniforms = {};
    const count = gl.getProgramParameter(entry.program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i += 1) {
      const { name } = gl.getActiveUniform(entry.program, i);
      entry.uniforms[name] = gl.getUniformLocation(entry.program, name);
    }
    return true;
  }

  preload(id) {
    if (this.ok && SCENES[id] && !this.programs.has(id)) this.programs.set(id, this.compile(HEAD + SCENES[id]));
  }

  show(id, state = {}) {
    if (!this.ok || !SCENES[id]) return;
    this.preload(id);
    if (this.scene === id && !this.next) { this.set(state); return; }
    this.next = { id, state };
    if (!this.scene) this.fade = 0;
  }

  set(state) { Object.assign(this.goal, state); }

  jump(state) { Object.assign(this.goal, state); Object.assign(this.now, state); }

  layout() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const full = w * h * dpr * dpr;
    const scale = Math.min(1, Math.sqrt((this.maxPixels * this.quality) / full)) * dpr;
    const W = Math.max(2, Math.round(w * scale));
    const H = Math.max(2, Math.round(h * scale));
    if (this.size === `${W}x${H}`) return true;
    this.size = `${W}x${H}`;
    this.canvas.width = W;
    this.canvas.height = H;
    const gl = this.gl;
    this.targets?.forEach((t) => { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); });
    const make = (tw, th) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (this.hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, tw, th, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fb, w: tw, h: th };
    };
    const bw = Math.max(2, W >> 2);
    const bh = Math.max(2, H >> 2);
    this.targets = [make(W, H), make(bw, bh), make(bw, bh)];
    return true;
  }

  pass(entry, target, uniforms, textures = []) {
    const gl = this.gl;
    gl.useProgram(entry.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
    const w = target ? target.w : this.canvas.width;
    const h = target ? target.h : this.canvas.height;
    gl.viewport(0, 0, w, h);
    const u = entry.uniforms;
    if (u.uRes) gl.uniform2f(u.uRes, w, h);
    for (const [name, value] of Object.entries(uniforms)) {
      if (!u[name]) continue;
      if (Array.isArray(value)) gl.uniform2f(u[name], value[0], value[1]);
      else gl.uniform1f(u[name], value);
    }
    textures.forEach(([name, tex], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(u[name], i);
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  frame(dt) {
    if (!this.ok || !this.layout() || !this.ready(this.blur) || !this.ready(this.grade)) return;
    const pending = this.next && this.ready(this.programs.get(this.next.id));
    if (pending) {
      this.fade = Math.max(0, this.fade - dt * 3.4);
      if (this.fade === 0) {
        this.scene = this.next.id;
        this.jump({ prog: 0, danger: 0, end: 0, ...this.next.state });
        this.next = null;
        this.onscene?.(this.scene);
      }
    } else if (this.scene) this.fade = Math.min(1, this.fade + dt * 1.9);
    if (!this.scene) return;

    const n = this.now;
    const g = this.goal;
    const speed = { prog: 0.9, danger: 1.6, end: 0.75, dim: 3, sx: 2.6, sy: 2.6, zoom: 1.8, px: 2.2, py: 2.2 };
    for (const key of Object.keys(n)) n[key] += (g[key] - n[key]) * (1 - Math.exp(-dt * speed[key]));
    this.time += this.still ? 0 : dt;
    const rate = 1.05 + n.danger * 1.25;
    const beat = (this.time * rate) % 1;
    const pulse = Math.exp(-beat * 7) + 0.6 * Math.exp(-Math.abs(beat - 0.24) * 16);
    const shared = {
      uTime: this.time, uProg: n.prog, uDanger: clamp(n.danger, 0, 1), uEnd: clamp(n.end, -1, 1), uZoom: n.zoom,
      uShift: [n.sx, n.sy], uPointer: [n.px, n.py], uFade: this.fade, uPulse: this.still ? 0.3 : pulse, uDim: n.dim
    };
    const [scene, a, b] = this.targets;
    this.pass(this.programs.get(this.scene), scene, shared);
    this.pass(this.blur, a, { uDir: [1.6 / a.w, 0], uCut: 0.62 }, [['uTex', scene.tex]]);
    this.pass(this.blur, b, { uDir: [0, 1.6 / a.h], uCut: 0 }, [['uTex', a.tex]]);
    this.pass(this.blur, a, { uDir: [3.4 / a.w, 0], uCut: 0 }, [['uTex', b.tex]]);
    this.pass(this.blur, b, { uDir: [0, 3.4 / a.h], uCut: 0 }, [['uTex', a.tex]]);
    this.pass(this.grade, null, shared, [['uTex', scene.tex], ['uBloom', b.tex]]);
  }

  start() {
    if (this.running || !this.ok) return;
    this.running = true;
    const turn = (this.turn = (this.turn || 0) + 1);
    let last = performance.now();
    const loop = (t) => {
      if (!this.running || turn !== this.turn) return;
      requestAnimationFrame(loop);
      if (document.hidden) { last = t; return; }
      const raw = (t - last) / 1000;
      last = t;
      // Drop resolution when frames run long, so phones keep moving.
      this.slow = this.slow * 0.94 + (raw > 0.026 && raw < 0.5 ? 1 : 0) * 0.06;
      if (this.slow > 0.6 && this.quality > 0.22) { this.quality *= 0.78; this.slow = 0; }
      try { this.frame(Math.min(raw, 0.05)); } catch (error) { console.error(error); this.running = false; this.ok = false; this.onfail?.(); }
    };
    requestAnimationFrame(loop);
  }

  stop() { this.running = false; }
}
