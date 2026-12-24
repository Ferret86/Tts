// Draws the real decision graph of a scenario: every room, every way to die, every way out.
import { calm } from './ui.js';

const DIED = '#e0524a';
const SAFE = '#4aa8d8';
const BONE = '#f3ecdf';

/** Gives every room a column (how far in) and a lane, so branches run side by side. */
export function layout(graph, starts) {
  const depth = new Map();
  const deepen = (i, d) => { if ((depth.get(i) ?? -1) >= d) return; depth.set(i, d); graph[i].slice(1).forEach((next) => { if (graph[next][0] !== -1) deepen(next, d + 1); }); };
  starts.forEach((i) => deepen(i, 0));
  const reach = new Map();
  const far = (i) => { if (!reach.has(i)) { reach.set(i, 0); reach.set(i, 1 + Math.max(0, ...graph[i].slice(1).filter((n) => graph[n][0] !== -1).map(far))); } return reach.get(i); };
  const lanes = [];
  const placed = new Set();
  const place = (i, lane) => {
    if (placed.has(i)) return;
    placed.add(i);
    lane.push(i);
    const next = [...new Set(graph[i].slice(1))].filter((n) => graph[n][0] !== -1 && !placed.has(n)).sort((a, b) => far(b) - far(a));
    next.forEach((n, k) => { if (placed.has(n)) return; if (k === 0) place(n, lane); else { const fresh = []; lanes.push(fresh); place(n, fresh); } });
  };
  starts.forEach((i) => { const lane = []; lanes.push(lane); place(i, lane); });
  // Short side branches share a row when they do not overlap.
  const rows = [];
  lanes.filter((l) => l.length).forEach((lane) => {
    const from = depth.get(lane[0]) - 1;
    const to = depth.get(lane.at(-1)) + 1;
    let row = rows.findIndex((spans) => spans.every(([a, b]) => to < a || from > b));
    if (row < 0) { row = rows.length; rows.push([]); }
    rows[row].push([from, to]);
    lane.forEach((i) => { lane.row = row; });
  });
  const count = rows.length;
  const spread = (row) => (row % 2 ? 1 : -1) * Math.ceil(row / 2) + (count % 2 ? 0 : 0.5);
  const spots = new Map();
  lanes.filter((l) => l.length).forEach((lane) => lane.forEach((i) => spots.set(i, { x: depth.get(i), y: starts.length > 1 ? lane.row - (count - 1) / 2 : spread(lane.row) })));
  const ys = [...spots.values()].map((s) => s.y);
  return { spots, columns: Math.max(...depth.values()) + 1, top: Math.min(...ys), bottom: Math.max(...ys) };
}

