# Scoring, alerts and test plan

All values live in `src/shared/engine/constants.js`. They are starting weights, to be recalibrated on real booking outcomes.

## Dimensions

| Part | Rule |
|---|---|
| Readiness (R) | Stage points: exploring 5 · applied 10 · offer 30 · offer accepted 45 · deposit 60 · CAS 80 · visa applied 85 · visa granted 90 · booked 100 |
| Fit (F) | City covered 50 (unknown city 35, uncovered 0) · budget at or above the city floor 30, within 85% 15, unknown 15 · room known 20, unknown 10. Floors: London £206 (University Living London listing), others sample values |
| Engagement (E) | min(100, 10 × Σ weight × 0.5^(hours since / 48)). Weights: web view 1 · key page 2 · WhatsApp 3 · call 3 · form 4 · booking-link request 6 · CRM 1 |
| Urgency (U) | Days to move-in (15 Sep if unknown): ≤60 → 100 · ≤90 → 85 · ≤120 → 70 · ≤180 → 50 · else 25, × city demand (London 1.0, Manchester 0.9) |
| Total | round(0.40R + 0.20F + 0.25E + 0.15U) |

## Groups (first match wins)

1. Opted out → Low
2. Fit < 40 → Low
3. Inactive more than 30 days → Low
4. R ≥ 60 and total ≥ 70 → High, unless a blocker is open or answered → **Medium, held by blocker**
5. R ≥ 30 and total ≥ 45 → Medium
6. Fit ≥ 50 → Potential
7. Otherwise Low

## Alarms

| Type | Trigger | Due | Escalates | Closes automatically when |
|---|---|---|---|---|
| Hot lead | Enters High | 5 min | 15 min | Done |
| Competitor | Competitor price mentioned | 30 min | 90 min | Blocker answered or resolved |
| Blocker | Visa fear, parent, hall, budget | 4 h | 12 h | Blocker answered or resolved |
| Promise | "kal batata hoon", "next week", "after 6 pm" | The time given | +2 h | The student comes back |
| Stage | Offer, deposit, CAS, visa applied | 1 h | 3 h | Stage message sent, or superseded by a hot alert |
| Cooling | High/Medium, 72 h silent | 2 h | 6 h | The student comes back |

Snooze adds one hour from the later of the due time and now, keeping the gap to escalation.

## WhatsApp send check (engine)

Used before any automated outbound (see `decisions.js`). The advisor console shows a short **reply-window / template** label on next best action; full INR pricing stays in the engine and this doc.

1. Opt-out → do not send  
2. Ad lead within 72 h of first inbound → free entry window  
3. Inbound within 24 h → free-form reply (service window; ~₹0.12 after the monthly free allowance)  
4. Otherwise template — marketing ~₹0.86 (India per-user cap risk) or utility ~₹0.12  
5. Quiet hours 21:00–09:00 IST hold automated sends (advisor calls and alerts still go)

## Expected results (asserted in `tests/scenarios.test.js`)

| # | Riya (UCL) | Score | Arjun (LSE) | Score | Sneha (Manchester) | Score |
|---|---|---|---|---|---|---|
| 1 | CRM lead from counsellor | 25 Potential | Lead from Instagram ad | 25 Potential | Web form, says she has an offer | 33 Potential |
| 2 | Web: 3 studios ≤ £300 | 34 Potential | "Offer aa gaya, accept baaki" | 41 Potential | Web: 5 studios ≤ £200 | 42 Potential |
| 3 | "Got my offer… kitne ke?" | 47 Medium | Form: £240, en-suite, 15 Sep | 56 Medium | Deposit paid, waiting on hall | 58 Medium |
| 4 | Auto-reply: rooms + No University No Pay | 47 Medium | Call: parents decide, budget, "kal batata hoon" | 47 Medium | Advisor: backup booking | 58 Medium |
| 5 | No Visa No Pay page ×2 + instalments | 50 Medium | Advisor: rupee breakdown + options | 47 Medium | Call: CAS, "visa next week" | 69 Medium |
| 6 | Call: deposit, father asks about refund | 59 Medium | Web: compared rooms + payment plan | 51 Medium | No hall, visa applied, confirm 13 Sep | **83 High** |
| 7 | Advisor: policy + father invited | 59 Medium | Offer accepted, "£25 cheaper elsewhere" | 53 Medium | | |
| 8 | Father: "51 weeks theek hai" | 65 Medium | +3 days → 48 Medium, cooling alarm | | | |
| 9 | CRM: CAS issued | 65 Medium | | | | |
| 10 | "CAS aa gaya! 12 Sept? Send link" | **80 High** | | | | |
