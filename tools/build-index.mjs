// Checks every story and writes content/index.json, the summary the page loads first.
// Run after changing anything in content/stories:  node tools/build-index.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { longestRun, sceneOrder, survivalOdds } from '../assets/js/odds.js';

const dir = new URL('../content/stories/', import.meta.url);
const problems = [];
const stories = readdirSync(dir).filter((name) => name.endsWith('.json')).map((name) => {
  const story = JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
  const { scenes } = story;
  const ids = Object.keys(scenes);
  const say = (message) => problems.push(`${story.id}: ${message}`);
  if (name !== `${story.id}.json`) say(`file name ${name} does not match the id`);
  for (const id of ids) {
    const scene = scenes[id];
    if (!scene.title || !scene.text) say(`${id} has no title or text`);
    if (scene.end ? !['died', 'survived'].includes(scene.end) || !scene.ending : !scene.choices?.length) say(`${id} has neither choices nor a complete ending`);
    scene.choices?.forEach((choice, i) => { if (!scenes[choice.next]) say(`${id} choice ${i} leads to missing scene ${choice.next}`); });
  }
  story.start.forEach((id) => { if (!scenes[id]) say(`start scene ${id} is missing`); });
  if (problems.length) return null;

  const odds = survivalOdds(scenes);
  ids.filter((id) => !scenes[id].end && odds[id] === 0).forEach((id) => say(`${id} can never be survived`));
  const reached = sceneOrder(scenes, story.start);
  ids.filter((id) => !reached.includes(id)).forEach((id) => console.warn(`note: ${story.id}: no choice leads to ${id}`));
  // Compact graph: [-1] died, [1] survived, [0, ...next] still playing.
  const graph = reached.map((id) => (scenes[id].end ? [scenes[id].end === 'died' ? -1 : 1] : [0, ...scenes[id].choices.map((choice) => reached.indexOf(choice.next))]));
  return {
    id: story.id, theme: story.theme, title: story.title, tag: story.tag, summary: story.summary, createdAt: story.createdAt,
    rooms: graph.filter((node) => node[0] === 0).length,
    deaths: graph.filter((node) => node[0] === -1).length,
    exits: graph.filter((node) => node[0] === 1).length,
    longest: longestRun(scenes, story.start),
    odds: story.start.reduce((sum, id) => sum + odds[id], 0) / story.start.length,
    starts: story.start.map((id) => reached.indexOf(id)),
    graph
  };
});
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
stories.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
writeFileSync(new URL('../content/index.json', import.meta.url), `[\n${stories.map((s) => JSON.stringify(s)).join(',\n')}\n]\n`);
stories.forEach((s) => console.log(`${s.id}: ${s.rooms} rooms, ${s.deaths} deaths, ${s.exits} exits, longest ${s.longest}, odds 1 in ${Math.round(1 / s.odds)}`));
