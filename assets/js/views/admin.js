import { $, ago, day, dialog, html, icon, num, onSubmit, plural, render, toast } from '../ui.js';
import { admin, adminOverview, content, refresh, session } from '../api.js';
import { avatar, RARITIES } from '../art.js';
import * as stage from '../stage.js';

export default async function adminPage(page) {
  stage.show(stage.current, 'page');
  page.addEventListener('shown', () => stage.watch($('.masthead', page)), { once: true });
  if (!session.state.me?.isAdmin) {
    render(page, html`<section class="masthead"><h1>Admin</h1><p class="lead">This door is locked, and unlike the others it is not trying to kill you.</p></section><section class="band empty"><p>Sign in with an admin account to open it.</p></section>`);
    return;
  }
  const query = { q: '', page: 1 };
  const catalog = await content('achievements');
  let data;
  render(page, html`<section class="masthead"><h1>Admin</h1><p class="lead">Players, death feed and achievement rarity.</p></section>
    <section class="band"><dl class="figures wide" id="adm-counts"></dl></section>
    <section class="band"><h2>Players</h2><form class="filters" id="adm-search"><label for="adm-q">Name or email<input id="adm-q" name="q" type="search" autocomplete="off"></label><button class="button" type="submit">${icon('search')}Search</button><p class="form-note" role="alert"></p></form><ul class="admin-list" id="adm-players"></ul></section>
    <section class="band"><h2>Death feed</h2><p class="lead">Hidden entries disappear from the home page and from the player's profile. The statistics keep them.</p><ul class="admin-list" id="adm-feed"></ul></section>
    <section class="band"><h2>Achievement rarity</h2><ul class="rarity-list">${catalog.map((a) => html`<li><span class="medal medal-${session.state.rarities[a.id] || a.rarity}">${icon(a.icon)}</span><label for="rar-${a.id}"><b>${a.title}</b><small>${a.description}</small><select id="rar-${a.id}" data-achievement="${a.id}">${RARITIES.map((r) => html`<option ${r === (session.state.rarities[a.id] || a.rarity) ? html`selected` : ''}>${r}</option>`)}</select></label></li>`)}</ul></section>`);

  const load = async () => {
    data = await adminOverview(query);
    const c = data.counts;
    render($('#adm-counts', page), html`${[['Players', c.players], ['New this week', c.newPlayers], ['Runs, last 24 hours', c.runsToday], ['Runs in total', c.runs], ['Never finished', c.unfinished]].map(([k, v]) => html`<div><dt>${k}</dt><dd>${num(v)}</dd></div>`)}`);
    const pages = Math.max(1, Math.ceil(data.total / 25));
    render($('#adm-players', page), html`${data.players.map((p) => html`<li data-id="${p.id}" class="${p.bannedAt ? 'is-banned' : ''}">${avatar(p.avatar)}<div><b>${p.name}</b>${p.isAdmin ? ' (admin)' : ''}<p class="small">${p.email || 'no email'}${p.google ? ', signs in with Google' : ''}. ${plural(p.plays, 'run')}${p.lastRun ? `, last ${ago(p.lastRun)}` : ''}. Joined ${day(p.createdAt)}.</p>${p.bannedAt ? html`<p class="small">Banned ${ago(p.bannedAt)}${p.banReason ? `: ${p.banReason}` : ''}</p>` : ''}${p.note ? html`<p class="small">Note: ${p.note}</p>` : ''}</div>
      ${p.isAdmin ? '' : html`<div class="row"><button type="button" data-do="note">${icon('pencil')}Note</button><button type="button" data-do="rename">${icon('user')}Rename</button>${p.google ? '' : html`<button type="button" data-do="password">${icon('key-round')}New password</button>`}<button type="button" data-do="ban">${icon('ban')}${p.bannedAt ? 'Lift ban' : 'Ban'}</button><button type="button" data-do="delete" class="danger">${icon('trash-2')}Delete</button></div>`}</li>`)}
      ${pages > 1 ? html`<li class="pager"><button type="button" class="button ghost" data-page="${data.page - 1}" ${data.page === 1 ? html`disabled` : ''}>Previous</button><span>Page ${data.page} of ${pages}</span><button type="button" class="button ghost" data-page="${data.page + 1}" ${data.page === pages ? html`disabled` : ''}>Next</button></li>` : ''}${data.players.length ? '' : html`<li>No player matches that.</li>`}`);
    render($('#adm-feed', page), data.feed.length ? html`${data.feed.map((d) => html`<li class="${d.hidden ? 'is-banned' : ''}"><div><b>${d.name || 'A guest'}</b> died while ${d.while}<p class="small">${ago(d.at)}</p></div><div class="row"><button type="button" data-hide="${d.id}" data-hidden="${d.hidden ? '' : '1'}">${icon('eye-off')}${d.hidden ? 'Show again' : 'Hide'}</button></div></li>`)}` : html`<li>Nobody has died yet.</li>`);
  };

  /** A small form in a dialog. Runs the change and reloads the lists. */
  const ask = (title, text, field, button, action, danger) => dialog(html`<h2>${title}</h2><p>${text}</p><form>${field ? html`<label for="adm-value">${field.label}<input id="adm-value" name="value" value="${field.value || ''}" maxlength="${field.max}" autocomplete="off" ${field.optional ? '' : html`required`}></label>` : ''}<p class="form-note" role="alert"></p><button class="button ${danger ? 'danger' : ''}" type="submit">${button}</button></form>`,
    (el, close) => onSubmit($('form', el), async ({ value }) => { const result = await action(value); await load(); close('done'); if (result?.password) await dialog(html`<h2>New password for ${title.replace('New password for ', '')}</h2><p>It is shown only now. Pass it on in a safe way, and ask the player to keep it private.</p><p><code class="secret">${result.password}</code></p>`); }));
  const actions = {
    note: (p) => ask(`Note on ${p.name}`, 'Only admins see this.', { label: 'Note', value: p.note, max: 500, optional: true }, 'Save note', (note) => admin('note', { id: p.id, note })),
    rename: (p) => ask(`Rename ${p.name}`, 'For names that should not be on the toplist.', { label: 'New name', value: p.name, max: 24 }, 'Rename', (name) => admin('rename', { id: p.id, name })),
    password: (p) => ask(`New password for ${p.name}`, 'The old password stops working and the player is signed out everywhere.', null, 'Set a new password', () => admin('password', { id: p.id })),
    ban: (p) => (p.bannedAt ? ask(`Lift the ban on ${p.name}?`, 'The player can sign in again and returns to the toplist.', null, 'Lift ban', () => admin('ban', { id: p.id, ban: false }))
      : ask(`Ban ${p.name}?`, 'The player is signed out and disappears from the toplist and the death feed.', { label: 'Reason, shown at sign-in', max: 200, optional: true }, 'Ban', (reason) => admin('ban', { id: p.id, ban: true, reason }), true)),
    delete: (p) => ask(`Delete ${p.name}?`, 'The profile is deleted for good. The runs stay in the statistics without a name.', { label: `Type ${p.name} to confirm`, max: 24 }, 'Delete', (name) => admin('delete', { id: p.id, name }), true)
  };

  page.addEventListener('click', async (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    try {
      if (b.dataset.do) await actions[b.dataset.do](data.players.find((p) => p.id === Number(b.closest('li').dataset.id)));
      if (b.dataset.hide) { await admin('hide', { id: Number(b.dataset.hide), hidden: b.dataset.hidden === '1' }); await load(); await refresh(); }
      if (b.dataset.page) { query.page = Number(b.dataset.page); await load(); }
    } catch (error) { toast(html`${error.message}`); }
  });
  page.addEventListener('change', async (event) => {
    const { achievement } = event.target.dataset;
    if (!achievement) return;
    try { await admin('rarity', { achievement, rarity: event.target.value }); await refresh(); event.target.closest('li').firstElementChild.className = `medal medal-${event.target.value}`; toast(html`<span><b>Saved</b>That achievement is now ${event.target.value}.</span>`); } catch (error) { toast(html`${error.message}`); }
  });
  onSubmit($('#adm-search', page), async ({ q }) => { query.q = q; query.page = 1; await load(); });
  await load();
}
