import { $, $$, calm, dialog, html, icon, num, percent, plural, render, toast } from '../ui.js';
import { content, finishRun, heat, refresh, session, startRun } from '../api.js';
import { aliveCurve, oddsText, sceneOrder, stepsToSafety } from '../odds.js';
import { WORLDS } from '../worlds.js';
import { heartline, runMap } from '../fate.js';
import { medal } from '../art.js';
import { guard, reload } from '../main.js';
import * as stage from '../stage.js';
import * as sound from '../sound.js';

let over = null;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const shuffled = (list) => list.map((item) => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);

async function celebrate(ids) {
  if (!ids.length) return;
  const catalog = await content('achievements');
  ids.forEach((id, k) => setTimeout(() => {
    const item = catalog.find((a) => a.id === id);
    if (!item) return;
    sound.cue('badge');
    toast(html`${medal(item, session.state.rarities[id] || item.rarity)}<span><b>${item.title}</b>${item.description}</span>`);
  }, k * 700));
}

export async function play(page, id, here) {
  if (!WORLDS[id]) { location.hash = '#home'; return null; }
  const story = await content(`stories/${id}`);
  const safety = stepsToSafety(story.scenes);
  const start = story.start[Math.floor(Math.random() * story.start.length)];
  const run = { id, start, path: [], visited: [start], log: [], token: null };
  let at = start; let prog = 0; let busy = false; let ended = false;

  render(page, html`
    <section class="play">
      <div class="play-bar">
        <p><b>${story.title}</b><span id="count"></span></p>
        <canvas class="heart" aria-hidden="true"></canvas>
        <button type="button" class="round" id="sound" aria-label="Sound" aria-pressed="${!sound.muted}">${icon(sound.muted ? 'volume-x' : 'volume-2')}</button>
        <button type="button" class="round" id="leave" aria-label="Leave the run">${icon('x')}</button>
      </div>
      <div class="panel" aria-live="polite"></div>
    </section>`);
  const panel = $('.panel', page);
  const heart = heartline($('.heart', page));

  const mood = () => {
    const { choices } = story.scenes[at];
    const deadly = choices.filter((c) => story.scenes[c.next].end === 'died').length / choices.length;
    const left = safety[at];
    if (left !== Infinity) prog = run.path.length / (run.path.length + left);
    const danger = Math.min(1, 0.08 + 0.45 * prog + 0.32 * deadly + (left === Infinity ? 0.2 : 0));
    heart.state.danger = danger;
    sound.setDanger(danger);
    stage.set({ prog, danger, end: 0 });
  };

  const scene = (result) => {
    const { title, text, choices } = story.scenes[at];
    $('#count', page).textContent = `Choice ${run.path.length + 1}`;
    run.shown = shuffled(choices.map((choice, index) => ({ choice, index })));
    render(panel, html`<div class="scene">
      ${result ? html`<p class="result">${result}</p>` : ''}
      <h1 tabindex="-1">${title}</h1>
      <p class="story">${text}</p>
      <ol class="choices">${run.shown.map(({ choice, index }, k) => html`<li><button type="button" data-choice="${index}"><kbd>${k + 1}</kbd><span><b>${choice.label}</b>${choice.text}</span></button></li>`)}</ol>
    </div>`);
    mood();
    if (result) { scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); $('h1', panel).focus({ preventScroll: true }); }
  };

  const finish = async (end) => {
    ended = true;
    guard.ask = null;
    const { token } = await run.token;
    const { unlocked } = await finishRun(token, run.path, { last: at, outcome: end });
    const [ends] = await Promise.all([heat(id), refresh()]);
    return { unlocked, ends };
  };

  const choose = async (index) => {
    if (busy || ended) return;
    busy = true;
    const choice = story.scenes[at].choices[index];
    sound.cue('choose');
    if (!run.token) {
      // The run counts from the first decision on.
      run.token = startRun(id, start);
      run.token.then(({ unlocked }) => celebrate(unlocked), () => {});
      guard.ask = askToLeave;
    }
    panel.classList.add('is-leaving');
    $(`[data-choice="${index}"]`, panel)?.classList.add('is-chosen');
    run.path.push(index);
    run.log.push({ room: story.scenes[at].title, label: choice.label, result: choice.result });
    at = choice.next;
    run.visited.push(at);
    await wait(calm() ? 0 : 320);
    if (!here()) return;
    panel.classList.remove('is-leaving');
    const { end } = story.scenes[at];
    if (!end) { scene(choice.result); busy = false; return; }

    // The last decision gets a moment of its own.
    const saved = finish(end).then((data) => ({ data }), (error) => ({ error }));
    $('#count', page).textContent = '';
    render(panel, html`<div class="scene beat"><p>${choice.result}</p></div>`);
    if (end === 'died') { stage.set({ danger: 1 }); heart.state.danger = 1; }
    await wait(calm() ? 900 : 1900);
    if (!here()) return;
    heart.state.dead = end === 'died';
    sound.cue(end);
    stage.set({ end: end === 'died' ? -1 : 1, danger: end === 'died' ? 0.5 : 0, prog: end === 'died' ? prog : 1 });
    render(panel, html`<div class="scene verdict"><h1>${end === 'died' ? 'You died' : 'You survived'}</h1></div>`);
    const [{ data, error }] = await Promise.all([saved, wait(calm() ? 400 : 1500)]);
    if (!here()) return;
    over = { run, story, end, ends: data?.ends || {}, unlocked: data?.unlocked || [], lost: error?.message };
    try { history.replaceState(null, '', '#run-over'); } catch { /* sandboxed page */ }
    reload();
  };

  const abandon = async () => {
    ended = true;
    guard.ask = null;
    if (!run.token) return;
    try {
      const { token } = await run.token;
      const { unlocked } = await finishRun(token, run.path, { abandoned: true, last: at });
      await refresh();
      celebrate(unlocked);
    } catch (error) { toast(html`${error.message}`); }
  };

  const askToLeave = async () => {
    if (ended) return true;
    const answer = await dialog(html`<h2>Leave the run?</h2><p>${WORLDS[id].leave}</p><p class="small">Leaving now counts as a death.</p>
      <div class="row"><button class="button" type="button" value="" autofocus>Keep going</button><button class="button ghost" type="button" value="again">Die and restart</button><button class="button ghost" type="button" value="leave">Die and leave</button></div>`);
    if (!answer) return false;
    await abandon();
    if (answer === 'again') { reload(); return false; }
    return true;
  };

  const keys = (event) => {
    if (document.querySelector('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^[1-9]$/.test(event.key) && run.shown[event.key - 1] && !busy) choose(run.shown[event.key - 1].index);
    if (event.key === 'Escape') { event.preventDefault(); $('#leave', page)?.click(); }
  };
  const closing = () => {
    if (ended || !run.token) return;
    ended = true;
    run.token.then(({ token }) => finishRun(token, run.path, { abandoned: true, last: at })).catch(() => {});
  };
  page.addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.choice) choose(Number(button.dataset.choice));
    if (button.id === 'sound') { sound.setMuted(!sound.muted); button.setAttribute('aria-pressed', !sound.muted); render(button, icon(sound.muted ? 'volume-x' : 'volume-2')); }
    if (button.id === 'leave') { if (!run.token) location.hash = '#home'; else if (await askToLeave()) location.hash = '#home'; }
  });
  addEventListener('keydown', keys);
  addEventListener('pagehide', closing);
  stage.show(id, 'play', { prog: 0, danger: 0.1, end: 0 });
  sound.play(id);
  scene();
  page.addEventListener('shown', () => stage.watch($('.play', page)), { once: true });
  return () => { ended = true; heart.stop(); if (!over || over.run !== run) sound.stop(); removeEventListener('keydown', keys); removeEventListener('pagehide', closing); };
}

