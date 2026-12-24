import { $, $$, ago, html, icon, num, plural, render } from '../ui.js';
import { content, session } from '../api.js';
import { oddsText } from '../odds.js';
import { ORDER, WORLDS } from '../worlds.js';
import { fateWheel } from '../fate.js';
import { avatar } from '../art.js';
import * as stage from '../stage.js';

const poster = (id) => new URL(`../../posters/${id}.webp`, import.meta.url).href;

export function deathLine(death) {
  return html`<li><p>${death.playerId ? html`<a href="#player-${death.playerId}">${death.name}</a>` : html`<b>${death.name || 'A guest'}</b>`} died while ${death.while.replace(/\.$/, '')}.</p><p class="small">${death.where}, ${ago(death.at)}</p></li>`;
}

export default async function home(page) {
  const stories = await content('index');
  const achievements = (await content('achievements')).length;
  const byId = Object.fromEntries(stories.map((s) => [s.id, s]));
  const deaths = stories.reduce((n, s) => n + s.deaths, 0);
  const exits = stories.reduce((n, s) => n + s.exits, 0);
  const { feed, me, scenarios } = session.state;
  const played = Object.values(scenarios).reduce((n, s) => n + s.plays, 0);

  render(page, html`
    <section class="hero">
      <div class="hero-text"></div>
      <div class="reel" role="group" aria-label="Choose a scenario">${ORDER.map((id) => html`
        <button type="button" data-id="${id}"><img src="${poster(id)}" alt="" width="640" height="360"><span><b>${byId[id].title}</b><small>${byId[id].tag}</small></span></button>`)}</div>
    </section>
    <section class="band fate">
      <div class="wheel"><canvas></canvas></div>
      <div class="fate-text">
        <h2>${num(deaths)} ways to die, ${num(exits)} ways out</h2>
        <p>This is every decision in the game, drawn as one map. You start in the middle of a scenario and work your way outwards, room by room.</p>
        <ul class="key"><li><i class="dot died"></i>A choice that kills you</li><li><i class="dot safe"></i>A way out</li><li><i class="dot spark"></i>Someone choosing at random, right now</li></ul>
        <p class="tally" aria-live="off"><b id="tally-runs">0</b> random runs since you opened this page. <span id="tally-died">0 died</span>, <span id="tally-safe">0 made it out</span>.</p>
      </div>
    </section>
    <section class="band split">
      <div>
        <h2>Latest deaths</h2>
        ${feed.length ? html`<ol class="feed">${feed.slice(0, 7).map((d) => deathLine({ ...d, where: byId[d.storyId]?.title }))}</ol>` : html`<p class="lead">Nobody has died here yet. You could be the first.</p>`}
      </div>
      <div class="invite">
        ${me ? html`${avatar(me.avatar)}<h2>${me.local ? 'Your record so far' : `${me.name}, so far`}</h2>
          <p>${me.stats.plays ? html`You have survived ${num(me.stats.survivals)} of ${plural(me.stats.plays, 'run')} and earned ${plural(me.achievements.length, 'achievement')}.` : 'No runs yet. Your record is spotless, for the next few clicks.'}</p>
          <a class="button ghost" href="#profile">Open your profile</a>`
    : html`<div class="faces">${['general-02', 'special-01', 'scenario-mars'].map((a) => avatar(a))}</div><h2>Keep your record</h2>
          <p>With a survivor profile your runs count on the toplist, and you collect ${achievements} achievements and the portraits that come with them. Playing without one works too.</p>
          <button class="button ghost js-sign-in" type="button">Create a profile</button>`}
        ${played ? html`<p class="small">${plural(played, 'run')} started ${session.online ? 'by everyone so far' : 'on this device so far'}.</p>` : ''}
      </div>
    </section>`);

  const text = $('.hero-text', page);
  const pick = (id, first) => {
    const story = byId[id];
    stage.show(id, 'home', { prog: 0.12, danger: 0.12, end: 0 });
    $$('.reel button', page).forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === id));
    render(text, html`
      <h1>Try to survive <span>${WORLDS[id].phrase}</span></h1>
      <p class="lead">${story.summary}</p>
      <dl class="figures"><div><dt>Survive by chance</dt><dd>${oddsText(story.odds)}</dd></div><div><dt>Ways to die</dt><dd>${story.deaths}</dd></div><div><dt>Ways out</dt><dd>${story.exits}</dd></div></dl>
      <a class="button big" href="#play-${id}">${icon('play')}Start the run</a>`);
    if (!first) text.classList.remove('is-in');
    requestAnimationFrame(() => requestAnimationFrame(() => text.classList.add('is-in')));
  };
  page.addEventListener('click', (event) => {
    const button = event.target.closest('.reel button');
    if (!button) return;
    pick(button.dataset.id);
    button.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  });
  pick(stage.current, true);
  text.classList.add('is-in');

  let stop;
  page.addEventListener('shown', () => {
    stage.watch($('.hero', page));
    const on = $(`.reel [data-id="${stage.current}"]`, page);
    on.parentElement.scrollLeft = on.offsetLeft - (innerWidth - on.offsetWidth) / 2;
    stop = fateWheel($('.wheel canvas', page), ORDER.map((id) => byId[id]), ({ runs, died, survived }) => {
      $('#tally-runs', page).textContent = num(runs);
      $('#tally-died', page).textContent = `${num(died)} died`;
      $('#tally-safe', page).textContent = `${num(survived)} made it out`;
    });
    // Compile the other worlds while the player reads, so switching is instant.
    ORDER.forEach((id, k) => setTimeout(() => page.isConnected && stage.preload(id), 2500 + k * 900));
  }, { once: true });
  return () => stop?.();
}
