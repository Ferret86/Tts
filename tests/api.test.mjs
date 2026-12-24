// Runs the real PHP API. SQLite by default; set TTS_DSN, TTS_DB_USER and TTS_DB_PASSWORD for MySQL.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { earned } from '../assets/js/rules.js';

const root = new URL('..', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'tts-'));
const port = 20000 + (process.pid % 20000);
const env = { ...process.env, TTS_DSN: process.env.TTS_DSN || `sqlite:${dir}/test.sqlite` };
const load = (name) => JSON.parse(readFileSync(join(root, 'content', `${name}.json`), 'utf8'));
let server;

class Visitor {
  cookie = '';
  async call(method, route, body, headers = { 'X-TTS': '1' }) {
    const response = await fetch(`http://127.0.0.1:${port}/api/index.php?r=${route}`, {
      method, headers: { ...headers, Cookie: this.cookie }, body: body && JSON.stringify(body)
    });
    const set = response.headers.getSetCookie().map((c) => c.split(';')[0]).pop();
    if (set) this.cookie = set;
    this.flags = response.headers.getSetCookie().join();
    return { status: response.status, ...(await response.json()) };
  }
  get(route) { return this.call('GET', route); }
  post(route, body = {}) { return this.call('POST', route, body); }
  async play(id, wanted, steps = Infinity) {
    const { scenes, start } = load(`stories/${id}`);
    const { token, unlocked } = await this.post('run-start', { storyId: id, start: start[0] });
    const path = findPath(scenes, start[0], wanted).slice(0, steps);
    const end = await this.post('run-finish', { token, path, abandoned: steps !== Infinity });
    return { token, path, end, unlocked: [...unlocked, ...(end.unlocked || [])] };
  }
}

function findPath(scenes, at, wanted) {
  const queue = [[at, []]];
  const seen = new Set();
  while (queue.length) {
    const [id, path] = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    if (scenes[id].end === wanted) return path;
    scenes[id].choices?.forEach((choice, i) => queue.push([choice.next, [...path, i]]));
  }
  throw new Error('no path');
}

before(async () => {
  server = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', root], { env, stdio: 'ignore' });
  for (let i = 0; i < 100; i += 1) {
    try { await fetch(`http://127.0.0.1:${port}/content/index.json`); return; } catch { await new Promise((r) => setTimeout(r, 50)); }
  }
});
after(() => { server.kill(); rmSync(dir, { recursive: true, force: true }); });

const ada = new Visitor();
const guest = new Visitor();

test('starts empty and lists every scenario', async () => {
  const s = await guest.get('state');
  assert.equal(s.ok, true);
  assert.equal(s.me, null);
  assert.deepEqual(Object.keys(s.scenarios).sort(), load('index').map((x) => x.id).sort());
});

test('registers, refuses bad input and duplicates', async () => {
  const bad = { name: 'Ada', email: 'ada@example.org', password: 'short' };
  assert.equal((await ada.post('register', bad)).status, 400);
  assert.equal((await ada.post('register', { ...bad, name: '<b>x</b>', password: 'long enough' })).status, 400);
  const s = await ada.post('register', { ...bad, password: 'long enough' });
  assert.equal(s.me.name, 'Ada');
  assert.match(ada.flags, /HttpOnly/i);
  assert.match(ada.flags, /SameSite=Lax/i);
  assert.equal((await guest.post('register', { name: 'ADA', email: 'b@example.org', password: 'long enough' })).status, 409);
  assert.equal((await guest.post('register', { name: 'Bob', email: 'Ada@example.org', password: 'long enough' })).status, 409);
});

test('refuses posts without the game header', async () => {
  assert.equal((await ada.call('POST', 'logout', {}, {})).status, 403);
});

test('counts a guest death and shows it in the feed without a name', async () => {
  const run = await guest.play('mars-colony', 'died');
  assert.equal(run.end.outcome, 'died');
  const s = await guest.get('state');
  assert.deepEqual({ ...s.scenarios['mars-colony'], ends: undefined }, { plays: 1, guests: 1, survivals: 0, deaths: 1, ends: undefined });
  assert.deepEqual(s.scenarios['mars-colony'].ends, [[run.path.length, 'died', 1]]);
  assert.equal(s.feed[0].name, 'Guest');
});

test('checks runs on the server', async () => {
  const { token } = await guest.post('run-start', { storyId: 'mars-colony', start: 'hab' });
  assert.equal((await guest.post('run-finish', { token, path: [0] })).status, 400, 'unfinished');
  assert.equal((await guest.post('run-finish', { token, path: [9] })).status, 400, 'no such choice');
  assert.equal((await guest.post('run-finish', { token, path: ['0'] })).status, 400, 'not a number');
  assert.equal((await guest.post('run-finish', { token: 'x', path: [] })).status, 404);
  assert.equal((await guest.post('run-start', { storyId: '../index', start: 'hab' })).status, 404);
  assert.equal((await guest.post('run-start', { storyId: 'mars-colony', start: 'dead-vacuum' })).status, 400);
  assert.equal((await guest.post('run-finish', { token, path: [0], abandoned: true })).outcome, 'died');
  assert.equal((await guest.post('run-finish', { token, path: [0], abandoned: true })).status, 409, 'only once');
});

