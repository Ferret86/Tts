import { $, ago, day, dialog, html, icon, num, onSubmit, percent, plural, render, toast } from '../ui.js';
import { content, player, post, session, setAvatar } from '../api.js';
import { avatar, medal, RARITIES } from '../art.js';
import { reload } from '../main.js';
import { ORDER } from '../worlds.js';
import { signIn } from './account.js';
import * as stage from '../stage.js';

const top = (by, key, titles, none) => { const [best] = Object.entries(by).filter(([, s]) => s[key] > 0).sort((a, b) => b[1][key] - a[1][key]); return best ? titles[best[0]] || none : none; };

async function show(page, id) {
  const [{ player: p, deaths }, index, catalog, avatars] = await Promise.all([player(id), content('index'), content('achievements'), content('avatars')]);
  const own = session.state.me && p.id === session.state.me.id;
  const s = p.stats;
  const titles = Object.fromEntries(index.map((x) => [x.id, x.title]));
  const have = new Map(p.achievements.map((a) => [a.id, a.at]));
  const rarity = (a) => session.state.rarities[a.id] || a.rarity;
  const badges = [...catalog].sort((a, b) => have.has(b.id) - have.has(a.id) || RARITIES.indexOf(rarity(b)) - RARITIES.indexOf(rarity(a)));
  const you = own ? 'You' : p.name;
  const face = avatars.find((a) => a.id === p.avatar);
  const nemesis = top(s.byScenario, 'deaths', titles, '');
  stage.show(index.find((x) => x.title === nemesis)?.id || stage.current, 'page', { prog: 0.3 });

  render(page, html`
    <section class="masthead who-is"><div class="portrait">${avatar(p.avatar, face?.title)}${own ? html`<button type="button" class="round" id="edit-avatar" aria-label="Change portrait">${icon('pencil')}</button>` : ''}</div>
      <div><h1>${p.local ? 'Your record' : p.name}</h1><p class="lead">${s.lastOutcome === 'survived' ? 'Suspiciously alive' : s.lastOutcome === 'died' ? 'Recently flattened' : 'Untested'}. ${p.local ? 'Kept on this device only.' : `Here since ${day(p.createdAt)}.`}</p></div></section>
    <section class="band">
      <dl class="figures wide"><div><dt>Runs</dt><dd>${num(s.plays)}</dd></div><div><dt>Survived</dt><dd>${num(s.survivals)}</dd></div><div><dt>Died</dt><dd>${num(s.deaths)}</dd></div><div><dt>Survival rate</dt><dd>${percent(s.survivals, s.plays)}</dd></div><div><dt>Longest death streak</dt><dd>${num(s.maxDeathStreak)}</dd></div></dl>
      <dl class="traits">
        <div><dt>Favourite</dt><dd>${top(s.byScenario, 'plays', titles, 'No favourite disaster yet')}</dd><p>Started most often.</p></div>
        <div><dt>Nemesis</dt><dd>${nemesis || 'No nemesis yet'}</dd><p>Responsible for the most deaths.</p></div>
        <div><dt>Best route</dt><dd>${top(s.byScenario, 'survivals', titles, 'None so far')}</dd><p>Survived most often.</p></div>
        <div><dt>Panic index</dt><dd>${num(s.choices + 3 * s.deaths)}</dd><p>Choices, plus three points for every death. Deeply unscientific.</p></div>
        <div><dt>Bad idea gap</dt><dd>${num(Math.max(0, s.choices - s.deaths))}</dd><p>Choices that did not become a death certificate.</p></div>
      </dl>
    </section>
    <section class="band"><h2>${plural(have.size, 'achievement')} of ${catalog.length}</h2>
      <ul class="badges">${badges.map((a) => html`<li class="${have.has(a.id) ? '' : 'is-locked'}">${medal(a, rarity(a))}<div><b>${a.title}</b><p>${a.description}</p><small>${rarity(a)}${have.has(a.id) ? `, earned ${day(have.get(a.id))}` : ''}</small></div></li>`)}</ul>
    </section>
    <section class="band split even">
      <div><h2>Last ${deaths.length > 1 ? `${deaths.length} deaths` : 'death'}</h2>${deaths.length ? html`<ol class="feed">${deaths.map((d) => html`<li><p><b>${d.title || 'Walked out'}</b> ${d.ending}</p><p class="small">${titles[d.storyId]}, ${ago(d.at)}</p></li>`)}</ol>` : html`<p class="lead">${you} ${own ? 'have' : 'has'} not died yet. It is early.</p>`}</div>
      <div><h2>By scenario</h2><table class="stack"><thead><tr><th scope="col">Scenario</th><th scope="col">Runs</th><th scope="col">Survived</th><th scope="col">Died</th></tr></thead><tbody>${ORDER.map((x) => { const n = s.byScenario[x] || { plays: 0, survivals: 0, deaths: 0 }; return html`<tr><td data-l="Scenario"><a href="#play-${x}">${titles[x]}</a></td><td data-l="Runs">${num(n.plays)}</td><td data-l="Survived">${num(n.survivals)}</td><td data-l="Died">${num(n.deaths)}</td></tr>`; })}</tbody></table></div>
    </section>
    ${own && !p.local ? html`<section class="band account"><h2>Your account</h2>
      <form id="rename"><label for="acc-name">Survivor name<input id="acc-name" name="name" value="${p.name}" minlength="3" maxlength="24" required ${p.renameLockedUntil ? html`disabled` : ''}><small>${p.renameLockedUntil ? `You can change it again on ${day(p.renameLockedUntil)}.` : 'You can change it once every 30 days.'}</small></label><p class="form-note" role="alert"></p><button class="button ghost" type="submit" ${p.renameLockedUntil ? html`disabled` : ''}>Save name</button></form>
      <p>Signed in ${p.email ? html`as ${p.email}` : ''}${p.google ? ' with Google' : ''}.</p>
      <div class="row"><button type="button" class="button ghost" id="sign-out">${icon('log-out')}Sign out</button><button type="button" class="button ghost danger" id="delete">${icon('trash-2')}Delete account</button></div></section>` : ''}`);
  page.addEventListener('shown', () => stage.watch($('.masthead', page)), { once: true });
  if (!own) return;

  $('#edit-avatar', page).onclick = async () => {
    const pick = await dialog(html`<h2>Choose a portrait</h2><div class="gallery">${avatars.map((a) => { const locked = a.unlock && !have.has(a.unlock); return html`<button type="button" value="${a.id}" ${locked ? html`disabled` : ''} aria-pressed="${a.id === p.avatar}">${avatar(a.id)}<b>${a.title}</b><small>${locked ? html`${icon('lock')}${catalog.find((c) => c.id === a.unlock)?.description}` : ''}</small></button>`; })}</div>`);
    if (!pick) return;
    try { await setAvatar(pick); reload(); } catch (error) { toast(html`${error.message}`); }
  };
  if (p.local) return;
  onSubmit($('#rename', page), async (data) => { await post('rename', data); toast(html`<span><b>New name, same luck</b>You are now ${session.state.me.name}.</span>`); reload(); });
  $('#sign-out', page).onclick = async () => { await post('logout'); location.hash = '#home'; };
  $('#delete', page).onclick = async () => {
    const gone = await dialog(html`<h2>Delete your account?</h2><p>Your profile, achievements and email are deleted for good. Your runs stay in the scenario statistics without your name.</p><form><label for="del-name">Type ${p.name} to confirm<input id="del-name" name="name" autocomplete="off" required></label><p class="form-note" role="alert"></p><button class="button danger" type="submit">Delete my account</button></form>`,
      (el, close) => onSubmit($('form', el), async (data) => { await post('delete-account', data); close('gone'); }));
    if (gone) location.hash = '#home';
  };
}

export async function profile(page) {
  if (session.state.me) return show(page, session.state.me.id);
  stage.show(stage.current, 'page');
  render(page, html`<section class="masthead"><h1>Your profile</h1><p class="lead">You are playing as a guest, which is a dignified way to die too.</p></section><section class="band empty"><p class="lead">With a profile, every run counts for your record, your place on the toplist and your achievements.</p><div class="row"><button type="button" class="button js-sign-in">Sign in</button><button type="button" class="button ghost" id="new">Create a profile</button></div></section>`);
  $('#new', page).onclick = () => signIn('new');
  page.addEventListener('shown', () => stage.watch($('.masthead', page)), { once: true });
}
export const playerPage = (page, id) => show(page, Number(id));
