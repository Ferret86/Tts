import { $, html, icon, render } from './ui.js';
import { refresh, session } from './api.js';
import { avatar } from './art.js';
import * as sound from './sound.js';
import { signIn } from './views/account.js';
import home from './views/home.js';
import { play, runOver } from './views/play.js';
import statistics from './views/statistics.js';
import toplist from './views/toplist.js';
import { profile, playerPage } from './views/profile.js';
import admin from './views/admin.js';
import privacy from './views/privacy.js';

const ROUTES = [
  [/^(?:home)?$/, home, 'home'], [/^play-([a-z-]+)$/, play, 'play'], [/^run-over$/, runOver, 'play'],
  [/^statistics$/, statistics, 'statistics'], [/^toplist$/, toplist, 'toplist'], [/^profile$/, profile, 'profile'],
  [/^player-(\d+)$/, playerPage, 'toplist'], [/^admin$/, admin, 'admin'], [/^privacy$/, privacy, 'privacy']
];
const view = $('#view');
let leave = null;
let turn = 0;
let shown = null;
let active = 'home';

/** Changes the address without starting a page change. */
let quiet = false;
export function address(id, push) {
  try { history[push ? 'pushState' : 'replaceState'](null, '', `#${id}`); } catch { if (hash() !== id) { quiet = true; location.hash = id; } }
}
const hash = () => location.hash.slice(1);
/** The page a view is on may ask to stay (a run in progress). */
export const guard = { ask: null };

function chrome() {
  const me = session.state?.me;
  const link = (id, label, symbol) => html`<a href="#${id}" ${active === id ? html`aria-current="page"` : ''}>${icon(symbol)}<span>${label}</span></a>`;
  render($('#nav'), html`
    <a class="brand" href="#home">Try to survive</a>
    <nav aria-label="Main">
      ${link('home', 'Scenarios', 'play')}${link('statistics', 'Statistics', 'activity')}${link('toplist', 'Toplist', 'trophy')}
      ${me ? html`<a href="#profile" class="nav-me" ${active === 'profile' ? html`aria-current="page"` : ''}>${avatar(me.avatar)}<span class="wide-only">${me.local ? 'Profile' : me.name}</span><span class="tab-only">Profile</span></a>`
    : html`<button type="button" id="nav-sign-in">${icon('user')}<span>Sign in</span></button>`}
      ${me?.isAdmin ? link('admin', 'Admin', 'shield') : ''}
    </nav>
    <button type="button" class="round" id="nav-sound" aria-pressed="${!sound.muted}" aria-label="Sound">${icon(sound.muted ? 'volume-x' : 'volume-2')}</button>`);
  render($('#foot'), html`<p>Questions, complaints, last words: <a href="mailto:admin@everythingabout.space">admin@everythingabout.space</a></p><p><a href="#privacy">Privacy</a></p>`);
}

async function go() {
  const route = ROUTES.find(([pattern]) => pattern.test(hash())) || ROUTES[0];
  if (guard.ask && hash() !== shown) {
    const target = hash();
    address(shown);
    if (!(await guard.ask())) return;
    guard.ask = null;
    address(target, true);
    return go();
  }
  const mine = (turn += 1);
  leave?.();
  leave = null;
  shown = hash();
  active = route[2];
  document.body.dataset.view = active;
  chrome();
  const page = document.createElement('div');
  page.className = 'page';
  try {
    if (!session.state) await refresh();
    const done = await route[1](page, hash().match(route[0])?.[1], () => mine === turn);
    if (mine !== turn) { done?.(); return; }
    leave = done || null;
  } catch (error) {
    if (mine !== turn) return;
    console.error(error);
    render(page, html`<section class="band empty"><h1>Something broke before you did</h1><p>${error.message}</p><button class="button" type="button" id="retry">Try again</button></section>`);
    $('#retry', page).onclick = go;
  }
  view.replaceChildren(page);
  scrollTo(0, 0);
  view.focus({ preventScroll: true });
  page.dispatchEvent(new Event('shown'));
}

addEventListener('hashchange', () => { if (quiet) quiet = false; else go(); });
document.addEventListener('click', async (event) => {
  if (event.target.closest('#nav-sound')) { sound.setMuted(!sound.muted); chrome(); }
  if (event.target.closest('#nav-sign-in, .js-sign-in')) await signIn();
  // A second click on the link of the page you are on starts it afresh.
  const link = event.target.closest('a[href^="#"]');
  if (link && link.hash === location.hash && !link.classList.contains('skip')) { event.preventDefault(); go(); }
  if (link?.classList.contains('skip')) { event.preventDefault(); view.focus(); }
});
session.listeners.add(chrome);
export const reload = go;
go();
