import { $, $$, dialog, html, onSubmit, raw, render, toast } from '../ui.js';
import { post, session } from '../api.js';
import { reload } from '../main.js';

const field = (id, label, type, extra = '', hint = '') => html`<label for="${id}">${label}<input id="${id}" name="${id.replace(/^\w+-/, '')}" type="${type}" ${raw(extra)} required>${hint ? html`<small>${hint}</small>` : ''}</label>`;

function google(el, close) {
  const id = session.state.googleClientId;
  if (!id) return;
  const box = $('.google', el);
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.onload = () => {
    window.google.accounts.id.initialize({ client_id: id, callback: async ({ credential }) => {
      try { await post('google', { credential }); close('in'); } catch (error) { $('.form-note', el).textContent = error.message; }
    } });
    window.google.accounts.id.renderButton(box, { theme: 'filled_black', size: 'large', width: 280 });
  };
  script.onerror = () => { box.textContent = 'Google sign-in did not load.'; };
  document.head.append(script);
}

export async function signIn(tab = 'in') {
  if (!session.online) return;
  const done = await dialog(html`<h2></h2><div class="tabs" role="group"><button type="button" data-tab="in">Sign in</button><button type="button" data-tab="new">New profile</button></div><form></form><div class="google"></div>`, (el, close) => {
    const form = $('form', el);
    const open = (name) => {
      $$('.tabs button', el).forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === name));
      $('h2', el).textContent = name === 'in' ? 'Welcome back' : 'Become a survivor';
      render(form, name === 'in'
        ? html`${field('in-who', 'Survivor name or email', 'text', 'autocomplete="username" autocapitalize="none"')}${field('in-password', 'Password', 'password', 'autocomplete="current-password"')}<p class="form-note" role="alert"></p><button class="button" type="submit">Sign in</button>`
        : html`${field('new-name', 'Survivor name', 'text', 'autocomplete="nickname" minlength="3" maxlength="24"', 'Everyone can see this name. Change it later, once every 30 days.')}${field('new-email', 'Email', 'email', 'autocomplete="email"', 'Only for signing in. Other players never see it.')}${field('new-password', 'Password', 'password', 'autocomplete="new-password" minlength="8"', 'At least 8 characters.')}<p class="form-note" role="alert"></p><button class="button" type="submit">Create profile</button>`);
      form.dataset.route = name === 'in' ? 'login' : 'register';
    };
    el.addEventListener('click', (event) => { const t = event.target.closest('[data-tab]'); if (t) open(t.dataset.tab); });
    onSubmit(form, async (data) => { await post(form.dataset.route, data); close('in'); });
    open(tab);
    google(el, close);
  });
  if (!done) return;
  toast(html`<span><b>Hello, ${session.state.me.name}</b>The scenarios have prepared a chair. It is probably trapped.</span>`);
  reload();
}