test('awards achievements for deaths, streaks and wins', async () => {
  const first = await ada.play('prison-escape', 'died');
  assert.deepEqual(first.unlocked.sort(), ['cell_block_splat', 'first_death', 'first_steps']);
  await ada.play('mars-colony', 'died');
  assert.ok((await ada.play('island-survival', 'died')).unlocked.includes('oops_loop'));
  assert.ok((await ada.play('mars-colony', 'survived')).unlocked.includes('red_planet_return'));
  const { me } = await ada.get('state');
  assert.equal(me.stats.plays, 4);
  assert.equal(me.stats.deaths, 3);
  assert.equal(me.stats.survivals, 1);
  assert.equal(me.stats.maxDeathStreak, 3);
  assert.equal(me.stats.deathStreak, 0);
  assert.equal(me.stats.byScenario['mars-colony'].plays, 2);
  for (const id of ['escape-room-gauntlet', 'zombie-apocalypse']) await ada.play(id, 'survived');
  assert.ok((await ada.get('state')).me.achievements.some((a) => a.id === 'disaster_tourist'));
});

test('lists players, profiles and where runs end', async () => {
  const list = await guest.get('players?sort=survivals'.replace('?', '&'));
  assert.equal(list.total, 1);
  assert.equal(list.players[0].name, 'Ada');
  assert.equal(list.players[0].survivals, 3);
  assert.equal((await guest.get('players&q=%25')).total, 0, 'wildcards are text');
  const p = await guest.get(`player&id=${list.players[0].id}`);
  assert.equal(p.player.email, undefined);
  assert.equal(p.deaths.length, 3);
  assert.ok((await ada.get(`player&id=${list.players[0].id}`)).player.email);
  const heat = await guest.get('scenario&id=mars-colony');
  assert.equal(Object.values(heat.ends).reduce((a, b) => a + b, 0), 3);
});

test('renames once per 30 days and guards locked avatars', async () => {
  assert.equal((await ada.post('rename', { name: 'Ada L.' })).me.name, 'Ada L.');
  assert.equal((await ada.post('rename', { name: 'Ada M.' })).status, 429);
  assert.equal((await ada.post('avatar', { avatar: 'special-03' })).status, 403);
  assert.equal((await ada.post('avatar', { avatar: 'scenario-mars' })).me.avatar, 'scenario-mars');
});

test('signs in by name or email and slows down guessing', async () => {
  const eve = new Visitor();
  assert.equal((await eve.post('login', { who: 'ada l.', password: 'long enough' })).me.name, 'Ada L.');
  assert.equal((await eve.post('logout')).me, null);
  assert.equal((await eve.get('state')).me, null);
  assert.equal((await eve.post('login', { who: 'ADA@example.org', password: 'long enough' })).status, 200);
  let status;
  for (let i = 0; i < 12; i += 1) ({ status } = await eve.post('login', { who: 'nobody', password: 'x' }));
  assert.equal(status, 429);
});

test('admin area is closed to players and works for admins', async () => {
  assert.equal((await guest.get('admin')).status, 401);
  assert.equal((await ada.get('admin')).status, 403);
  assert.equal((await ada.post('admin-ban', { id: 1, ban: true })).status, 403);
  const boss = new Visitor();
  const mallory = new Visitor();
  await boss.post('register', { name: 'Boss', email: 'boss@example.org', password: 'long enough' });
  const id = (await mallory.post('register', { name: 'Mallory', email: 'm@example.org', password: 'long enough' })).me.id;
  await mallory.play('mars-colony', 'died');
  execFileSync('php', [join(root, 'tools/make-admin.php'), 'Boss'], { env });
  const all = await boss.get('admin');
  assert.equal(all.players.length, 3);
  assert.equal(all.feed[0].name, 'Mallory');
  await boss.post('admin-hide', { id: all.feed[0].id, hidden: true });
  assert.notEqual((await guest.get('state')).feed[0].name, 'Mallory');
  await boss.post('admin-ban', { id, ban: true, reason: 'spam' });
  assert.equal((await mallory.get('state')).me, null);
  assert.match((await mallory.post('login', { who: 'Mallory', password: 'long enough' })).error, /spam/);
  assert.equal((await guest.get(`player&id=${id}`)).status, 404);
  await boss.post('admin-ban', { id, ban: false });
  const { password } = await boss.post('admin-password', { id });
  assert.equal((await mallory.post('login', { who: 'Mallory', password })).status, 200);
  await boss.post('admin-rarity', { achievement: 'first_steps', rarity: 'unique' });
  assert.equal((await guest.get('state')).rarities.first_steps, 'unique');
  assert.equal((await boss.post('admin-delete', { id, name: 'nope' })).status, 400);
  assert.equal((await boss.post('admin-delete', { id, name: 'Mallory' })).status, 200);
  assert.equal((await boss.get('admin')).total, 2);
});

test('deleting an account keeps anonymous statistics', async () => {
  const before_ = (await guest.get('state')).scenarios;
  assert.equal((await ada.post('delete-account', { name: 'x' })).status, 400);
  assert.equal((await ada.post('delete-account', { name: 'Ada L.' })).me, null);
  const s = await guest.get('state');
  assert.deepEqual(s.scenarios, before_);
  assert.ok(s.feed.every((d) => d.name !== 'Ada L.'));
});

test('the browser and the server agree on every achievement', async () => {
  const eve = new Visitor();
  await eve.post('register', { name: 'Eve Parity', email: 'eve@example.com', password: 'long enough' });
  const ids = load('index').map((s) => s.id);
  let have = [];
  for (let i = 0; i < 26; i += 1) {
    await eve.play(ids[i % ids.length], i % 3 === 2 ? 'survived' : 'died');
    const { me } = await eve.get('state');
    // The browser sees one snapshot per run, the server awards at the start and at the end of it.
    have = [...have, ...earned(load('achievements'), me.stats, have, ids)];
    const server = me.achievements.map((a) => a.id);
    assert.deepEqual(have.filter((id) => !server.includes(id)), [], `run ${i + 1}: only the browser awards these`);
  }
  const { me } = await eve.get('state');
  assert.ok(me.achievements.length > 15);
  assert.deepEqual(me.achievements.map((a) => a.id).filter((id) => !have.includes(id)), []);
});
