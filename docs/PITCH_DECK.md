# Tayyar — Singularity 2.0 Pitch Deck Content (PS-01 · Mumbai)

> **Official Submission Note:** Paste this slide-by-slide copy directly into the official Singularity 2.0 PowerPoint (`.pptx`) template. Every slide is mapped to the brochure's **Suggested Deck Structure**, **6 Key Questions**, **4 Design Constraints**, **SDGs (3, 9, 11, 17)**, and **30-mark Evaluation Rubric**.

**Visual Theme (matches the live app):**
- Background: Obsidian `#0B0E11` · Cards: `#12161C` · Borders: `#232B36`
- Primary Accent: Clinical Teal `#14B8A6` · Emergency Red: `#DC2626` · Warning Amber: `#D97706` · Confirmed Green: `#10B981`
- Font: **Inter** (clean, `tabular-nums` for numbers & scores)

---

## Slide 1 — Title Slide
- **Title:** **Tayyar**
- **Tagline:** *"Not the nearest hospital. The ready one."*
- **Subtitle:** Golden-Hour Ambulance Routing & Hospital Pre-Alert — Mumbai & MMR Edition
- **Track / Code:** Singularity 2.0 · PS-01 · Healthcare & Smart Mobility
- **Footer:** `[Team Name] · [Member Names] · Live Working Prototype Built`
- **Visual:** Clean dark hero shot of the **Dispatcher Command Overview** map showing 31 MMR hospitals (Ready / Busy / Critical / No feed).
- **Speaker note (15s):** *"Every minute lost in a cardiac arrest, stroke, or major trauma costs lives. Tayyar helps 108 dispatchers and crews route ambulances to the hospital that is actually ready — and alerts the ER before arrival."*

---

## Slide 2 — The Problem & Mumbai Context
*(Rubric: Problem Understanding — 5 marks)*
- **Headline:** Mumbai doesn't lack hospitals. It lacks live readiness visibility.
- **3 Core Pain Points (Left Column):**
  1. **Proximity ≠ Readiness:** Ambulances drop critical patients at the closest ER only to discover **0 ICU beds**, **no cardiologist/neurosurgeon**, or **no blood stock** → forced redirection.
  2. **Zero Advance Preparation:** Hospitals find out when the siren hits the gate — ER, cath lab, and CT teams aren't staged.
  3. **Fragmented Ecosystem:** 108, private ambulances, BMC/KDMC, private hospitals, and traffic police share **no single live view**.
- **Mumbai / MMR Reality (Right Column — map graphic):**
  - Peak congestion on **EEH, WEH, LBS Marg, JVLR, Sion–Panvel** turns 10 min → **40+ min**.
  - Monsoon waterlogging closes **Hindmata, Kurla, Sion, Andheri Subway, Dombivli Subway**.
  - Tertiary ICU/specialist capacity is skewed toward **South/Central Mumbai**, separating suburbs, **Thane, Dombivli–Kalyan & Navi Mumbai**.
- **Visual:** Side-by-side comparison bar: *10 min normal vs 40+ min peak / flood corridor*.

---

## Slide 3 — Stakeholders & Their Pain Points
*(Rubric: Problem Understanding — 5 marks)*
4 clean cards (mirrors the exact 4 roles built into Tayyar):

| Stakeholder | Today's Pain | What Tayyar Gives Them |
| :--- | :--- | :--- |
| **Ambulance Crew** *(Mobile App)* | Guessing destinations, refused at gate, zero turn-by-turn handoff | Recommended ready ER + route, one-tap milestone flow, **Refusal → Auto-Reroute** |
| **108 / Private Dispatcher** *(Web Console)* | Manual phone calls across ERs under pressure | **Live MMR Command Overview**, Top 3 ranked hospitals, Fleet & SLA view |
| **Receiving Hospital (BMC / KDMC / Private)** *(Web Desk)* | Surprise critical arrivals with no prep time | **Zero-PII pre-alert** (condition, severity, age band, team, live ETA countdown) + Accept/Decline |
| **Patient & Family** *(Mobile + Public Link)* | Panic, no idea where or when help is arriving | Calm, plain-language updates (`Ready / Busy / Full`, **Priority response**), expiring tracking link |

---