/** Result screen map as SVG. `run` holds graph indexes of visited scenes, `ends` maps index to run count. */
export function runMap(story, run, ends, width, labels) {
  const { spots, columns, top, bottom } = layout(story.graph, story.starts);
  const tall = width < 700;
  const step = tall ? 25 : Math.max(26, Math.min(92, (width - 100) / (columns - 1)));
  const lane = tall ? Math.min(84, (width - 60) / (bottom - top + 1)) : 84;
  const pad = 34;
  const length = (columns - 1) * step + pad * 2;
  const across = (bottom - top) * lane + pad * 2 + 24;
  const at = (i) => { const s = spots.get(i); const a = pad + s.x * step; const b = pad + 12 + (s.y - top) * lane; return tall ? [b, a] : [a, b]; };
  const curve = ([x1, y1], [x2, y2]) => (tall ? `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}` : `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`);
  const mine = new Set(run.slice(1).map((to, k) => `${run[k]}-${to}`));
  const out = { faint: '', thorns: '', path: '', dots: '', hits: '' };
  const most = Math.max(1, ...Object.values(ends));
  let last = null;
  story.graph.forEach((node, i) => {
    if (node[0] === -1 || !spots.has(i)) return;
    const from = at(i);
    let side = i % 2 ? 1 : -1;
    [...new Set(node.slice(1))].forEach((next) => {
      const on = mine.has(`${i}-${next}`);
      if (story.graph[next][0] === -1) {
        side = -side;
        const reach = tall ? 17 : 21;
        const to = tall ? [from[0] + side * reach, from[1] + 8] : [from[0] + 8, from[1] + side * reach];
        const n = ends[next] || 0;
        const r = on ? 7 : 2.2 + (n ? 4.5 * Math.sqrt(n / most) : 0);
        const line = `M${from}L${to}`;
        if (on) { out.path += line; last = to; } else out.thorns += line;
        out.dots += `<circle cx="${to[0]}" cy="${to[1]}" r="${r.toFixed(1)}" fill="${DIED}" opacity="${on || n ? 1 : 0.55}"/>`;
        out.hits += `<circle cx="${to[0]}" cy="${to[1]}" r="11" data-node="${next}" data-count="${n}"/>`;
      } else if (on) out.path += curve(from, at(next)); else out.faint += curve(from, at(next));
    });
  });
  story.graph.forEach((node, i) => {
    if (node[0] === -1 || !spots.has(i)) return;
    const [x, y] = at(i);
    const on = run.includes(i);
    if (node[0] === 1) { if (on) last = [x, y]; out.dots += `<circle cx="${x}" cy="${y}" r="${on ? 9 : 6}" fill="${SAFE}"/>${on ? '' : `<circle cx="${x}" cy="${y}" r="10" fill="none" stroke="${SAFE}" opacity=".5"/>`}`; out.hits += `<circle cx="${x}" cy="${y}" r="13" data-node="${i}" data-count="${ends[i] || 0}"/>`; } else { out.dots += `<circle cx="${x}" cy="${y}" r="${on ? 4 : 2.6}" fill="${BONE}" opacity="${on ? 1 : 0.42}"/>`; if (on) out.hits += `<circle cx="${x}" cy="${y}" r="10" data-node="${i}" data-count="0"/>`; }
  });
  const [w, h] = tall ? [across, length] : [length, across];
  let tag = '';
  if (last) {
    const right = last[0] > w - 130;
    const under = right && tall && story.graph[run.at(-1)][0] === 1;
    const [x, y] = under ? [Math.min(w - 66, last[0]), last[1] + 34] : [last[0] + (right ? -20 : 20), last[1] + 5];
    tag = `<circle cx="${last[0]}" cy="${last[1]}" r="13" fill="none" stroke="${BONE}" stroke-width="2"/><text x="${x}" y="${y}" text-anchor="${under ? 'middle' : right ? 'end' : 'start'}">${labels.end}</text>`;
  }
  return `<svg class="fate-map" viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" role="img" aria-label="${labels.aria}">
    <path d="${out.faint}" fill="none" stroke="${BONE}" stroke-opacity=".28" stroke-width="1.5"/><path d="${out.thorns}" stroke="${DIED}" stroke-opacity=".6" stroke-width="1.5"/>
    <path class="fate-path" d="${out.path}" fill="none" stroke="${BONE}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/>${out.dots}${tag}<g class="fate-hits" fill="transparent">${out.hits}</g></svg>`;
}

