// The parts of the game that run in the browser, without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { aliveCurve, oddsText, sceneOrder, stepsToSafety, survivalOdds } from '../assets/js/odds.js';
import { earned } from '../assets/js/rules.js';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const stories = readdirSync(new URL('../content/stories/', import.meta.url)).map((name) => read(`content/stories/${name}`));
const index = read('content/index.json');
const catalog = read('content/achievements.json');
const ids = index.map((s) => s.id);
const nothing = { plays: 0, survivals: 0, deaths: 0, choices: 0, maxDeathStreak: 0, byScenario: {} };

test('content/index.json matches the stories', () => {
  for (const story of stories) {
    const entry = index.find((s) => s.id === story.id);
    const order = sceneOrder(story.scenes, story.start);
    assert.equal(entry.graph.length, order.length, `run "npm run index" after changing ${story.id}`);
    order.forEach((id, i) => {
      const scene = story.scenes[id];
      assert.deepEqual(entry.graph[i], scene.end ? [scene.end === 'died' ? -1 : 1] : [0, ...scene.choices.map((c) => order.indexOf(c.next))]);
    });
  }
});

test('every room can still be survived', () => {
  for (const { id, scenes } of stories) {
    const steps = stepsToSafety(scenes);
    Object.entries(scenes).filter(([, s]) => !s.end).forEach(([room]) => assert.ok(Number.isFinite(steps[room]), `${id}: ${room}`));
  }
});

test('the survival curve ends at the odds of a random run', () => {
  for (const { scenes, start } of stories) {
    const curve = aliveCurve(scenes, start);
    const odds = survivalOdds(scenes);
    const chance = start.reduce((sum, id) => sum + odds[id], 0) / start.length;
    assert.ok(Math.abs(curve.at(-1) - chance) < 1e-12);
    curve.forEach((v, i) => assert.ok(i === 0 || v <= curve[i - 1] + 1e-12));
  }
});

test('odds read naturally', () => {
  assert.equal(oddsText(1), 'All of them');
  assert.equal(oddsText(0), 'None');
  assert.equal(oddsText(1 / 3), '1 in 3');
  assert.equal(oddsText(1 / 1947), '1 in 1,900');
  assert.equal(oddsText(1 / 3472474779), '1 in 3.5 billion');
});

test('achievements are earned once, and nothing comes for free', () => {
  assert.deepEqual(earned(catalog, nothing, [], ids), []);
  const one = { ...nothing, plays: 1, deaths: 1, choices: 2, maxDeathStreak: 1, byScenario: { 'mars-colony': { plays: 1, survivals: 0, deaths: 1 } } };
  const first = earned(catalog, one, [], ids);
  assert.ok(first.includes('first_steps'));
  assert.ok(!first.includes('button_pusher'), 'that one needs 10 choices');
  assert.deepEqual(earned(catalog, one, first, ids), []);
});