## Slide 4 — Our Solution: Tayyar (Working End-to-End Prototype)
*(Rubric: Innovation & Solution Design — 5 marks)*
- **Headline:** One connected system across Mobile + Web — already running live on **31 MMR hospitals**.
- **4-Step Value Proposition Strip:**
  1. **Match by Readiness** — Filter by CT / cath lab / trauma / NICU + on-duty specialist + ICU + blood before ranking.
  2. **Route for Real Mumbai** — OSRM road routing adjusted for **time-of-day (peak ×1.6 / night ×0.8)** and **monsoon flood corridors**.
  3. **Pre-Alert Before Arrival** — Zero-PII alert with live ETA countdown gives ER teams minutes to prepare.
  4. **Never Trap an Ambulance** — Decline or gate refusal triggers **instant live-GPS auto-reroute** to the next ready ER.
- **Visual:** 3-device showcase: **Patient Mobile** (pre-booking, calm UI) · **Dispatcher Web** (31-hospital MMR map) · **Hospital Pre-Alert Desk** (zero-PII card).
- **Badge:** `Decision support only — dispatcher & crew always confirm.`

---

## Slide 5 — How Hospital Matching Works (Smart Logic)
*(Answers Brochure Q1 & Q3 · Rubric: Innovation — 5 marks)*
- **Stage 1 — Hard Clinical Filter:**
  - **Stroke:** `CT` + Neurologist/Neurosurgeon on duty
  - **Cardiac / STEMI:** `Cath lab` + Cardiologist on duty
  - **Major Trauma:** `Trauma team` + `ICU > 0` + Blood bank stock
  - **Obstetric:** `Obstetric unit` + `NICU` + OB specialist on duty
- **Stage 2 — Weighted Composite Score (0–100):**
  $$\text{Score} = 0.40 \times \text{Readiness} + 0.35 \times \text{ETA} + 0.15 \times \text{Data Confidence} + 0.10 \times \text{ER Load}$$
  - **ICU-Full Guard:** If `icuFree = 0`, Readiness is **hard-capped at 22** and flagged **`ICU FULL`**.
  - **Monsoon & Traffic:** `ETA = OSRM × TimeMultiplier (1.6 peak / 1.0 normal / 0.8 night) × FloodZonePenalty`.
  - **Explainability:** Returns **Top 3** with score bars + human reason: *"2 Cardiologists on duty, ICU 4 free, 9 min"*.
- **Visual:** Screenshot of **Top 3 Ready Hospitals** panel from Dispatcher Console showing `#1 AIMS` beating a closer overloaded hospital.

---

## Slide 6 — Live Readiness Data & "No Live Feed" Fallback
*(Answers Brochure Q2 · Mandatory Data Transparency Requirement)*
- **Realistic Data Strategy in Mumbai:**
  - **Live Feeds (`live`):** Direct HIS/EHR integration (HL7 v2 / FHIR R4 / ABDM) for connected tertiary private & BMC/KDMC hospitals.
  - **Manual Updates (`manual`):** One-click **Hospital Web Desk** steppers (ICU, ventilators, specialists, ER load, blood units) for smaller facilities.
  - **No Live Feed (`none`):** Hospitals without digital integration are **not hidden or ignored** — they pass static capability checks, get **`dataConfidence` strictly capped at `0.40`**, and display a **`CALL TO CONFIRM`** badge (4 seeded in demo: *Shastri Nagar KDMC, Rukminibai KDMC, Shatabdi Govandi, Central Ulhasnagar*).
- **Real vs. Simulated Data Table (Brochure Required):**

| Data Element | Status in Prototype | Source |
| :--- | :--- | :--- |
| 31 MMR hospital names, types & areas | **Real** | BMC/KDMC & public hospital records |
| Hospital & road coordinates / map tiles | **Real** | OpenStreetMap |
| Road geometry & travel durations | **Real** | OSRM (`router.project-osrm.org`) + Haversine fallback |
| Live ICU, ventilator, ER load, blood & specialists | **Simulated** | Documented Firestore schema + 15s drift simulator (badged `SIMULATED`) |
| Monsoon & peak-hour multipliers | **Configurable** | Flood corridors (Hindmata, Kurla, Sion, Andheri, Dombivli Subway, Kalyan-Shil) |

---

## Slide 7 — End-to-End Routing & Pre-Alert Workflow
*(Answers Brochure Q4 & Q5 · Rubric: Technical Implementation — 5 marks)*
- **Clean 8-Step Horizontal Flow:**
  1. **SOS / Call** *(Family Mobile or 108 intake)* → GPS + plain-language urgency
  2. **Match** *(Top 3 ready ERs, < 1 s)* → Capabilities + traffic + flood penalty
  3. **Confirm Dispatch** *(Dispatcher Web)* → Assigns unit + hospital atomically
  4. **Zero-PII Pre-Alert** *(Hospital Web)* → Condition, S1–S3, age band, team, **live ETA countdown**
  5. **Accept / Ready** *(Hospital ER)* → Badge syncs live to Crew & Family (`ER Confirmed Ready`)
  6. **Pickup → Onboard** *(Crew Mobile)* → Live GPS + route recomputed to ER
  7. **Refusal / Auto-Reroute** *(If declined or full at gate)* → Excludes ER, recomputes from **live ambulance GPS**, **never resets crew progress**
  8. **Handover & Closure** *(Hospital + Crew)* → Unit anchored at drop-off hospital; audit log archived