/** Home page: all scenarios around one point, with random runs streaming outwards. */
export function fateWheel(canvas, stories, onCount) {
  const g = canvas.getContext('2d');
  const still = calm();
  const maps = stories.map((story) => ({ story, label: story.title.replace(/^The /, ''), ...layout(story.graph, story.starts) }));
  const weight = maps.map((m) => m.bottom - m.top + 1.6);
  const total = weight.reduce((a, b) => a + b, 0);
  let turn = -Math.PI / 2 - (weight[0] / total) * Math.PI;
  maps.forEach((m, k) => { m.from = turn; m.width = (weight[k] / total) * Math.PI * 2; turn += m.width; });
  let size = 0; let back; let raf = 0; let last = 0; let visible = false; let spawn = 0;
  const sparks = []; const pops = []; const count = { runs: 0, died: 0, survived: 0 };

  // Arms bend into a spiral, and every scenario reaches the same rim.
  const place = (m, depth, row) => {
    const out = (depth + 0.9) / (m.columns - 0.1);
    const angle = m.from + ((row - m.top + 0.8) / (m.bottom - m.top + 1.6)) * m.width + out * 0.95;
    const radius = size * (0.035 + 0.335 * out);
    return [size / 2 + Math.cos(angle) * radius, size / 2 + Math.sin(angle) * radius, angle + 0.75 * out];
  };
  const spot = (m, i) => { const s = m.spots.get(i); return place(m, s.x, s.y); };
  const thorn = (m, i, k) => { const [x, y, a] = spot(m, i); const side = a + (k % 2 ? 1 : -1) * 0.95; const l = size * (0.012 + 0.016 * (m.spots.get(i).x / m.columns)); return [x + Math.cos(side) * l, y + Math.sin(side) * l]; };
  const target = (m, i, next) => (m.story.graph[next][0] === -1 ? thorn(m, i, m.story.graph[i].slice(1).indexOf(next)) : spot(m, next));

  function paint() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    size = canvas.clientWidth;
    if (!size) return;
    canvas.width = canvas.height = Math.round(size * dpr);
    back = document.createElement('canvas');
    back.width = back.height = canvas.width;
    const b = back.getContext('2d');
    b.scale(dpr, dpr);
    b.lineCap = 'round';
    maps.forEach((m) => {
      m.story.starts.forEach((i) => { const [x, y] = spot(m, i); b.strokeStyle = 'rgba(243,236,223,.22)'; b.lineWidth = 1; b.beginPath(); b.moveTo(size / 2, size / 2); b.lineTo(x, y); b.stroke(); });
      m.spots.forEach((_, i) => {
        const from = spot(m, i);
        m.story.graph[i].slice(1).forEach((next) => {
          const died = m.story.graph[next][0] === -1;
          const to = target(m, i, next);
          b.strokeStyle = died ? 'rgba(224,82,74,.7)' : 'rgba(243,236,223,.5)';
          b.lineWidth = died ? 1.1 : 1.3;
          b.beginPath(); b.moveTo(from[0], from[1]); b.lineTo(to[0], to[1]); b.stroke();
          if (died) { b.fillStyle = DIED; b.beginPath(); b.arc(to[0], to[1], Math.max(1.3, size * 0.0036), 0, 7); b.fill(); }
        });
        if (m.story.graph[i][0] === 1) { b.fillStyle = SAFE; b.shadowColor = SAFE; b.shadowBlur = 14; b.beginPath(); b.arc(from[0], from[1], Math.max(4, size * 0.0105), 0, 7); b.fill(); b.shadowBlur = 0; }
      });
    });
    b.fillStyle = BONE;
    b.font = `600 ${Math.max(13, size * 0.021)}px "Instrument Sans", sans-serif`;
    b.textBaseline = 'middle';
    maps.forEach((m) => {
      const angle = m.from + m.width / 2 + 0.95;
      const words = m.label.split(' ');
      const lines = [words.slice(0, -1).join(' '), words.at(-1)];
      const half = Math.max(...lines.map((line) => b.measureText(line).width)) / 2;
      const x = Math.min(size - half - 2, Math.max(half + 2, size / 2 + Math.cos(angle) * size * 0.45));
      const high = Math.max(16, size * 0.026);
      b.textAlign = 'center';
      lines.forEach((line, k) => b.fillText(line, x, size / 2 + Math.sin(angle) * size * 0.455 + (k - 0.5) * high));
    });
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(0);
  }

  function launch() {
    const m = maps[Math.floor(Math.random() * maps.length)];
    const start = m.story.starts[Math.floor(Math.random() * m.story.starts.length)];
    sparks.push({ m, at: -1, to: start, t: 0 });
  }

  function draw(dt) {
    g.clearRect(0, 0, size, size);
    if (back) g.drawImage(back, 0, 0, size, size);
    g.globalCompositeOperation = 'lighter';
    for (let k = sparks.length - 1; k >= 0; k -= 1) {
      const s = sparks[k];
      s.t += dt * 2.6;
      const a = s.at < 0 ? [size / 2, size / 2] : spot(s.m, s.at);
      const b = s.at < 0 ? spot(s.m, s.to) : target(s.m, s.at, s.to);
      const t = Math.min(1, s.t);
      const x = a[0] + (b[0] - a[0]) * t; const y = a[1] + (b[1] - a[1]) * t;
      const tail = Math.max(0, t - 0.55);
      g.strokeStyle = 'rgba(255,240,205,.85)'; g.lineWidth = 2; g.beginPath(); g.moveTo(a[0] + (b[0] - a[0]) * tail, a[1] + (b[1] - a[1]) * tail); g.lineTo(x, y); g.stroke();
      g.fillStyle = 'rgba(255,240,205,.22)'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill();
      if (s.t >= 1) {
        const node = s.m.story.graph[s.to];
        if (node[0] === 0) { s.at = s.to; s.to = node[1 + Math.floor(Math.random() * (node.length - 1))]; s.t = 0; } else {
          sparks.splice(k, 1); count.runs += 1; count[node[0] === 1 ? 'survived' : 'died'] += 1; pops.push({ x: b[0], y: b[1], safe: node[0] === 1, t: 0 }); onCount(count);
        }
      }
    }
    for (let k = pops.length - 1; k >= 0; k -= 1) {
      const p = pops[k]; p.t += dt * (p.safe ? 0.6 : 1.9);
      if (p.t >= 1) { pops.splice(k, 1); continue; }
      g.strokeStyle = p.safe ? SAFE : DIED; g.globalAlpha = 1 - p.t; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, (p.safe ? 46 : 11) * (0.2 + p.t), 0, 7); g.stroke(); g.globalAlpha = 1;
    }
    g.globalCompositeOperation = 'source-over';
  }

  const loop = (t) => { raf = 0; const dt = Math.min(0.05, (t - last) / 1000); last = t; spawn += dt * 16; while (spawn > 1) { spawn -= 1; if (sparks.length < 90) launch(); } draw(dt); if (visible) raf = requestAnimationFrame(loop); };
  const sizes = new ResizeObserver(paint);
  sizes.observe(canvas);
  const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting && !still; if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } });
  seen.observe(canvas);
  return () => { visible = false; cancelAnimationFrame(raf); sizes.disconnect(); seen.disconnect(); };
}

