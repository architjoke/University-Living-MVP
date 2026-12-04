/** Alerts and follow-ups across all leads, with deadline state from each lead's clock. */
import { formatIST, formatDuration } from '/shared/engine/index.js';
import { allAlarms, ui } from '../state.js';
import { esc } from '../ui.js';

const TYPE = { hot: 'Hot lead', competitor: 'Competitor', blocker: 'Blocker', promise: 'Promise', stage: 'Stage message', cooling: 'Cooling' };
const GROUPS = [
  ['escalated', 'Escalated to team lead'],
  ['overdue', 'Overdue'],
  ['due_soon', 'Due within the hour'],
  ['upcoming', 'Upcoming'],
  ['done', 'Done'],
  ['closed', 'Closed automatically'],
];
const FILTERS = [['active', 'Open'], ['urgent', 'Overdue and escalated'], ['closed', 'Closed'], ['all', 'All']];
const IN_FILTER = {
  active: (s) => ['escalated', 'overdue', 'due_soon', 'upcoming'].includes(s),
  urgent: (s) => ['escalated', 'overdue'].includes(s),
  closed: (s) => ['done', 'closed'].includes(s),
  all: () => true,
};

function when(a) {
  switch (a.state) {
    case 'escalated': return `Escalated ${formatDuration(a.now - a.escalateAt)} ago · was due ${formatIST(a.dueAt, { withYear: false })}`;
    case 'overdue': return `Overdue by ${formatDuration(a.now - a.dueAt)} · escalates ${formatIST(a.escalateAt, { withYear: false })}`;
    case 'due_soon':
    case 'upcoming': return `Due in ${formatDuration(a.dueAt - a.now)} · ${formatIST(a.dueAt, { withYear: false })}`;
    default: return `${a.closedNote ?? 'Closed'} · ${formatIST(a.closedAt, { withYear: false })}`;
  }
}

export function alertCount() {
  return allAlarms().filter((a) => ['escalated', 'overdue', 'due_soon'].includes(a.state)).length;
}

export function renderAlerts() {
  const alarms = allAlarms().filter((a) => IN_FILTER[ui.alertFilter](a.state));
  const byState = (s) => alarms.filter((a) => a.state === s).sort((a, b) => a.dueAt - b.dueAt);
  const body = GROUPS.map(([state, label]) => {
    const list = byState(state);
    if (!list.length) return '';
    return `<h2 class="al-group">${esc(label)} · ${list.length}</h2>
      ${list.map((a) => `<article class="card al st-${esc(a.state)}">
        <span class="al__rail" aria-hidden="true"></span>
        <div>
          <div class="al__title">${esc(a.title)}</div>
          <div class="small">${esc(a.detail)}</div>
          <div class="al__meta"><span class="al__state">${esc(TYPE[a.type] ?? a.type)}</span><span>${esc(when(a))}</span><span>Owner ${esc(a.owner)}</span></div>
        </div>
        <div class="al__actions">
          ${a.status === 'open' ? `<button class="btn btn--sm btn--primary" data-action="al-done" data-id="${esc(a.id)}">Done</button>
          <button class="btn btn--sm" data-action="al-snooze" data-id="${esc(a.id)}">Snooze 1 h</button>` : ''}
          <button class="btn btn--sm" data-action="open-lead" data-id="${esc(a.leadId)}">Open lead</button>
        </div>
      </article>`).join('')}`;
  }).join('');

  return `<header class="page-header">
      <div>
        <h1>Alerts and follow-ups</h1>
        <p class="page-header__desc">Hot leads in 5 minutes, competitors in 30, blockers in 4 hours. Missed deadlines escalate to the team lead.</p>
      </div>
      <div class="page-header__actions">
        <div class="filters" role="group" aria-label="Filter alerts">${FILTERS.map(([k, l]) => `<button class="${ui.alertFilter === k ? 'is-active' : ''}" data-action="al-filter" data-f="${k}">${esc(l)}</button>`).join('')}</div>
      </div>
    </header>
    ${body || '<div class="card empty">Nothing here. Play signals or fast-forward the clock on the Live intent tab.</div>'}`;
}
