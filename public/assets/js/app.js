/** Entry point: routing, rendering and event delegation. */
import {
  init, subscribe, emit, ui, runs, next, playAll, reset, advance, tryMessage, alarmDone, alarmSnooze,
} from './state.js';
import { renderLive } from './views/live.js';
import { renderAlerts, alertCount } from './views/alerts.js';
import { renderQueue } from './views/queue.js';
import { renderAutomation } from './views/automation.js';
import { toast } from './ui.js';

const VIEWS = { live: renderLive, alerts: renderAlerts, queue: renderQueue, automation: renderAutomation };
const app = document.getElementById('app');
let leaveTimer = 0;

function paint(mode = 'enter') {
  app.innerHTML = VIEWS[ui.tab]();
  document.body.classList.remove('is-live');
  document.querySelectorAll('.nav a[data-tab]').forEach((a) => a.classList.toggle('is-active', a.dataset.tab === ui.tab));
  const count = alertCount();
  const badge = document.getElementById('alert-count');
  badge.hidden = count === 0;
  badge.textContent = String(count);
  app.classList.remove('view-enter', 'view-soft');
  if (mode === 'none') return;
  // Force a reflow so enter / soft animations restart cleanly.
  void app.offsetWidth;
  app.classList.add(mode === 'soft' ? 'view-soft' : 'view-enter');
}

function render() {
  const tabChanged = app.dataset.tab !== ui.tab;
  app.dataset.tab = ui.tab;

  if (!app.dataset.ready) {
    paint('enter');
    app.dataset.ready = '1';
    return;
  }

  // Fade only when switching top-level views; signal updates stay light.
  if (tabChanged) {
    window.clearTimeout(leaveTimer);
    app.classList.add('view-leave');
    leaveTimer = window.setTimeout(() => {
      app.classList.remove('view-leave');
      paint('enter');
    }, 140);
    return;
  }

  paint('soft');
}

function route() {
  const tab = location.hash.slice(1);
  ui.tab = VIEWS[tab] ? tab : 'live';
  ui.drawer = null;
  render();
}

const ACTIONS = {
  lead: (el) => { ui.lead = el.dataset.id; emit(); },
  next, playall: playAll, reset,
  adv: (el) => advance(Number(el.dataset.ms)),
  'select-ev': (el) => { ui.selected[ui.lead] = el.dataset.id; emit(); },
  'al-done': (el) => alarmDone(el.dataset.id),
  'al-snooze': (el) => alarmSnooze(el.dataset.id),
  'al-filter': (el) => { ui.alertFilter = el.dataset.f; emit(); },
  'open-lead': (el) => {
    if (runs[el.dataset.id]) { ui.lead = el.dataset.id; location.hash = '#live'; }
    else { ui.drawer = el.dataset.id; location.hash = '#queue'; render(); }
  },
  'q-mode': (el) => { ui.queueMode = el.dataset.mode; emit(); },
  'q-open': (el) => {
    if (runs[el.dataset.id]) { ui.lead = el.dataset.id; location.hash = '#live'; return; }
    ui.drawer = el.dataset.id; emit();
  },
  'drawer-close': () => { ui.drawer = null; emit(); },
  copy: async (el) => {
    const text = document.getElementById(el.dataset.target)?.textContent ?? '';
    try { await navigator.clipboard.writeText(text); toast({ title: 'Copied' }); } catch { toast({ title: 'Copy failed', detail: 'Select the text and copy it manually.' }); }
  },
};

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'FORM') return;
  // The drawer backdrop closes on a click outside the panel only.
  if (el.classList.contains('drawer') && e.target !== el) return;
  const fn = ACTIONS[el.dataset.action];
  if (fn) fn(el);
});

app.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target.closest('[data-action="select-ev"], [data-action="q-open"]');
  if (el) { e.preventDefault(); ACTIONS[el.dataset.action](el); }
});

app.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-action="try"]');
  if (!form) return;
  e.preventDefault();
  const text = form.elements.text.value.trim();
  if (text) tryMessage(text, form.elements.source.value);
});

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.drawer) { ui.drawer = null; emit(); } });

subscribe(render);
window.addEventListener('hashchange', route);
init().then(route);
