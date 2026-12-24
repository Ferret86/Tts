import { $, $$, html, num, percent, plural, raw, render } from '../ui.js';
import { content, session } from '../api.js';
import { aliveCurve, oddsText } from '../odds.js';
import { ORDER } from '../worlds.js';
import * as stage from '../stage.js';

/** Share of finished runs still alive after n choices. */
function survival(ends, longest) {
  const total = ends.reduce((n, [, , c]) => n + c, 0);
  if (!total) return null;
  return Array.from({ length: longest + 1 }, (_, n) => 1 - ends.filter(([s, o]) => o === 'died' && s <= n).reduce((sum, [, , c]) => sum + c, 0) / total);
}

const share = (v) => (v === 0 ? '0%' : v < 0.01 ? 'under 1%' : `${Math.round(v * 100)}%`);

function chart(box, real, random, longest) {
  const w = box.clientWidth; const h = w < 600 ? 280 : 360;
  const left = 46; const right = 14; const top = 14; const bottom = 44;
  const x = (n) => left + (n / longest) * (w - left - right);
  const y = (v) => top + (1 - v) * (h - top - bottom);
  // People die at a decision, so the line falls in steps.
  const line = (data) => data.map((v, n) => (n ? `H${x(n).toFixed(1)}V${y(v).toFixed(1)}` : `M${x(0)} ${y(v)}`)).join('');
  const every = Math.ceil(longest / (w < 600 ? 6 : 12));
  const ticks = Array.from({ length: Math.floor(longest / every) + 1 }, (_, i) => i * every);
  render(box, raw(`<svg width="${w}" height="${h}" role="img" aria-label="Share of runs still alive after each choice. The table below has every value.">
    ${[0, 0.25, 0.5, 0.75, 1].map((v) => `<path class="grid" d="M${left} ${y(v)}H${w - right}"/><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join('')}
    ${ticks.map((n) => `<text x="${x(n)}" y="${h - 22}" text-anchor="middle">${n}</text>`).join('')}
    <text x="${left + (w - left - right) / 2}" y="${h - 3}" text-anchor="middle">Choices made</text>
    <path class="line-random" d="${line(random)}"/>
    ${real ? `<path class="line-real-fill" d="${line(real)}V${y(0)}H${x(0)}Z"/><path class="line-real" d="${line(real)}"/>` : ''}
    <g class="cross" hidden><path d="M0 ${top}V${h - bottom}"/><circle class="c-random" r="4.5"/>${real ? '<circle class="c-real" r="5"/>' : ''}</g>
    <rect class="grab" x="${left}" y="0" width="${w - left - right}" height="${h - bottom}" fill="transparent" tabindex="0" role="slider" aria-label="Choice" aria-valuemin="0" aria-valuemax="${longest}" aria-valuenow="0"/></svg><div class="tip" hidden></div>`));
  const cross = $('.cross', box); const tip = $('.tip', box); const grab = $('.grab', box);
  let at = 0;
  const point = (n) => {
    at = Math.max(0, Math.min(longest, n));
    cross.removeAttribute('hidden'); tip.hidden = false;
    $('path', cross).setAttribute('transform', `translate(${x(at)} 0)`);
    [['.c-random', random], ['.c-real', real]].forEach(([c, data]) => { const dot = $(c, cross); if (dot && data) { dot.setAttribute('cx', x(at)); dot.setAttribute('cy', y(data[at])); } });
    render(tip, html`<b>After ${plural(at, 'choice')}</b>${real ? html`<span><i class="dot safe"></i>${share(real[at])} of real runs</span>` : ''}<span><i class="dot room"></i>${share(random[at])} at random</span>`);
    tip.style.left = `${Math.min(w - tip.offsetWidth - 8, Math.max(left, x(at) + (x(at) > w / 2 ? -tip.offsetWidth - 14 : 14)))}px`;
    grab.setAttribute('aria-valuenow', at); grab.setAttribute('aria-valuetext', tip.textContent);
  };
  const near = (event) => point(Math.round(((event.clientX - box.getBoundingClientRect().left - left) / (w - left - right)) * longest));
  grab.addEventListener('pointermove', near); grab.addEventListener('pointerdown', near); grab.addEventListener('focus', () => point(at));
  grab.addEventListener('keydown', (event) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key]; if (d) { event.preventDefault(); point(at + d); } });
  grab.addEventListener('pointerleave', () => { cross.setAttribute('hidden', ''); tip.hidden = true; });
}

export default async function statistics(page) {
  const index = await content('index');
  const { scenarios, players } = session.state;
  const list = ORDER.map((id) => { const s = index.find((e) => e.id === id); const n = scenarios[id];
    const finished = n.ends.reduce((sum, [, , c]) => sum + c, 0);
    const byStep = {};
    n.ends.filter(([, o]) => o === 'died').forEach(([step, , c]) => { byStep[step] = (byStep[step] || 0) + c; });
    const worst = Object.entries(byStep).sort((a, b) => b[1] - a[1])[0];
    return { id, title: s.title, story: s, ...n, registered: n.plays - n.guests, rate: n.survivals + n.deaths ? n.survivals / (n.survivals + n.deaths) : -1, average: finished ? n.ends.reduce((sum, [st, , c]) => sum + st * c, 0) / finished : 0, worst: worst ? Number(worst[0]) : 0 }; });
  const sum = (key) => list.reduce((n, s) => n + s[key], 0);
  const [plays, deaths, survivals] = ['plays', 'deaths', 'survivals'].map(sum);
  const guests = session.online ? [['guests', 'By guests'], ['registered', 'By survivors']] : [];
  const columns = [['title', 'Scenario'], ['plays', 'Runs'], ...guests, ['survivals', 'Survived'], ['deaths', 'Died'], ['rate', 'Survival rate'], ['average', 'Average choices'], ['worst', 'Deadliest choice']];
  const cell = { title: (s) => html`<a href="#play-${s.id}">${s.title}</a>`, rate: (s) => (s.rate < 0 ? 'none yet' : percent(s.survivals, s.survivals + s.deaths)), average: (s) => (s.average ? s.average.toFixed(1) : 'none yet'), worst: (s) => (s.worst ? `Number ${s.worst}` : 'none yet') };
  let sort = 'plays'; let down = true; let open = [...list].sort((a, b) => b.plays - a.plays)[0].id;

  render(page, html`
    <section class="masthead"><h1>Statistics</h1><p class="lead">${plays ? html`${session.online ? '' : 'On this device: '}${plural(deaths, 'death')} in ${plural(plays, 'run')}. ${survivals ? `${plural(survivals, 'run')} made it out.` : 'Nobody has made it out yet.'}` : 'No runs yet. These numbers start with your first one.'}</p></section>
    <section class="band">
      <dl class="figures wide"><div><dt>Runs started</dt><dd>${num(plays)}</dd></div><div><dt>Died</dt><dd>${num(deaths)}</dd></div><div><dt>Survived</dt><dd>${num(survivals)}</dd></div><div><dt>Survival rate</dt><dd>${percent(survivals, survivals + deaths)}</dd></div>${session.online ? html`<div><dt>Survivor profiles</dt><dd>${num(players)}</dd></div>` : ''}</dl>
    </section>
    <section class="band">
      <h2>How long people last</h2>
      <p class="lead" id="curve-text"></p>
      <div class="tabs scroll" role="group" aria-label="Scenario">${list.map((s) => html`<button type="button" data-scenario="${s.id}">${s.title}</button>`)}</div>
      <ul class="key"><li><i class="stroke real"></i>Real runs</li><li><i class="stroke random"></i>Choosing at random</li></ul>
      <div class="chart"></div>
      <details><summary>Show the values as a table</summary><div class="scroll"><table class="values"></table></div></details>
    </section>
    <section class="band">
      <h2>Scenario by scenario</h2>
      <label class="sorter" for="stat-sort">Sort by <select id="stat-sort">${columns.map(([key, label]) => html`<option value="${key}" ${key === sort ? html`selected` : ''}>${label}</option>`)}</select></label>
      <table class="stack" id="stat-table"></table>
    </section>`);

  const table = () => {
    const rows = [...list].sort((a, b) => (typeof a[sort] === 'string' ? a[sort].localeCompare(b[sort]) : b[sort] - a[sort]) * (down ? 1 : -1));
    render($('#stat-table', page), html`<thead><tr>${columns.map(([key, label]) => html`<th scope="col" ${key === sort ? html`aria-sort="${down === (key !== 'title') ? 'descending' : 'ascending'}"` : ''}><button type="button" data-sort="${key}">${label}</button></th>`)}</tr></thead>
      <tbody>${rows.map((s) => html`<tr>${columns.map(([key, label]) => html`<td data-l="${label}">${cell[key]?.(s) ?? num(s[key])}</td>`)}</tr>`)}</tbody>`);
  };
  let real; let random; let entry;
  const draw = () => chart($('.chart', page), real, random, entry.story.longest);
  const choose = async (id) => {
    open = id;
    entry = list.find((s) => s.id === id);
    stage.show(id, 'page', { prog: 0.3 });
    const story = await content(`stories/${id}`);
    if (open !== id) return;
    const { longest, odds } = entry.story;
    random = aliveCurve(story.scenes, story.start);
    random = Array.from({ length: longest + 1 }, (_, n) => random[Math.min(n, random.length - 1)]);
    real = survival(entry.ends, longest);
    $$('[data-scenario]', page).forEach((b) => b.setAttribute('aria-pressed', b.dataset.scenario === id));
    $('#curve-text', page).textContent = `${real ? `${plural(entry.survivals + entry.deaths, 'finished run')} so far.` : 'Nobody has finished a run here yet.'} Of all random runs, about ${oddsText(odds)} gets out.`;
    render($('.values', page), html`<thead><tr><th scope="col">Choices made</th><th scope="col">Real runs still alive</th><th scope="col">Random runs still alive</th></tr></thead><tbody>${random.map((v, n) => html`<tr><td>${n}</td><td>${real ? share(real[n]) : 'none yet'}</td><td>${share(v)}</td></tr>`)}</tbody>`);
    if (page.isConnected) draw();
  };
  page.addEventListener('click', (event) => {
    const s = event.target.closest('[data-sort]'); const t = event.target.closest('[data-scenario]');
    if (s) { down = s.dataset.sort === sort ? !down : true; sort = s.dataset.sort; $('#stat-sort', page).value = sort; table(); }
    if (t) choose(t.dataset.scenario);
  });
  $('#stat-sort', page).addEventListener('change', (event) => { sort = event.target.value; down = true; table(); });
  table();
  await choose(open);
  const sizes = new ResizeObserver(draw);
  page.addEventListener('shown', () => { stage.watch($('.masthead', page)); sizes.observe($('.chart', page)); }, { once: true });
  return () => sizes.disconnect();
}
