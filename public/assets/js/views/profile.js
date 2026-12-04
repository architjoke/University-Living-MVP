/** Lead profile pieces: compact card for the queue drawer, hero + insight for Live. */
import {
  STAGES, STAGE_LABEL, BLOCKERS, BUYING_SIGNALS, formatIST, formatDate, formatDuration, alarmState, resolveMoveIn, WA_PRICING, HOUR,
} from '/shared/engine/index.js';
import { esc, pill, initials, gbp } from '../ui.js';

const DIMS = [['R', 'Readiness'], ['F', 'Fit'], ['E', 'Engagement'], ['U', 'Urgency']];
const TRACK = STAGES.filter((s) => s !== 'exploring');
const SHORT = { applied: 'Applied', offer: 'Offer', offer_accepted: 'Accept', deposit: 'Deposit', cas: 'CAS', visa_applied: 'Visa', visa_granted: 'Granted', booked: 'Booked' };
const STATE_TEXT = { escalated: 'Escalated', overdue: 'Overdue', due_soon: 'Due soon', upcoming: 'Upcoming' };

function windowText(profile, now) {
  if (profile.lastWhatsAppInbound == null) return 'No inbound yet';
  const closes = profile.lastWhatsAppInbound + WA_PRICING.serviceWindowHours * HOUR;
  return now < closes ? `Open · ${formatDuration(closes - now)} left` : 'Closed · template needed';
}

function openAlarms(alarms, now) {
  return alarms.filter((a) => a.status === 'open').sort((a, b) => a.dueAt - b.dueAt);
}

/** Top result strip for Live — who, score, stage, next action. */
export function renderResultHero(view) {
  const { profile: p, score: s, nba, send } = view;
  const last = p.stageHistory.at(-1);
  const stageIdx = TRACK.indexOf(p.stage);

  return `<section class="result-hero" aria-label="Intent result for ${esc(p.name)}">
    <div class="result-hero__who">
      <div class="prof__avatar" aria-hidden="true">${esc(initials(p.name))}</div>
      <div>
        <div class="result-hero__name">${esc(p.name)} ${pill(s.group)}</div>
        <div class="prof__sub">${esc(p.university ?? 'University not known')}${p.course ? ` · ${esc(p.course)}` : ''}${p.intake ? ` · ${esc(p.intake)}` : ''}</div>
        <div class="prof__sub">Owner ${esc(p.owner)}${p.counsellor ? ` · Counsellor ${esc(p.counsellor)}` : ''}</div>
      </div>
    </div>

    <div class="result-hero__score score--${esc(s.group)}">
      <div class="score__num">${s.total}<small>of 100</small></div>
      <div class="result-hero__rule">${esc(s.rule)}${s.blocked ? ' · held by blocker' : ''}</div>
    </div>

    <div class="result-hero__stage">
      <div class="prof__label">Journey</div>
      <div class="track track--hero">
        ${TRACK.map((st, i) => `<div class="track__step ${i < stageIdx ? 'done' : ''} ${i === stageIdx ? 'now' : ''}"><span class="track__dot"></span>${SHORT[st]}</div>`).join('')}
      </div>
      <p class="small muted">${p.stage ? `${esc(STAGE_LABEL[p.stage])}${last ? ` · "${esc(last.evidence)}"` : ''}` : 'Stage not known yet'}</p>
    </div>

    <div class="nba nba--${esc(s.group)} result-hero__nba">
      <div class="prof__label">Next best action</div>
      <div class="nba__title">${esc(nba.title)}</div>
      <div class="nba__detail">${esc(nba.detail)}</div>
      ${send.mode !== 'none' ? `<div class="send-mode">${esc(send.label)}${send.language ? ` · ${esc(send.language)}` : ''}</div>` : ''}
    </div>
  </section>`;
}

