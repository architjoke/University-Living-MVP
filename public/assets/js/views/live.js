/** Live intent: page-scroll showcase — result first, then signal → understanding. */
import {
  viewLead, formatIST, STAGE_LABEL, BLOCKERS, BUYING_SIGNALS, ACTIVITY_WEIGHTS, formatDate,
} from '/shared/engine/index.js';
import { runs, ui, hasNext } from '../state.js';
import { esc, pill, channelTag, actorLabel, gbp } from '../ui.js';
import { renderResultHero, renderResultInsights } from './profile.js';

const FACT_LABEL = { university: 'University', course: 'Course', city: 'City', intake: 'Intake', source: 'Source', budget: 'Budget', room: 'Room', moveIn: 'Move-in' };

function leadTabs() {
  return Object.values(runs).map((r) => {
    const { profile, score } = r.state;
    return `<button class="lead-tab ${r.scenario.id === ui.lead ? 'is-active' : ''}" data-action="lead" data-id="${esc(r.scenario.id)}" aria-pressed="${r.scenario.id === ui.lead}">
      <span class="lead-tab__top"><span>${esc(r.scenario.seed.name)}</span>${pill(score.group, String(score.total))}</span>
      <span class="lead-tab__persona">${esc(r.scenario.persona)} · ${r.idx}/${r.scenario.events.length} signals</span>
    </button>`;
  }).join('');
}

function controls(run) {
  return `<div class="controls">
    <button class="btn btn--primary" data-action="next" ${hasNext() ? '' : 'disabled'}>Next signal</button>
    <button class="btn" data-action="playall" ${hasNext() ? '' : 'disabled'}>Play all</button>
    <button class="btn" data-action="reset">Reset</button>
    <div class="clock">
      <span class="clock__now">${esc(formatIST(run.state.now))} IST</span>
      <button class="btn btn--sm" data-action="adv" data-ms="3600000">+1 h</button>
      <button class="btn btn--sm" data-action="adv" data-ms="86400000">+1 day</button>
      <button class="btn btn--sm" data-action="adv" data-ms="259200000">+3 days</button>
    </div>
  </div>`;
}

function stream(run) {
  const items = run.state.history.slice().reverse();
  const upcoming = run.scenario.events[run.idx];
  const selected = ui.selected[ui.lead];
  return `<section class="work-block" aria-labelledby="signals-title">
    <div class="work-block__head">
      <h2 id="signals-title" class="work-block__title">Signals</h2>
      <span class="small muted">${items.length} received</span>
    </div>
    <ol class="stream">
      ${upcoming ? `<li class="ev ev--next"><div class="ev__meta"><span>Next · ${channelTag(upcoming.channel)} ${esc(actorLabel(upcoming.actor))}</span><span>${esc(formatIST(upcoming.t, { withYear: false }))}</span></div><div class="ev__text">${esc(upcoming.text)}</div></li>` : ''}
      ${items.map(({ event, result }) => `<li class="ev ${event.id === selected ? 'is-active' : ''}" data-action="select-ev" data-id="${esc(event.id)}" tabindex="0">
        <div class="ev__meta"><span>${channelTag(event.channel)} ${esc(actorLabel(event.actor))}</span><span>${esc(formatIST(event.t, { withYear: false }))}</span></div>
        <div class="ev__text">${esc(event.text)}</div>
        <div class="ev__meta"><span>${pill(result.after.group, String(result.after.total))}</span><span>${result.after.total - result.before.total >= 0 ? '+' : ''}${result.after.total - result.before.total}</span></div>
      </li>`).join('') || '<li class="empty">No signals yet. Press Next signal.</li>'}
    </ol>
    <form class="try" data-action="try">
      <label class="small" for="try-text"><b>Try a message</b></label>
      <textarea id="try-text" name="text" placeholder="e.g. Papa se baat karke kal batata hoon. Visa reject hua toh refund milega?" required></textarea>
      <div class="try__row">
        <select id="try-source" name="source" aria-label="Who sent it">
          <option value="whatsapp:student">WhatsApp · student</option>
          <option value="whatsapp:parent">WhatsApp · parent</option>
          <option value="call:student">Call · student</option>
        </select>
        <button class="btn btn--primary" type="submit">Analyse</button>
      </div>
    </form>
  </section>`;
}

