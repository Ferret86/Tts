import { $, html, icon, num, onSubmit, percent, plural, render } from '../ui.js';
import { players, session } from '../api.js';
import { avatar } from '../art.js';
import * as stage from '../stage.js';

const SORTS = {
  survivals: ['Runs survived', (p) => num(p.survivals)], rate: ['Survival rate', (p) => percent(p.survivals, p.plays)], deaths: ['Deaths', (p) => num(p.deaths)],
  plays: ['Runs', (p) => num(p.plays)], choices: ['Choices made', (p) => num(p.choices)], achievements: ['Achievements', (p) => num(p.achievements)],
  streak: ['Longest death streak', (p) => num(p.streak)], panic: ['Panic index', (p) => num(p.panic)], newest: ['Newest', (p) => new Date(p.createdAt).toLocaleDateString('en', { day: 'numeric', month: 'short' })], name: ['Name', () => '']
};
export const mood = (outcome) => ({ survived: 'Alive-ish', died: 'Recently doomed' })[outcome] || 'Untested';

export default async function toplist(page) {
  stage.show(stage.current, 'page');
  page.addEventListener('shown', () => stage.watch($('.masthead', page)), { once: true });
  if (!session.online) {
    render(page, html`<section class="masthead"><h1>Toplist</h1><p class="lead">There is nobody to compare you with here.</p></section>
      <section class="band empty"><p class="lead">This copy of the game runs without its server, so it only knows your own runs. On the real site, every survivor with a profile shows up on this page.</p><a class="button" href="#profile">See your own record</a></section>`);
    return;
  }
  const query = { sort: 'survivals', q: '', page: 1 };
  render(page, html`<section class="masthead"><h1>Toplist</h1><p class="lead">The least dead people on this website.</p></section>
    <section class="band"><form class="filters"><label for="top-q">Find a survivor<input id="top-q" name="q" type="search" autocomplete="off"></label><label for="top-sort">Sort by<select id="top-sort" name="sort">${Object.entries(SORTS).map(([key, [label]]) => html`<option value="${key}">${label}</option>`)}</select></label><button class="button" type="submit">${icon('search')}Search</button><p class="form-note" role="alert"></p></form><div id="top-list"></div></section>`);
  const load = async () => {
    const data = await players(query);
    const [label, value] = SORTS[query.sort];
    const pages = Math.max(1, Math.ceil(data.total / data.size));
    render($('#top-list', page), data.players.length ? html`<ol class="ranks" start="${(data.page - 1) * data.size + 1}">${data.players.map((p, i) => html`<li ${session.state.me?.id === p.id ? html`class="is-me"` : ''}><a href="#player-${p.id}">
        <span class="rank">${(data.page - 1) * data.size + i + 1}</span>${avatar(p.avatar)}<span class="who"><b>${p.name}</b><small>${mood(p.lastOutcome)}. ${p.survivals} survived, ${plural(p.deaths, 'death')}, ${plural(p.achievements, 'achievement')}</small></span>
        <span class="score"><b>${value(p)}</b>${query.sort === 'name' ? '' : html`<small>${label}</small>`}</span></a></li>`)}</ol>
      ${pages > 1 ? html`<div class="pager"><button type="button" class="button ghost" data-page="${data.page - 1}" ${data.page === 1 ? html`disabled` : ''}>Previous</button><span>Page ${data.page} of ${pages}</span><button type="button" class="button ghost" data-page="${data.page + 1}" ${data.page === pages ? html`disabled` : ''}>Next</button></div>` : ''}`
      : html`<p class="lead">${query.q ? 'No survivor goes by that name.' : 'No profiles yet. The first one is on top by default.'}</p>`);
  };
  const form = $('.filters', page);
  onSubmit(form, async (data) => { Object.assign(query, data, { page: 1 }); await load(); });
  $('#top-sort', page).addEventListener('change', () => form.requestSubmit());
  page.addEventListener('click', async (event) => { const b = event.target.closest('[data-page]'); if (b) { query.page = Number(b.dataset.page); await load(); $('#top-list', page).scrollIntoView(); } });
  await load();
}