- **Visual:** Clean Mermaid/vector diagram + mini strip of `Crew Journey Progress` (`Booked → Assigned → Accepted → Pickup → To ER → Arrived`).
- **Pre-Alert Update Cadence:** Instant on dispatch, live countdown every second, ETA recalculation on GPS/route change, instant push on reroute.

---

## Slide 8 — System Architecture & Data Flow
*(Rubric: Technical Implementation — 5 marks)*
- **Current Working Prototype (Zero-Cost Spark Plan):**
  - **Mobile (`tayyar`):** Expo SDK 58 (iOS/Android/Web), Zustand, `expo-location`, `expo-audio`, Leaflet / WebView, `@react-native-community/netinfo`.
  - **Web (`tayyar-web`):** Next.js 15 App Router, React 19, Tailwind CSS v4, `react-leaflet`.
  - **Shared Backend:** Firebase Auth + Cloud Firestore (`onSnapshot` realtime sync, strict `firestore.rules`, **zero Cloud Functions needed**).
  - **Routing:** OSRM (3 s timeout) → Haversine 25 km/h fallback.
- **Production Upgrade Path (Right Column):**
  - **Cloud Run / Go-Node API** + **PostgreSQL/PostGIS** (atomic row locks, zero double-dispatch) + **Redis** (live GPS cache)
  - **HL7/FHIR/ABDM** adapters + **FCM Critical / APNs / SIP Voice IVR** escalation (30 s/45 s/60 s SLAs)
  - **Self-hosted OSRM/Valhalla** + live Traffic & BMC flood-sensor feeds
- **Visual:** Clean 2-tier architecture diagram (*Prototype → Production*).

---

## Slide 9 — Privacy, Reliability & Safety (Design Constraints)
*(Answers Brochure Q6 & All 4 Design Constraints · Rubric: Feasibility — 5 marks)*
4 crisp pillar cards:
- **🔒 Privacy (DPDP Act 2023):**
  - **Zero patient name or phone** in hospital pre-alerts or public tracking URLs.
  - Public family link (`/track?id=...&t=<token>`) exposes **only** status, destination hospital name & ETA.
  - Role-based Firestore rules (`family` reads only own incident; `hospital` sees only its assigned alerts).
  - *Production:* KMS field encryption, expiring links, consent-gated handover, 7-year audit retention.
- **📶 Reliability (Offline & Tunnels):**
  - Firestore offline persistence + `NetInfo` offline banner (`last synced HH:mm`).
  - Crew actions queue locally & replay automatically on reconnect; last route stays cached.
  - OSRM 3 s timeout → automatic Haversine fallback; **2-hour stale-incident guard** prevents zombie alerts.
- **🛡️ Safety (Human-in-the-Loop):**
  - **Decision support only:** Dispatcher always confirms; Crew & ER can override with reason codes.
  - Refusal triggers **immediate reroute from live GPS** — never stalls an ambulance waiting for software.
- **🌍 Audience-Aware UX:**
  - Calm plain language for stressed families (`Moderate / Urgent / Life-threatening`, `Ready / Busy / Full`).
  - Full clinical telemetry (`S1–S3`, ICU/Vent/Blood, score bars) for trained staff.

---

## Slide 10 — Scalability & Rollout Plan
*(Rubric: Feasibility & Scalability — 5 marks)*
- **Zero-Redesign City Portability:**
  - Matching engine (`src/lib/match.ts`) is **100% pure & city-agnostic** — swap only the config file (`hospitals`, `floodZones`, `presets`, `timeMultipliers`).
  - Ready for **Pune, Bengaluru, Delhi-NCR, Chennai, Hyderabad** without rewriting core logic.
- **3-Phase Rollout Roadmap:**
  - **Phase 1 — Pilot (1 Ward · 10 ERs):** Dombivli–Kalyan corridor, Firebase Phone Auth + App Check, FCM Critical alerts + SMS fallback.
  - **Phase 2 — City Integration (KDMC / Thane / BMC):** FHIR/HIS connectors, self-hosted Valhalla + live traffic/flood APIs, MCI mass-casualty load balancing.
  - **Phase 3 — Full MMR 108/112:** Multi-AZ Postgres/PostGIS + Redis, Traffic Police **green-corridor** API, DPDP compliance audit.