function extractionRows(x) {
  const rows = [];
  const ev = (k) => (x.evidence?.[k] ? `<span class="ev-quote">"${esc(x.evidence[k])}"</span>` : '');
  if (x.stage) rows.push(['Stage', `${esc(STAGE_LABEL[x.stage])} <span class="conf">${Math.round((x.confidence ?? 0.7) * 100)}%</span>${ev('stage')}`]);
  for (const [k, v] of Object.entries(x.facts ?? {})) {
    const value = k === 'budget' ? gbp(v) : k === 'moveIn' ? formatDate(v) : v;
    rows.push([FACT_LABEL[k] ?? k, `${esc(value)}${ev(k)}`]);
  }
  if (x.blockers?.length) rows.push(['Blockers', x.blockers.map((b) => `<span class="chip chip--open">${esc(BLOCKERS[b].label)}</span>${ev(b)}`).join(' ')]);
  if (x.answer?.length) rows.push(['Answered', x.answer.map((b) => `<span class="chip chip--answered">${esc(BLOCKERS[b].label)}</span>`).join(' ')]);
  if (x.resolve?.length) rows.push(['Resolved', x.resolve.map((b) => `<span class="chip chip--resolved">${esc(BLOCKERS[b].label)}</span>`).join(' ')]);
  if (x.buying?.length) rows.push(['Buying signals', x.buying.map((b) => `<span class="chip">${esc(BUYING_SIGNALS[b])}</span>`).join(' ')]);
  if (x.decisionMaker) rows.push(['Decision-maker', esc(x.decisionMaker)]);
  if (x.parentInChat) rows.push(['Parent', 'Added to the chat']);
  if (x.language) rows.push(['Language', esc(x.language)]);
  if (x.promise) rows.push(['Promise', `"${esc(x.promise.label)}" · ${esc(formatIST(x.promise.dueAt, { withYear: false }))}`]);
  const weight = x.weight ?? (x.activity ? ACTIVITY_WEIGHTS[x.activity] : 0);
  if (weight) rows.push(['Engagement', `+${weight} activity`]);
  if (x.play) rows.push(['Stage message', 'Sent']);
  if (x.optOut) rows.push(['Opt-out', 'Student asked to stop']);
  return rows;
}

function understanding(run) {
  const entry = run.state.history.find((h) => h.event.id === ui.selected[ui.lead]) ?? run.state.history.at(-1);
  if (!entry) {
    return `<section class="work-block" aria-labelledby="ai-title">
      <div class="work-block__head"><h2 id="ai-title" class="work-block__title">AI understanding</h2></div>
      <p class="empty">Play a signal to see what the AI reads from it.</p>
    </section>`;
  }
  const { event, result } = entry;
  const x = event.x ?? {};
  const rows = extractionRows(x);
  const autos = result.automations ?? [];
  return `<section class="work-block" aria-labelledby="ai-title">
    <div class="work-block__head">
      <h2 id="ai-title" class="work-block__title">AI understanding</h2>
      <span>${channelTag(event.channel)} <span class="small muted">${esc(actorLabel(event.actor))}</span></span>
    </div>
    <div class="quote">${esc(event.text)}</div>
    ${rows.length
      ? `<table class="kv"><tbody>${rows.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${v}</td></tr>`).join('')}</tbody></table>`
      : '<p class="warn understand-warn">No new facts found — sent for advisor review.</p>'}
    <div class="delta">
      <span class="delta__num">${result.before.total} → ${result.after.total}</span>
      ${pill(result.before.group)} <span aria-hidden="true">→</span> ${pill(result.after.group)}
      ${result.after.blocked ? '<span class="pill g-High">Held by blocker</span>' : ''}
    </div>
    <div class="auto-block">
      <div class="prof__label">What ran</div>
      ${autos.length
        ? `<ul class="auto">${autos.map((a) => `<li class="k-${esc(a.kind)}">${esc(a.text)}</li>`).join('')}</ul>`
        : '<p class="muted small">No automations on this signal.</p>'}
    </div>
  </section>`;
}

export function renderLive() {
  const run = runs[ui.lead];
  const view = viewLead(run.state);
  return `
    <header class="page-header">
      <div>
        <h1>Live intent</h1>
        <p class="page-header__desc">Step through signals and watch intent, blockers and next actions update together.</p>
      </div>
    </header>

    <section class="band" aria-label="Choose a student">
      <div class="lead-tabs">${leadTabs()}</div>
      ${controls(run)}
    </section>

    ${renderResultHero(view)}

    <section class="work-row" aria-label="Signal analysis">
      ${stream(run)}
      ${understanding(run)}
    </section>

    ${renderResultInsights(view, run.state.alarms)}`;
}
