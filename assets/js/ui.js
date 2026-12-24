import { ICONS } from './icons.js';

class Safe { constructor(value) { this.value = value; } toString() { return this.value; } }
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const show = (value) => {
  if (value instanceof Safe) return value.value;
  if (Array.isArray(value)) return value.map(show).join('');
  if (value === null || value === undefined || value === false) return '';
  return String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);
};

/** Template tag: everything interpolated is escaped unless it is html`` itself. */
export const html = (parts, ...values) => new Safe(parts.reduce((out, part, i) => out + part + (i < values.length ? show(values[i]) : ''), ''));
export const raw = (value) => new Safe(value);
export const render = (el, markup) => { el.innerHTML = show(markup); return el; };
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export const icon = (name) => raw(`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`);
export const num = (value) => Number(value || 0).toLocaleString('en');
export const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '–');
export const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
export const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export function ago(iso) {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 90) return 'just now';
  if (s < 5400) return `${Math.round(s / 60)} minutes ago`;
  if (s < 129600) return plural(Math.round(s / 3600), 'hour') + ' ago';
  if (s < 2592000) return plural(Math.round(s / 86400), 'day') + ' ago';
  return day(iso);
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode */ } };
export const recall = (key) => { try { return localStorage.getItem(key); } catch { return null; } };

export function toast(markup) {
  const item = document.createElement('div');
  item.className = 'toast';
  render(item, markup);
  $('#toasts').append(item);
  setTimeout(() => { item.classList.add('is-leaving'); setTimeout(() => item.remove(), 400); }, 5200);
}

/** Opens a modal dialog and resolves with the button value that closed it ('' when dismissed). */
export function dialog(markup, setup) {
  return new Promise((resolve) => {
    const el = document.createElement('dialog');
    render(el, html`<button class="dialog-close" type="button" value="" aria-label="Close">${icon('x')}</button>${markup}`);
    document.body.append(el);
    const close = (value) => { el.close(); el.remove(); resolve(value); };
    el.addEventListener('cancel', (event) => { event.preventDefault(); close(''); });
    el.addEventListener('click', (event) => {
      if (event.target === el) close('');
      const button = event.target.closest('button[value]');
      if (button && button.type === 'button') close(button.value);
    });
    setup?.(el, close);
    el.showModal();
  });
}

/** Wires a form to an async action: shows the error text, blocks double sends. */
export function onSubmit(form, action) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.submitter || $('button[type=submit]', form);
    const note = $('.form-note', form);
    button.disabled = true;
    if (note) note.textContent = '';
    try { await action(Object.fromEntries(new FormData(form)), button); } catch (error) { if (note) note.textContent = error.message; else toast(html`${error.message}`); }
    button.disabled = false;
  });
}