/** The heart line in the play bar. */
export function heartline(canvas) {
  const g = canvas.getContext('2d');
  const state = { danger: 0, dead: false, color: BONE };
  let raf = 0; let phase = 0; let last = performance.now(); let trace = [];
  const wave = (p) => 0.10 * Math.exp(-(((p - 0.18) / 0.03) ** 2)) - 0.16 * Math.exp(-(((p - 0.27) / 0.010) ** 2)) + 1.0 * Math.exp(-(((p - 0.30) / 0.012) ** 2)) - 0.34 * Math.exp(-(((p - 0.335) / 0.013) ** 2)) + 0.2 * Math.exp(-(((p - 0.52) / 0.045) ** 2));
  const loop = (t) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    const dpr = Math.min(devicePixelRatio || 1, 2); const w = canvas.clientWidth; const h = canvas.clientHeight;
    if (!w) return;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); trace = []; }
    const steps = Math.max(1, Math.round(dt * 90));
    for (let i = 0; i < steps; i += 1) { phase += (dt / steps) * (1.05 + state.danger * 1.25); trace.push(state.dead ? 0 : wave(phase % 1)); }
    trace = trace.slice(-Math.ceil(w));
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const fade = g.createLinearGradient(0, 0, w, 0); fade.addColorStop(0, 'rgba(243,236,223,0)'); fade.addColorStop(1, state.dead || state.danger > 0.62 ? DIED : state.color);
    g.strokeStyle = fade; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
    trace.forEach((v, i) => { const x = w - trace.length + i; const y = h * 0.66 - v * h * 0.52; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke();
  };
  if (!calm()) raf = requestAnimationFrame(loop);
  return { state, stop: () => cancelAnimationFrame(raf) };
}
