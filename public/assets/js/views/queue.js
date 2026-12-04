/** Advisor queue: intent-ranked versus first-come, across live and snapshot leads. */
import { createLeadState, rankQueue, viewLead, STAGE_LABEL } from '/shared/engine/index.js';
import { SAMPLE_LEADS, QUEUE_NOW } from '/shared/data/sampleLeads.js';
import { runs, ui } from '../state.js';
import { esc, pill } from '../ui.js';
import { renderProfile } from './profile.js';

const snapshot = SAMPLE_LEADS.map((seed) => createLeadState(seed, QUEUE_NOW));

function rows() {
  const live = Object.values(runs).map((r) => ({ profile: r.state.profile, score: r.state.score, state: r.state, live: true }));
  const samples = snapshot.map((s) => ({ profile: s.profile, score: s.score, state: s, live: false }));
  return rankQueue([...live, ...samples], ui.queueMode);
}

export function findLeadState(id) {
  return runs[id]?.state ?? snapshot.find((s) => s.profile.id === id) ?? null;
}

export function renderQueue() {
  const list = rows();
  const counts = list.reduce((acc, r) => ({ ...acc, [r.score.group]: (acc[r.score.group] ?? 0) + 1 }), {});
  return `<header class="page-header">
      <div>
        <h1>Advisor queue</h1>
        <p class="page-header__desc">${['High', 'Medium', 'Potential', 'Low'].map((g) => `${counts[g] ?? 0} ${g}`).join(' · ')}.</p>
      </div>
      <div class="page-header__actions">
        <div class="seg" role="group" aria-label="Sort queue">
          <button class="${ui.queueMode === 'intent' ? 'is-active' : ''}" data-action="q-mode" data-mode="intent">Intent priority</button>
          <button class="${ui.queueMode === 'arrival' ? 'is-active' : ''}" data-action="q-mode" data-mode="arrival">Arrival order (today)</button>
        </div>
      </div>
    </header>
    <div class="card">
      <div class="tbl-wrap">
        <table class="q">
          <thead><tr><th>#</th><th>Student</th><th>University · city</th><th>Stage</th><th>Intent</th><th>Why</th><th>Next best action</th></tr></thead>
          <tbody>
          ${list.map((r) => {
            const v = viewLead(r.state);
            const why = v.reasons.slice(0, 2).map((x) => `${x.sign === '+' ? '+' : '−'} ${x.text}`).join('<br>');
            return `<tr data-action="q-open" data-id="${esc(r.profile.id)}" tabindex="0">
              <td data-l="#">${r.rank}</td>
              <td data-l="Student"><span class="who">${esc(r.profile.name)}</span><div class="small muted">Owner ${esc(r.profile.owner)}</div></td>
              <td data-l="University">${esc(r.profile.university ?? '—')}<div class="small muted">${esc(r.profile.city ?? '—')}</div></td>
              <td data-l="Stage">${esc(STAGE_LABEL[r.profile.stage] ?? '—')}</td>
              <td data-l="Intent">${pill(r.score.group, String(r.score.total))}${r.score.blocked ? '<div class="small warn">held by blocker</div>' : ''}</td>
              <td data-l="Why" class="small">${why}</td>
              <td data-l="Next action" class="small">${esc(v.nba.title)}</td>
            </tr>`;
          }).join('')}
          </tbody>
        </table>
      </div>
    </div>
    ${ui.drawer ? drawer(ui.drawer) : ''}`;
}

function drawer(id) {
  const state = findLeadState(id);
  if (!state) return '';
  return `<div class="drawer" data-action="drawer-close"><div class="drawer__panel" data-stop>
    <button class="btn btn--sm drawer__close" data-action="drawer-close">Close</button>
    ${renderProfile(viewLead(state), state.alarms)}
  </div></div>`;
}
