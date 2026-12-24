// Achievement rules for runs that stay on this device. Mirrors facts() and award() in api/lib.php.
export function facts(stats, achievements, storyIds) {
  const of = (id) => stats.byScenario[id] || { plays: 0, survivals: 0, deaths: 0 };
  const count = (key) => storyIds.filter((id) => of(id)[key] > 0).length;
  const out = {
    plays: stats.plays, survivals: stats.survivals, deaths: stats.deaths, choices: stats.choices, maxDeathStreak: stats.maxDeathStreak,
    survivalRate: stats.plays ? stats.survivals / stats.plays : 0, panicIndex: stats.choices + 3 * stats.deaths, achievements,
    scenariosPlayed: count('plays'), scenariosDied: count('deaths'), scenariosSurvived: count('survivals'),
    maxPlaysOneScenario: Math.max(0, ...storyIds.map((id) => of(id).plays))
  };
  storyIds.forEach((id) => { out[`survived:${id}`] = of(id).survivals; out[`died:${id}`] = of(id).deaths; });
  return out;
}

export function earned(catalog, stats, have, storyIds) {
  const owned = new Set(have);
  const fresh = [];
  for (let again = true; again;) {
    again = false;
    for (const { id, when } of catalog) {
      if (owned.has(id)) continue;
      const known = facts(stats, owned.size, storyIds);
      const ok = when.every((rule) => {
        const value = known[rule.stat] ?? 0;
        const min = rule.all ? storyIds.length : rule.min;
        return !(min !== undefined && value < min) && !(rule.below !== undefined && value >= rule.below);
      });
      if (ok) { owned.add(id); fresh.push(id); again = true; }
    }
  }
  return fresh;
}