/** Lower insight panels for Live — dims, facts, signals, reasons, follow-ups. */
export function renderResultInsights(view, alarms = []) {
  const { profile: p, score: s, reasons, now } = view;
  const blockers = Object.entries(p.blockers);
  const open = openAlarms(alarms, now);
  const lastActive = p.lastActivityFixed ?? p.activity.at(-1)?.t;

  return `<section class="result-grid" aria-label="Lead insights">
    <div class="result-panel">
      <div class="prof__label">Score dimensions</div>
      <div class="bars">
        ${DIMS.map(([k, label]) => `<div class="bar"><span>${label}</span><span class="bar__track"><span class="bar__fill" style="width:${s[k]}%"></span></span><span class="bar__val">${s[k]}</span></div>`).join('')}
      </div>
    </div>

    <div class="result-panel">
      <div class="prof__label">Lead facts</div>
      <dl class="facts">
        <div><dt>Move-in</dt><dd>${esc(formatDate(resolveMoveIn(p)))} · ${s.daysToMoveIn}d</dd></div>
        <div><dt>Budget · room</dt><dd>${esc(gbp(p.budget))} · ${esc(p.room ?? '—')}</dd></div>
        <div><dt>City · source</dt><dd>${esc(p.city ?? '—')} · ${esc(p.source ?? '—')}</dd></div>
        <div><dt>Decision-maker</dt><dd>${esc(p.decisionMaker)}${p.parentInChat ? ' (in chat)' : ''}</dd></div>
        <div><dt>Language</dt><dd>${esc(p.language)}</dd></div>
        <div><dt>Reply window</dt><dd>${esc(windowText(p, now))}</dd></div>
        <div><dt>Last active</dt><dd>${lastActive ? (now - lastActive < 60000 ? 'Just now' : `${esc(formatDuration(now - lastActive))} ago`) : '—'}</dd></div>
      </dl>
    </div>

    <div class="result-panel">
      <div class="prof__label">Blockers</div>
      <div class="chips">${blockers.length ? blockers.map(([t, b]) => `<span class="chip chip--${esc(b.status)}">${esc(BLOCKERS[t].label)} · ${esc(b.status)}</span>`).join('') : '<span class="muted small">None found</span>'}</div>
      <div class="prof__label prof__label--spaced">Buying signals</div>
      <div class="chips">${p.buying.length ? p.buying.map((b) => `<span class="chip">${esc(BUYING_SIGNALS[b])}</span>`).join('') : '<span class="muted small">None yet</span>'}</div>
      ${p.promises.length ? `<div class="prof__label prof__label--spaced">Promises</div><div class="chips">${p.promises.map((pr) => `<span class="chip">"${esc(pr.label)}" · ${esc(formatIST(pr.dueAt, { withYear: false }))}</span>`).join('')}</div>` : ''}
    </div>

    <div class="result-panel">
      <div class="prof__label">Why this score</div>
      <ul class="reasons">${reasons.map((r) => `<li><span class="s ${r.sign === '+' ? 's-plus' : 's-minus'}">${r.sign === '+' ? '+' : '−'}</span>${esc(r.text)}</li>`).join('') || '<li class="muted">No signals yet</li>'}</ul>
      ${open.length ? `
        <div class="prof__label prof__label--spaced">Open follow-ups</div>
        <ul class="reasons">${open.map((a) => `<li><span class="s s-minus">!</span><span>${esc(a.title)} · <b>${esc(STATE_TEXT[alarmState(a, now)] ?? '')}</b>, due ${esc(formatIST(a.dueAt, { withYear: false }))}</span></li>`).join('')}</ul>
      ` : ''}
    </div>
  </section>`;
}

