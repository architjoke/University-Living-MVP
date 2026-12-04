/** Automation map: the six workflows and the live alert rules. */
import { SLA } from '/shared/engine/index.js';
import { esc } from '../ui.js';

const STEPS = [
  ['Capture', 'WhatsApp, website, call transcripts and CRM changes arrive as events.'],
  ['Match', 'One profile per student — duplicates dropped by message ID.'],
  ['Understand', 'AI pulls stage, facts, blockers, buying signals and promises with confidence.'],
  ['Score', 'Readiness, Fit, Engagement, Urgency. Open blockers hold High at Medium.'],
  ['Decide', 'Next best action, hot-lead alerts, follow-up alarms and escalation.'],
  ['Act', 'Advisor alerted, counsellor updated, CRM tags and tasks written back.'],
];

const m = (min) => (min >= 60 ? `${min / 60} h` : `${min} min`);

function rulesTable() {
  const rows = [
    ['Lead enters High', 'No open blocker', 'Alert owner, request call, CRM priority, notify counsellor', `${m(SLA.hot.dueMin)} · escalate ${m(SLA.hot.escMin)}`],
    ['Competitor price mentioned', 'Any stage', 'Price-match check drafted for the advisor', `${m(SLA.competitor.dueMin)} · escalate ${m(SLA.competitor.escMin)}`],
    ['Blocker found', 'Visa fear, parent, hall or budget', 'Matching reply drafted for the advisor', `${m(SLA.blocker.dueMin)} · escalate ${m(SLA.blocker.escMin)}`],
    ['Promise in conversation', '"kal batata hoon", "next week"', 'Follow-up set for the time the student gave', `At promised time · escalate +${m(SLA.promise.escAfterDueMin)}`],
    ['Stage advances', 'Offer, deposit, CAS, visa applied', 'Stage message queued for send check', `${m(SLA.stage.dueMin)} · escalate ${m(SLA.stage.escMin)}`],
    ['Intent cooling', `High or Medium, no activity ${SLA.cooling.afterHours} h`, 'Re-engage inside the reply window', `${m(SLA.cooling.dueMin)} · escalate ${m(SLA.cooling.escMin)}`],
  ];
  return `<table class="rules"><thead><tr><th>Trigger</th><th>Condition</th><th>Automated action</th><th>Deadline</th></tr></thead><tbody>
    ${rows.map((r) => `<tr>${r.map((c, i) => `<td>${i === 0 ? `<b>${esc(c)}</b>` : esc(c)}</td>`).join('')}</tr>`).join('')}
  </tbody></table>`;
}

export function renderAutomation() {
  return `<header class="page-header">
      <div>
        <h1>How the automation works</h1>
        <p class="page-header__desc">From inbound signal to advisor action — capture, understand, score, decide and act.</p>
      </div>
    </header>
    <div class="flow">${STEPS.map(([t, d], i) => `<div class="flow__st ${i === 3 ? 'is-key' : ''}"><div class="flow__n">${i + 1}</div><div class="flow__t">${esc(t)}</div><div class="flow__d">${esc(d)}</div></div>`).join('')}</div>
    <div class="card">
      <div class="card__head"><h2 class="card__title">Alert and follow-up rules</h2></div>
      <div class="card__body tbl-wrap">${rulesTable()}</div>
    </div>`;
}
