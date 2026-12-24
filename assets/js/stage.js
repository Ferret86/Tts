// The living backdrop: one WebGL world behind every page, a still picture where that is not possible.
import { World } from './gl/world.js';
import { WORLDS, framing } from './worlds.js';
import { $, calm, remember, recall } from './ui.js';

const canvas = $('#world');
const backdrop = $('#backdrop');
const coarse = matchMedia('(pointer: coarse)').matches;
const world = new World(canvas, { maxPixels: coarse ? 0.62e6 : 1.1e6, still: calm() });
let mode = 'home';
let watching = null;
export let current = WORLDS[recall('tts-world')] ? recall('tts-world') : 'prison-escape';

world.onscene = () => canvas.classList.add('is-live');
world.onfail = () => canvas.classList.remove('is-live');

export function show(id, nextMode, state = {}) {
  current = id;
  mode = nextMode;
  remember('tts-world', id);
  const { accent, ground } = WORLDS[id];
  const root = document.documentElement;
  root.style.setProperty('--accent', accent);
  root.style.setProperty('--ground', ground);
  $('meta[name=theme-color]').content = ground;
  backdrop.style.backgroundImage = `url("${new URL(`../posters/${id}.webp`, import.meta.url)}")`;
  world.show(id, { ...framing(mode), ...state });
  world.start();
}

export const set = (state) => world.set(state);
export const preload = (id) => world.preload(id);

/** The world only costs power while the part of the page that shows it is on screen. */
export function watch(section) {
  watching?.disconnect();
  watching = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) world.start(); else world.stop(); });
  watching.observe(section);
}

addEventListener('resize', () => { const { sx, sy, zoom } = framing(mode); world.set({ sx, sy, zoom }); });
if (!coarse) addEventListener('pointermove', (event) => world.set({ px: event.clientX / innerWidth - 0.5, py: 0.5 - event.clientY / innerHeight }), { passive: true });
