# Five-minute demo script

Open the live demo (GitHub Pages): [https://architjoke.github.io/University-Living-MVP/](https://architjoke.github.io/University-Living-MVP/)  

Local: `npm start` → http://localhost:3000, or open `dist/stage-signal-demo.html`.

Keep `DEMO_MODE=true` and `AI_PROVIDER=rules` unless you have an Anthropic key. Pages persistence needs `SUPABASE_URL` + `SUPABASE_ANON_KEY` (Actions secrets) and `db/console-rls.sql` applied once.

## Walkthrough

1. **Live intent → Riya.** The page is one scrollable showcase:
   - **Lead strip** — pick Riya / Arjun / Sneha, then Next signal / Play all / clock jumps  
   - **Result strip** — who she is, score (opens mid-journey around Medium), journey stage, **next best action**  
   - **Signals | AI understanding** — one shared surface (not three nested scroll boxes)  
   - **Insight row** — dimensions, facts, blockers / buying signals, why-this-score  

   Point at blockers (visa fear / parent) if the scenario is mid-journey, and at the next best action.

2. **Next signal** a few times. Advisor answers blockers; father may reply. Blockers clear, follow-ups close, score climbs. Highlight the score change and **What ran** under AI understanding.

3. **CAS + booking intent.** When Riya hits **High**, show the hot-lead toast, intent tag, and counsellor notify lines. Open **Alerts** for deadlines (Done / Snooze).

4. **+1 h** on the Live clock. The hot alert escalates. Refresh the Alerts grouping (escalated / overdue / due soon).

5. **Try a message** on Arjun:  
   `Papa se baat karke kal batata hoon. Visa reject hua toh refund milega?`  
   Rules reader finds blockers + a promise; a follow-up lands at the promised time.

6. **Advisor queue.** Toggle **Intent priority** vs **Arrival order**. High leads rise; Low leads fall to the bottom. Click a row for the profile drawer.

7. **Automation.** Six-step flow (Capture → Act) and the alert / follow-up rules table — how Stage Signal sits beside WhatsApp + CRM without replacing them.

## Talking points

- No live WhatsApp or CRM credentials are required for the demo (dry-run).  
- Scores are explainable (R / F / E / U + plain reasons).  
- Open blockers hold High at Medium until resolved.  
- Same pure engine powers the browser console and the server (`npm test` asserts every scenario step).