- **Built-in Demo Sustainability:** Open-source stack (OSM + OSRM + React Native/Next.js) keeps pilot costs near zero for municipal hospitals.

---

## Slide 11 — Impact & SDG Alignment
*(Rubric: Impact & SDG Alignment — 5 marks)*
- **Expected Operational Impact** *(labeled clearly as target outcomes — not fabricated stats)*:
  - **Fewer Redirections:** Eliminate blind arrivals at hospitals with 0 ICU beds or missing specialists.
  - **Faster Door-to-Treatment:** Receiving teams staged **before arrival** for cardiac (door-to-balloon), stroke (door-to-needle), trauma, and obstetric emergencies.
  - **Transparent Coordination:** Full timestamped audit trail (`Dispatch`, `Pickup`, `Handover`, `Reroutes`) enables BMC/KDMC SLA accountability.
  - **Measurable Demo KPIs:** Live Analytics tracks *Avg ETA*, *Redirections Avoided*, *Auto-Reroutes*, and *31-hospital Readiness Heatmap*.
- **SDG Alignment (Official Brochure Tags):**
  - **SDG 3 — Good Health & Well-Being *(Primary)*:** Faster golden-hour emergency access & reduced preventable mortality.
  - **SDG 9 — Industry, Innovation & Infrastructure:** Interoperable digital health & smart-routing infrastructure.
  - **SDG 11 — Sustainable Cities & Communities:** Resilient urban emergency response across congested, flood-prone MMR.
  - **SDG 17 — Partnerships for the Goals:** Shared live layer uniting BMC/KDMC, 108, private hospitals, and traffic police.

---

## Slide 12 — Live Demo Walkthrough & Closing
*(Rubric: Presentation & Communication — 5 marks)*
- **90-Second Live Demo Script (if showing prototype):**
  1. **Patient Mobile:** Book `Cardiac / Life-threatening` from Dombivli (calm map, no clutter).
  2. **Dispatcher Web:** Show **31-hospital MMR Overview** → chime alert → click request → Top 3 scores → **Confirm Dispatch**.
  3. **Hospital Web:** Show **zero-PII pre-alert** + live countdown → click **Decline & Auto-Reroute** *(or Accept → `ER: Ready` appears instantly on Crew & Family!)*.
  4. **Crew Mobile:** Accept → Onboard → Arrived → Hospital Handover → Closure (unit anchored at hospital).
  5. **History / Analytics:** Show audit timeline, duration metrics, CSV export & readiness heatmap.
- **Closing Headline:** **Tayyar — *Not the nearest hospital. The ready one.***
- **Callout:** `Code, matching tests (14/14 passing), Firestore rules & docs complete — ready for pilot.`
- **Footer:** `[GitHub / Demo Link] · [Team Contact]`

---

## Evaluation Rubric Checklist (30 / 30 Marks)

| Criterion (Marks) | Covered On Slides |
| :--- | :--- |
| **Problem understanding & relevance (5)** | Slides 2, 3 |
| **Innovation & solution design (5)** | Slides 4, 5, 6 |
| **Technical implementation (5)** | Slides 7, 8 (+ live working prototype & 14/14 tests) |
| **Feasibility & scalability (5)** | Slides 6, 9, 10 |
| **Impact & SDG alignment (5)** | Slide 11 |
| **Presentation & communication (5)** | Slide 1, 12 + consistent calm obsidian design & live demo script |

## Quick Judge Q&A Prep
- **Q: *"What if a hospital lies or forgets to update its beds?"*** → Confidence decays automatically with feed age (`-2.2/min`); unlinked hospitals cap at `0.40` with **`CALL TO CONFIRM`**; gate refusal auto-reroutes from live GPS and logs hospital reliability.
- **Q: *"What if there's no internet in an underpass?"*** → Crew tablet caches route, queues taps offline (`NetInfo`), replays on reconnect; OSRM falls back to Haversine in 3 s.
- **Q: *"How is this compliant with DPDP Act 2023?"*** → Purpose-limited zero-PII pre-alerts, minimal tokenized family tracking link, role-isolated DB rules, human confirmation on every clinical decision.
- **Q: *"Why not just use Google Maps?"*** → Google Maps routes to the *nearest* pin — it has no knowledge of ICU beds, cath labs, blood stock, on-duty specialists, or ER pre-alert readiness.
