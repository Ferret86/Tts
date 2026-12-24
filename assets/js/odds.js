// Pure functions over a story graph. Used by the page and by tools/build-index.mjs.

/** Chance that someone who picks at random survives, per scene. */
export function survivalOdds(scenes) {
  const memo = {};
  const visit = (id) => {
    if (id in memo) return memo[id];
    const scene = scenes[id];
    if (scene.end) { memo[id] = scene.end === 'survived' ? 1 : 0; return memo[id]; }
    memo[id] = 0; // guards against loops
    memo[id] = scene.choices.reduce((sum, choice) => sum + visit(choice.next), 0) / scene.choices.length;
    return memo[id];
  };
  Object.keys(scenes).forEach(visit);
  return memo;
}

/** Fewest choices left until a survived ending, per scene. */
export function stepsToSafety(scenes) {
  const memo = {};
  const visit = (id) => {
    if (id in memo) return memo[id];
    const scene = scenes[id];
    if (scene.end) { memo[id] = scene.end === 'survived' ? 0 : Infinity; return memo[id]; }
    memo[id] = Infinity;
    memo[id] = 1 + Math.min(...scene.choices.map((choice) => visit(choice.next)));
    return memo[id];
  };
  Object.keys(scenes).forEach(visit);
  return memo;
}

/** Most choices a run can take from a scene. */
export function longestRun(scenes, starts) {
  const memo = {};
  const visit = (id) => {
    if (id in memo) return memo[id];
    memo[id] = 0;
    memo[id] = scenes[id].end ? 0 : 1 + Math.max(...scenes[id].choices.map((choice) => visit(choice.next)));
    return memo[id];
  };
  return Math.max(...starts.map(visit));
}

/** alive[n] = share of random runs that are still alive after n choices. */
export function aliveCurve(scenes, starts) {
  const alive = [1];
  let wave = new Map(starts.map((id) => [id, 1 / starts.length]));
  let safe = 0;
  for (let step = 0; step < 200 && wave.size; step += 1) {
    const next = new Map();
    for (const [id, share] of wave) {
      const { choices } = scenes[id];
      for (const { next: to } of choices) {
        const part = share / choices.length;
        if (scenes[to].end === 'survived') safe += part;
        else if (!scenes[to].end) next.set(to, (next.get(to) || 0) + part);
      }
    }
    wave = next;
    alive.push([...wave.values()].reduce((sum, value) => sum + value, 0) + safe);
  }
  return alive;
}

/** Scene ids in the order content/index.json numbers them. */
export function sceneOrder(scenes, starts) {
  const seen = new Set();
  const queue = [...starts];
  while (queue.length) {
    const id = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    scenes[id].choices?.forEach((choice) => queue.push(choice.next));
  }
  return [...seen];
}

export function oddsText(chance) {
  if (chance >= 0.995) return 'All of them';
  if (chance <= 0) return 'None';
  const n = 1 / chance;
  if (n < 10) return `1 in ${n.toFixed(1).replace(/\.0$/, '')}`;
  const digits = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  const rounded = Math.round(n / digits) * digits;
  for (const [size, word] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) {
    if (rounded >= size) return `1 in ${(rounded / size).toLocaleString('en', { maximumFractionDigits: 1 })} ${word}`;
  }
  return `1 in ${rounded.toLocaleString('en')}`;
}
