/** UI helpers: escaping, small HTML atoms and toasts. */

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const pill = (group, extra = '') => `<span class="pill g-${esc(group)}">${esc(group)}${extra ? ` · ${esc(extra)}` : ''}</span>`;

const CH_LABEL = { whatsapp: 'WhatsApp', call: 'Call', web: 'Web / app', crm: 'CRM', system: 'System' };
export const channelTag = (ch) => `<span class="ch ch-${esc(ch)}">${esc(CH_LABEL[ch] ?? ch)}</span>`;

const ACTOR_LABEL = { student: 'Student', parent: 'Parent', advisor: 'Advisor', system: 'Automation', counsellor: 'Counsellor' };
export const actorLabel = (a) => ACTOR_LABEL[a] ?? a;

export const initials = (name) => String(name ?? '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

export const maskPhone = (p) => (p ? `${p.slice(0, 6)} ••••• ${p.slice(-3)}` : 'No phone on file');

export const gbp = (n) => (n == null ? '—' : `£${n}/wk`);

/** Toasts: short-lived notices; hot alerts get the red-orange rail and an action. */
export function toast({ title, detail = '', hot = false, action = null }) {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `toast${hot ? ' toast--hot' : ''}`;
  el.innerHTML = `<div class="toast__t">${esc(title)}</div>${detail ? `<div class="toast__d">${esc(detail)}</div>` : ''}`;
  if (action) {
    const btn = document.createElement('button');
    btn.className = 'btn btn--sm';
    btn.style.marginTop = '8px';
    btn.textContent = action.label;
    btn.addEventListener('click', () => { action.run(); el.remove(); });
    el.append(btn);
  }
  host.append(el);
  while (host.children.length > 4) host.firstElementChild.remove();
  const life = hot ? 9000 : 5000;
  setTimeout(() => {
    el.classList.add('toast--out');
    setTimeout(() => el.remove(), 220);
  }, life);
}