/** Compact card for the advisor-queue drawer. */
export function renderProfile(view, alarms = []) {
  const { profile: p, score: s, nba, send, reasons, now } = view;
  const last = p.stageHistory.at(-1);
  const stageIdx = TRACK.indexOf(p.stage);
  const blockers = Object.entries(p.blockers);
  const open = openAlarms(alarms, now);
  const lastActive = p.lastActivityFixed ?? p.activity.at(-1)?.t;

  return `
  <article class="card prof" aria-label="Lead profile for ${esc(p.name)}">
    <header class="prof__head">
      <div class="prof__avatar" aria-hidden="true">${esc(initials(p.name))}</div>
      <div class="prof__who">
        <div class="prof__name">${esc(p.name)}</div>
        <div class="prof__sub">${esc(p.university ?? 'University not known')}${p.course ? ` · ${esc(p.course)}` : ''}${p.intake ? ` · ${esc(p.intake)}` : ''}</div>
        <div class="prof__sub">Owner ${esc(p.owner)}${p.counsellor ? ` · Counsellor ${esc(p.counsellor)}` : ''}</div>
      </div>
    </header>

    <section class="prof__sec score score--${esc(s.group)}">
      <div class="score__num">${s.total}<small>of 100</small></div>
      <div class="score__body">
        <div class="chips">${pill(s.group)}${s.blocked ? '<span class="pill g-High">Held by blocker</span>' : ''}</div>
        <div class="bars">
          ${DIMS.map(([k, label]) => `<div class="bar"><span>${label}</span><span class="bar__track"><span class="bar__fill" style="width:${s[k]}%"></span></span><span class="bar__val">${s[k]}</span></div>`).join('')}
        </div>
        <div class="rule">${esc(s.rule)}</div>
      </div>
    </section>

    <section class="prof__sec">
      <div class="prof__label">Journey stage</div>
      <div class="track">
        ${TRACK.map((st, i) => `<div class="track__step ${i < stageIdx ? 'done' : ''} ${i === stageIdx ? 'now' : ''}"><span class="track__dot"></span>${SHORT[st]}</div>`).join('')}
      </div>
      <p class="small muted prof__stage-note">${p.stage ? `${esc(STAGE_LABEL[p.stage])}${last ? ` · "${esc(last.evidence)}"` : ''}` : 'Stage not known yet'}</p>
    </section>

    <section class="prof__sec">
      <dl class="facts">
        <div><dt>Move-in</dt><dd>${esc(formatDate(resolveMoveIn(p)))} · ${s.daysToMoveIn}d</dd></div>
        <div><dt>Budget · room</dt><dd>${esc(gbp(p.budget))} · ${esc(p.room ?? '—')}</dd></div>
        <div><dt>City · source</dt><dd>${esc(p.city ?? '—')} · ${esc(p.source ?? '—')}</dd></div>
        <div><dt>Decision-maker</dt><dd>${esc(p.decisionMaker)}${p.parentInChat ? ' (in chat)' : ''}</dd></div>
        <div><dt>Language</dt><dd>${esc(p.language)}</dd></div>
        <div><dt>Reply window</dt><dd>${esc(windowText(p, now))}</dd></div>
        <div><dt>Last active</dt><dd>${lastActive ? (now - lastActive < 60000 ? 'Just now' : `${esc(formatDuration(now - lastActive))} ago`) : '—'}</dd></div>
      </dl>
    </section>

    <section class="prof__sec">
      <div class="prof__label">Blockers</div>
      <div class="chips">${blockers.length ? blockers.map(([t, b]) => `<span class="chip chip--${esc(b.status)}">${esc(BLOCKERS[t].label)} · ${esc(b.status)}</span>`).join('') : '<span class="muted small">None found</span>'}</div>
      <div class="prof__label prof__label--spaced">Buying signals</div>
      <div class="chips">${p.buying.length ? p.buying.map((b) => `<span class="chip">${esc(BUYING_SIGNALS[b])}</span>`).join('') : '<span class="muted small">None yet</span>'}</div>
    </section>

    <section class="prof__sec">
      <div class="prof__label">Why this score</div>
      <ul class="reasons">${reasons.map((r) => `<li><span class="s ${r.sign === '+' ? 's-plus' : 's-minus'}">${r.sign === '+' ? '+' : '−'}</span>${esc(r.text)}</li>`).join('') || '<li class="muted">No signals yet</li>'}</ul>
    </section>

    <section class="prof__sec prof__sec--nba">
      <div class="nba nba--${esc(s.group)}">
        <div class="prof__label">Next best action</div>
        <div class="nba__title">${esc(nba.title)}</div>
        <div class="nba__detail">${esc(nba.detail)}</div>
        ${send.mode !== 'none' ? `<div class="send-mode">${esc(send.label)}${send.language ? ` · ${esc(send.language)}` : ''}</div>` : ''}
      </div>
    </section>

    ${open.length ? `<section class="prof__sec">
      <div class="prof__label">Open follow-ups</div>
      <ul class="reasons">${open.map((a) => `<li><span class="s s-minus">!</span><span>${esc(a.title)} · <b>${esc(STATE_TEXT[alarmState(a, now)] ?? '')}</b>, due ${esc(formatIST(a.dueAt, { withYear: false }))}</span></li>`).join('')}</ul>
    </section>` : ''}
  </article>`;
}
