// Talks to api/index.php. Without a server the same calls keep everything on this device.
import { earned } from './rules.js';
import { recall, remember } from './ui.js';

const BASE = new URL('../../', import.meta.url);
const cache = new Map();
export const content = (name) => {
  if (!cache.has(name)) {
    cache.set(name, fetch(new URL(`content/${name}.json`, BASE)).then((r) => { if (!r.ok) throw new Error('The story files are missing.'); return r.json(); }).catch((e) => { cache.delete(name); throw e; }));
  }
  return cache.get(name);
};

export const session = { online: false, state: null, listeners: new Set() };
const update = (state) => { session.state = state; session.listeners.forEach((f) => f(state)); return state; };

async function call(method, route, body, query = {}) {
  const url = new URL('api/index.php', BASE);
  url.search = new URLSearchParams({ r: route, ...query });
  let response;
  try {
    response = await fetch(url, { method, credentials: 'same-origin', headers: method === 'POST' ? { 'Content-Type': 'application/json', 'X-TTS': '1' } : {}, body: body && JSON.stringify(body) });
  } catch { throw new Error('No connection to the server.'); }
  const data = await response.json().catch(() => null);
  if (!data || typeof data.ok !== 'boolean') throw Object.assign(new Error('No game server here.'), { absent: true });
  if (!data.ok) throw new Error(data.error);
  return data;
}

// ---- This device only -----------------------------------------------------
const KEY = 'tts-local-1';
const read = () => { try { return { runs: [], unlocks: [], streak: 0, max: 0, avatar: 'general-01', since: new Date().toISOString(), ...JSON.parse(recall(KEY) || '{}') }; } catch { return { runs: [], unlocks: [], streak: 0, max: 0, avatar: 'general-01', since: new Date().toISOString() }; } };
const write = (data) => { data.runs = data.runs.slice(-1000); remember(KEY, JSON.stringify(data)); };

function localStats(data) {
  const stats = { plays: 0, survivals: 0, deaths: 0, choices: 0, byScenario: {}, deathStreak: data.streak, maxDeathStreak: data.max, lastOutcome: data.runs.filter((r) => r.outcome).at(-1)?.outcome || '' };
  data.runs.forEach((run) => {
    const own = (stats.byScenario[run.storyId] ||= { plays: 0, survivals: 0, deaths: 0, choices: 0 });
    [stats, own].forEach((s) => { s.plays += 1; s.choices += run.steps; if (run.outcome === 'died') s.deaths += 1; if (run.outcome === 'survived') s.survivals += 1; });
  });
  return stats;
}

async function localDeath(run, ending) {
  const scene = (await content(`stories/${run.storyId}`)).scenes[run.last] || {};
  const base = { id: run.id, storyId: run.storyId, at: run.at, name: 'You', playerId: 0, while: run.abandoned ? 'getting second thoughts at exactly the wrong time' : scene.publicDeath || 'making one extremely educational mistake' };
  return ending ? { ...base, title: scene.title, ending: run.abandoned ? 'You walked out. The scenario took that personally.' : scene.ending } : base;
}

async function localState() {
  const data = read();
  const scenarios = {};
  (await content('index')).forEach(({ id }) => {
    const runs = data.runs.filter((run) => run.storyId === id);
    const ends = {};
    runs.filter((r) => r.outcome).forEach((r) => { const k = `${r.steps}|${r.outcome}`; ends[k] = (ends[k] || 0) + 1; });
    scenarios[id] = {
      plays: runs.length, guests: runs.length, survivals: runs.filter((r) => r.outcome === 'survived').length, deaths: runs.filter((r) => r.outcome === 'died').length,
      ends: Object.entries(ends).map(([k, n]) => [Number(k.split('|')[0]), k.split('|')[1], n]).sort((a, b) => a[0] - b[0])
    };
  });
  const me = { id: 0, local: true, name: 'You', avatar: data.avatar, createdAt: data.since, stats: localStats(data), achievements: [...data.unlocks].reverse() };
  const feed = await Promise.all(data.runs.filter((r) => r.outcome === 'died').slice(-12).reverse().map((r) => localDeath(r)));
  return { me, scenarios, feed, players: 0, rarities: {}, googleClientId: '' };
}

async function localAward(data) {
  const ids = (await content('index')).map((s) => s.id);
  const fresh = earned(await content('achievements'), localStats(data), data.unlocks.map((u) => u.id), ids);
  fresh.forEach((id) => data.unlocks.push({ id, at: new Date().toISOString() }));
  write(data);
  return fresh;
}

// ---- The game's calls -----------------------------------------------------
export async function refresh() {
  if (session.state === null || session.online) {
    try { const state = await call('GET', 'state'); session.online = true; return update(state); } catch (error) {
      if (session.online) throw error;
    }
  }
  return update(await localState());
}

export const post = async (route, body) => update(await call('POST', route, body));
export const admin = (route, body) => call('POST', `admin-${route}`, body);
export const adminOverview = (query) => call('GET', 'admin', null, query);
export const players = (query) => call('GET', 'players', null, query);

export async function player(id) {
  if (session.online) return call('GET', 'player', null, { id });
  const data = read();
  return { player: session.state.me, deaths: await Promise.all(data.runs.filter((r) => r.outcome === 'died').slice(-10).reverse().map((r) => localDeath(r, true))) };
}

export async function setAvatar(avatar) {
  if (session.online) return post('avatar', { avatar });
  const data = read();
  data.avatar = avatar;
  write(data);
  return refresh();
}

export async function heat(id) {
  if (session.online) return (await call('GET', 'scenario', null, { id })).ends;
  const ends = {};
  read().runs.filter((r) => r.storyId === id && r.outcome && !r.abandoned).forEach((r) => { ends[r.last] = (ends[r.last] || 0) + 1; });
  return ends;
}

export async function startRun(storyId, start) {
  if (session.online) return call('POST', 'run-start', { storyId, start });
  const data = read();
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  data.runs.push({ id: token, storyId, start, steps: 0, outcome: null });
  return { token, unlocked: await localAward(data) };
}

export async function finishRun(token, path, { abandoned = false, last, outcome }) {
  if (session.online) return call('POST', 'run-finish', { token, path, abandoned });
  const data = read();
  const run = data.runs.find((r) => r.id === token);
  if (!run) return { unlocked: [] };
  Object.assign(run, { steps: path.length, outcome: abandoned ? 'died' : outcome, abandoned, last, at: new Date().toISOString() });
  data.streak = run.outcome === 'died' ? data.streak + 1 : 0;
  data.max = Math.max(data.max, data.streak);
  return { unlocked: await localAward(data) };
}