export async function runOver(page) {
  if (!over) { location.hash = '#home'; return null; }
  const { run, story, end, ends, unlocked, lost } = over;
  const [index, catalog] = await Promise.all([content('index'), content('achievements')]);
  const entry = index.find((s) => s.id === story.id);
  const names = sceneOrder(story.scenes, story.start);
  const node = Object.fromEntries(names.map((name, i) => [name, i]));
  const last = story.scenes[run.visited.at(-1)];
  const steps = run.path.length;
  const died = end === 'died';
  const all = session.state.scenarios[story.id];
  const finished = all.ends.reduce((n, [, , c]) => n + c, 0);
  const average = finished ? all.ends.reduce((n, [s, , c]) => n + s * c, 0) / finished : 0;
  const alive = aliveCurve(story.scenes, story.start);
  const chance = died ? alive[steps - 1] : entry.odds;
  const mine = run.visited.map((name) => node[name]);
  const heatByNode = Object.fromEntries(Object.entries(ends).filter(([name]) => name in node).map(([name, n]) => [node[name], n]));
  const next = index[(index.findIndex((s) => s.id === story.id) + 1) % index.length];
  const where = session.online ? 'of everyone here' : 'on this device';

  render(page, html`
    <section class="hero outcome ${died ? 'is-dead' : 'is-safe'}">
      <div class="hero-text is-in">
        <h1 tabindex="-1">${died ? 'You died' : 'You survived'}</h1>
        <h2>${last.title}</h2>
        <p class="story">${last.text}</p>
        <p class="result">${last.ending}</p>
        <dl class="figures">
          <div><dt>Choices you made</dt><dd>${steps}</dd></div>
          <div><dt>${died ? 'Random runs that get this far' : 'Random runs that get out'}</dt><dd>${oddsText(chance)}</dd></div>
          <div><dt>Survival rate ${where}</dt><dd>${percent(all.survivals, all.survivals + all.deaths)}</dd></div>
        </dl>
        ${unlocked.length ? html`<ul class="earned" aria-label="New achievements">${unlocked.map((a) => { const item = catalog.find((x) => x.id === a); return html`<li>${medal(item, session.state.rarities[a] || item.rarity)}<span><b>${item.title}</b>${item.description}</span></li>`; })}</ul>` : ''}
        <div class="row"><a class="button big" href="#play-${story.id}">${icon('rotate-ccw')}${died ? 'Try again' : 'Do it again'}</a><a class="button big ghost" href="#home">Other scenarios</a></div>
        ${lost ? html`<p class="small">This run could not be saved: ${lost}</p>` : ''}
      </div>
    </section>
    <section class="band">
      <h2>${died ? 'Where it went wrong' : 'How you got out'}</h2>
      <p class="lead">${story.title} has ${entry.rooms} rooms, ${entry.deaths} ways to die and ${plural(entry.exits, 'way')} out. The bright line is you. ${finished > 1 ? html`Bigger red dots took more people. The average run ends after ${average.toFixed(1)} choices.` : 'More red dots grow here as more runs end.'}</p>
      <div class="map scroll" tabindex="0" role="group" aria-label="Map of your run"></div>
      <p class="map-note small" id="map-note">Tap a dot to see how many runs ended there.</p>
      <ul class="key"><li><i class="dot died"></i>Death</li><li><i class="dot safe"></i>Way out</li><li><i class="dot room"></i>Room</li></ul>
    </section>
    <section class="band">
      <h2>Your decisions</h2>
      <ol class="log">${run.log.map(({ room, label, result }) => html`<li><span class="small">${room}</span><b>${label}</b><p>${result}</p></li>`)}</ol>
      ${session.online && !session.state.me ? html`<p class="lead">You played as a guest. Sign in before the next run and it counts for your profile.</p><button type="button" class="button ghost js-sign-in">Sign in or create a profile</button>` : ''}
      <a class="next" href="#play-${next.id}"><img src="${new URL(`../../posters/${next.id}.webp`, import.meta.url).href}" alt="" width="640" height="360" loading="lazy"><span>Next, try to survive<b>${WORLDS[next.id].phrase}</b></span>${icon('arrow-right')}</a>
    </section>`);

  const map = $('.map', page);
  const draw = () => {
    map.innerHTML = runMap(entry, mine, heatByNode, map.clientWidth, { end: died ? 'You died here' : 'You got out here', aria: `Decision map of ${story.title}. You made ${steps} choices and ${died ? 'died' : 'survived'}.` });
  };
  let width = 0;
  const sizes = new ResizeObserver(() => { if (map.clientWidth !== width) { width = map.clientWidth; draw(); } });
  const tell = (event) => {
    const hit = event.target.closest('[data-node]');
    $$('.is-on', map).forEach((e) => e.classList.remove('is-on'));
    if (!hit) return;
    hit.classList.add('is-on');
    const i = Number(hit.dataset.node);
    const n = Number(hit.dataset.count);
    const target = story.scenes[names[i]];
    const own = mine.includes(i);
    $('#map-note', page).textContent = own && !target.end ? `You were here: ${target.title}.`
      : `${own ? `${target.title}, your ending. ` : ''}${n ? `${plural(n, 'run')} ended here${session.online ? '' : ' on this device'}.` : 'Nobody has ended up here yet.'}`;
  };
  map.addEventListener('pointerover', tell);
  map.addEventListener('click', tell);
  stage.show(story.id, 'result', died ? { end: -1, danger: 0.3 } : { end: 1, danger: 0, prog: 1 });
  page.addEventListener('shown', () => { stage.watch($('.hero', page)); sizes.observe(map); if (unlocked.length) sound.cue('badge'); }, { once: true });
  return () => { sizes.disconnect(); sound.stop(); };
}
