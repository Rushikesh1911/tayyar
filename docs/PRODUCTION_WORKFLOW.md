# Tayyar — Ideal Production Workflow & Architecture (MMR / 108 EMS)

> **"Not the nearest hospital. The ready one."**
>
> Blueprint for running Tayyar as a mission-critical, high-availability Emergency Medical Services (EMS) platform in real-world production across the Mumbai Metropolitan Region (MMR) — aligned with **108/112 EMS operations**, **ABDM / FHIR**, and India's **DPDP Act 2023**.

---

## 1. Production vs Hackathon Demo (At a Glance)

| Layer | Current Hackathon / Demo | Ideal Production |
| :--- | :--- | :--- |
| **Auth & Identity** | Demo OTP `1234` + email/password quick demo buttons | **Firebase Phone Auth / SMS OTP + App Check** for families; **SSO (OIDC/SAML) + MFA + hardware key** for dispatchers, admins & hospital desks; shift-bound JWTs for crew |
| **Matching & State Transitions** | Client-side TypeScript in browser/mobile writing straight to Firestore | **Authoritative server-side Dispatch Engine** (Cloud Run / Go or Node service) — clients send *commands*, server validates state machine transitions atomically |
| **Database** | Firestore Spark plan (no Cloud Functions) | **PostgreSQL + PostGIS** (spatial queries, ACID transactions, row locking against double-dispatch) + **Redis** (live ambulance GPS & sub-second matching cache) + immutable audit log |
| **Hospital Capacity Feeds** | Manual Hospital Web edits + 15s simulator + 4 static `none` hospitals | **Bi-directional HL7 v2 / FHIR R4 / ABDM adapters** into hospital HIS/EHR + automatic heartbeat staleness detector + fallback IVR/WhatsApp/SMS confirmation bot for unlinked hospitals |
| **Routing & Traffic** | Public OSRM demo API (3s timeout) + Haversine fallback | **Self-hosted OSRM/Valhalla** with live **tomtom/Google/HERE traffic**, real BMC/KDMC monsoon waterlogging feeds, road closures, and ambulance green-corridor signals |
| **Alerts & Notifications** | In-app `onSnapshot` modals + Web Audio / `expo-audio` | **Critical-priority FCM / APNs** (bypasses silent/DND on iOS/Android), **persistent WebSocket push** to CAD consoles, **automated SIP/voice call fallback** if unacknowledged in 20–30 s |
| **Crew GPS Telemetry** | Foreground `expo-location` (`5s / 15m`) | **Foreground + Background location service** (MQTT/gRPC over 4G/5G with local SQLite ring-buffer offline replay, Kalman smoothing, snap-to-road) |
| **SLA & Escalation** | Passive UI badge (`STALE > 2h`) | **Server-side SLA timers** with auto-escalation to shift supervisor, automatic hospital re-alert after 45 s, and automatic ambulance reassignment if crew doesn't ACK in 60 s |
| **Privacy & Compliance** | Zero-PII `alerts` + minimal `publicTracking` token | **DPDP Act 2023 compliance**, field-level KMS encryption, expiring signed tracking links (auto-revoked post-closure), strict RBAC + zero-trust audit trails, 7-year medico-legal retention |

---

## 2. Production System Architecture

```mermaid
flowchart LR
    subgraph Clients["Client Apps"]
        FAM["Patient / Family App\n(iOS / Android / 112 Link)"]
        CREW["Ambulance Crew Tablet\n(Background GPS + Offline Queue)"]
        DISP["108 CAD Dispatcher Console\n(Multi-monitor Web)"]
        HOSP["Hospital ER Desk\n(Web + Wallboard)"]
    end

    subgraph Edge["API Gateway & Security"]
        GW["WAF + Rate Limit + App Check\nSSO / OIDC / mTLS"]
    end

    subgraph Core["Authoritative Backend Services"]
        INC["Incident State Service\n(Atomic State Machine)"]
        MATCH["Matching & Routing Engine\n(PostGIS + Traffic + Monsoon)"]
        SLA["SLA & Escalation Worker\n(ACK / Timeout / Auto-Reroute)"]
        NOTIF["Notification Orchestrator\n(FCM Critical / APNs / SIP Voice / SMS)"]
        FEED["Hospital Feed Adapter\n(HL7 / FHIR / ABDM / Heartbeat)"]
    end

    subgraph Data["Data & Telemetry"]
        PG[("PostgreSQL + PostGIS\n(ACID + Audit Ledger)")]
        REDIS[("Redis Cluster\n(Live GPS + Locks)")]
        OSRM["Routing Cluster\n(Valhalla / OSRM + Live Traffic)"]
        EXT["External Feeds\n(BMC Flood Sensors / Traffic / HIS)"]
    end

    FAM & CREW & DISP & HOSP --> GW
    GW --> INC
    INC --> PG & REDIS
    INC --> MATCH
    MATCH --> REDIS & OSRM
    INC --> SLA
    SLA --> NOTIF
    NOTIF --> FAM & CREW & DISP & HOSP
    EXT --> FEED & OSRM
    FEED --> REDIS & PG
```

---

## 3. Ideal End-to-End Production Workflow (With SLAs & Failovers)

```mermaid
sequenceDiagram
    actor F as Patient / Caller
    participant GW as Intake (App / 108 Voice / 112)
    participant INC as Incident Engine (Server)
    participant M as Match + Routing Engine
    participant D as Dispatcher (CAD)
    participant H as Hospital ER (HIS / Desk)
    participant C as Ambulance Crew (MDT)

    F->>GW: T+0s: Emergency triggered (GPS + AML / Cell Tower fallback)
    GW->>INC: Create incident (idempotent request key, status: requested)
    INC->>M: Compute Top 3 ready hospitals + closest BLS/ALS units (< 800 ms)
    M-->>D: Push prioritized card + map routes + confidence score + SLA countdown

    Note over D,INC: Target Dispatch ACK SLA: <= 30 s
    alt Dispatcher confirms (normal path)
        D->>INC: Confirm Hospital #1 + Unit ALS-1081
    else Dispatcher busy > 30 s (Critical / Life-threatening)
        INC->>D: Escalate to Supervisor Console + audible alarm
    end

    INC->>C: Parallel dispatch push (FCM Critical / APNs + siren)
    INC->>H: Zero-PII HL7/FHIR + ER wallboard pre-alert (live ETA)
    INC-->>F: SMS / App alert: "Ambulance assigned" + expiring tracking link

    Note over H,INC: Hospital Pre-Alert ACK SLA: <= 45 s
    alt Hospital accepts
        H->>INC: Team & bed reserved (soft hold, TTL 20 min)
        INC-->>C: "ER Confirmed — Bay 2 / Cath Lab standing by"
        INC-->>F: Calm update: "Hospital team notified & ready"
    else Hospital declines OR times out (> 45 s)
        INC->>M: Atomic exclusion + recompute from live ambulance GPS
        INC->>H: Release bed hold on Hospital #1, alert Hospital #2 immediately
        INC->>D: Notify dispatcher of auto-reroute reason
    end

    Note over C,INC: Crew ACK SLA: <= 45 s
    alt Crew accepts
        C->>INC: ACK + start turn-by-turn navigation & background GPS
    else Crew offline / no ACK > 45 s
        INC->>D: Auto-alert + fallback voice call to driver
        INC->>INC: Offer next closest ALS/BLS unit without losing ER reservation
    end

    C->>INC: Geofenced auto-detect "Arrived at Pickup" (or manual tap)
    C->>INC: Patient Onboard + optional vitals stream (ECG / SpO2 / BP)
    INC->>H: Live telemetry & updated traffic ETA streamed to ER bay
    C->>INC: Geofenced "Arrived at ER Bay"
    H->>INC: Two-party handover sign-off (Bed ID + timestamp)
    INC->>INC: Close incident, release unit (anchored at hospital GPS), revoke tracking link
```

---

## 4. Production Workflow Breakdown — Phase by Phase

### Phase 0 — Continuous Readiness (Before Any Emergency Happens)
- **Live Hospital Integrations**: Every major tertiary hospital pushes bed, ICU, ventilator, blood-group, CT/cathlab uptime, and on-duty roster updates via **FHIR/HL7/webhook** every 30–60 s.
- **Automated Staleness Guard**:
  - Feed silent **> 2 min**: confidence decays continuously.
  - Feed silent **> 10 min**: flips automatically to **`Unverified — Call to confirm`**, triggers an automated ping to the hospital duty manager, and caps matching weight.
- **Crew Shift & Equipment State**: Ambulances report shift login, **vehicle tier** (`BLS` Basic Life Support vs `ALS` Advanced Life Support vs `Cardiac` vs `Neonatal`), fuel/battery, oxygen/defib readiness, and live GPS. Only **shift-active, stocked** units enter the matching pool.
- **Live Environment Layer**: Traffic APIs, BMC/KDMC monsoon waterlogging sensors, and planned roadblocks feed directly into the routing graph (replacing manual toggles while keeping a **manual override** for operators).

---

### Phase 1 — Multi-Channel Intake (`T+0s`)
Not every caller uses a smartphone app. Production supports **all 4 intake channels** feeding one unified queue:
1. **Family Mobile App**: Phone OTP + App Check, one-tap SOS, plain-language urgency (`Moderate` / `Urgent` / `Life-threatening`), automatic **Android AML / GPS + Cell-tower fallback**.
2. **108 / 112 Telephony Call**: Caller audio lands at a dispatcher console with automatic caller location (E911/AML equivalent) and structured CAD intake.
3. **Inter-Facility Transfer (IFT)**: Referring clinic/hospital requests an ALS transfer with attached clinical summary.
4. **Wearable / Crash Detection / Police API**: Automated telemetry triggers verified by dispatcher callback.

**Duplicate & Flood Protection**:
- **Idempotency key** prevents double-taps from creating two incidents.
- **Spatial-temporal deduplication** flags multiple calls from the same radius (`< 100 m`, `< 3 min`) as a **potential single incident / mass-casualty event (MCI)** for supervisor review instead of dispatching redundant units.

---

### Phase 2 — Server-Side Matching & Capability Routing (`< 800 ms`)
- **Capability matching includes vehicle tier**:
  - Suspected STEMI / Stroke / Polytrauma prioritizes **ALS / Cardiac** units; routine cases use **BLS**.
- **Hospital hard filters + soft bed holds**:
  - Verifies **active equipment** (e.g., CT scanner online, not under maintenance), **specialist on duty**, **ICU/NICU/OT availability**, and **blood compatibility**.
  - Respects existing **soft holds** so two simultaneous ambulances don't race for the **last single ICU bed**!
- **Scoring & Explainability**:
  - Same transparent weighted model (`Readiness + ETA + Data Confidence + ER Load`), plus **historical refusal rate** and **clinical diversion notices**.
  - **Human-in-the-loop by design**: Dispatcher always confirms, with full override capability (mandatory short reason code logged to the audit trail).

---

### Phase 3 — Parallel Dispatch & Zero-PII Pre-Alert (`T+15s to T+45s`)
- **Atomic transaction (`SELECT ... FOR UPDATE` in Postgres / Redis lock)** guarantees zero double-dispatch across multiple dispatchers working simultaneously.
- **Crew MDT (Mobile Data Terminal)** receives:
  - Full-screen wake-up alert (bypasses DND), condition, pickup pin, turn-by-turn route, and door/gate notes.
  - **45 s ACK SLA timer** — unacknowledged triggers automated SIP call + supervisor alert + backup unit offer.
- **Hospital ER Wallboard + HIS** receives:
  - **Zero-PII pre-alert** (condition, triage level `S1–S3`, age band, ETA, required team — *never* patient name/phone until handover/consent).
  - **45 s ACK SLA timer** — unacknowledged triggers automated duty-doctor call + backup hospital standby.
- **Family** receives:
  - SMS + app push with **calm plain language**, assigned unit number, hospital name, and an **expiring, signed tracking link** (auto-expires 30 min after closure).

---

### Phase 4 — En Route, Vitals & Zero-Disruption Rerouting
- **Geofenced automatic milestones** (manual override always available):
  - Enters `150 m` pickup geofence → suggests/auto-marks **`At Pickup`**.
  - Leaves pickup geofence at speed → prompts **`Patient Onboard`**.
  - Enters `150 m` hospital ER bay geofence → auto-marks **`Arrived at ER`**.
- **In-Transit Clinical Updates (ALS)**:
  - Paramedic attaches optional **12-lead ECG / SpO2 / BP / GCS / stroke onset time** over encrypted TLS straight to the accepting ER bay (not via unencrypted WhatsApp!).
- **Automatic Reroute Safeguards**:
  - Triggered by **Hospital decline**, **Hospital timeout**, **Sudden ER diversion**, or **Crew refusal**.
  - Recomputes **strictly from live ambulance GPS** (never stale pickup coords).
  - **Never resets the crew's mission step** — updates destination pin, navigation route, ETA, and receiving ER silently with a clear audible banner: `"Destination updated → Fortis Kalyan (8 min)"`.
  - Records **reason code** (`no_icu`, `equipment_down`, `no_specialist`, `er_full`) feeding hospital reliability analytics.

---

### Phase 5 — Two-Party Handover & Safe Closure
- **Structured Handover**: Requires **both** Crew and Hospital confirmation (ER Bay/Bed ID, accepting physician ID, handover timestamp — solves disputes and medicolegal audits).
- **Turnaround & Cleaning State**: Unlike a demo where a unit instantly becomes `available`, production transitions the unit through **`cleaning / restock`** (5–15 min configurable) before returning to `available` — anchored at the **hospital GPS** until GPS moves.
- **Data Privacy Cleanup**: Public family tracking link is **revoked automatically** post-closure; PII is segregated into encrypted storage with statutory retention policies.

---

### Phase 6 — Mass-Casualty & Disaster Mode (MMR Monsoon / Rail Incidents)
- **MCI Toggle** (Supervisor):
  - Clusters multiple victims under one **parent incident ID**.
  - **Load-balances** ambulances across the **top 4–6 ready hospitals** so one nearby ER isn't flooded simultaneously.
  - Opens **public/secondary hospitals** (`KDMC` / `BMC` / private) with rapid voice-confirmed capacity overrides.
- **Green Corridor Coordination**:
  - Optional webhook to Traffic Police control room sharing live ambulance corridor polyline + ETA for signal preemption on critical cardiac/stroke/trauma runs.

---

## 5. Offline, Degraded & Security Hardening

### Resilience (Zero Single Point of Failure)
- **Multi-AZ Active-Active deployment** (e.g., `asia-south1` Mumbai + `asia-south2` Delhi failover).
- **Crew MDT offline buffer**: If cellular drops in a tunnel/monsoon pocket, GPS pings and status taps write to local SQLite and sync idempotently on reconnect with server conflict resolution; **radio/PSTN voice** remains the ultimate fallback.
- **Hospital fallback**: If hospital web drops, pre-alerts fail over automatically to **SMS → Automated Voice IVR ("Press 1 to accept, Press 2 to decline") → Dispatcher phone desk**.
- **Mapping fallback**: Local vector tiles cached on crew tablets + self-hosted Valhalla/OSRM failover cluster.

### Security & DPDP Act 2023 Compliance
- **Role-based & Attribute-based access (RBAC + ABAC)**:
  - Dispatcher sees only their assigned zone (plus cross-zone mutual aid).
  - Hospital sees **only** pre-alerts destined to its own `hospitalId`, **zero PII** prior to handover.
  - Crew sees **only** its assigned active mission.
  - Family sees **only** its own active request + expiring minimal public link.
- **No PII in URLs, push notifications, or client logs**: Push payloads send only opaque `incidentId`s; clients fetch details over authenticated TLS.
- **Immutable Audit Ledger**: Every state transition, hospital override, refusal reason, SLA breach, and manual edit is hash-chained / append-only for legal & clinical review.

---

## 6. Key Production KPIs & Alerting SLOs

| Metric | Target SLO | Why It Matters |
| :--- | :--- | :--- |
| **API / Dispatch availability** | `99.95%` | Life-safety uptime (< 4.3 h downtime/yr) |
| **Match engine latency (p95)** | `< 800 ms` | Instant triage under peak call load |
| **Incident → Dispatcher ACK** | `<= 30 s` (S3) | Golden-hour response speed |
| **Pre-alert → Hospital ACK** | `<= 45 s` | Eliminates ER surprises & ambulance diversion |
| **Crew Dispatch → En Route** | `<= 60 s` | Reduces wheel-rolling delay |
| **Redirection / Refusal Rate** | `< 3%` | Core proof of Tayyar's value ("The ready one") |
| **Door-to-Balloon (Cardiac) / Door-to-Needle (Stroke)** | Tracked per hospital | True clinical outcome metric |
| **Data Freshness (< 5 min old)** | `> 95%` of partner ERs | Trust in matching recommendations |
| **Zero Double-Dispatch Incidents** | `0` | Guaranteed by Postgres/Redis atomic locking |

---

## 7. Phased Rollout Roadmap (From This Repo → Production)

1. **Pilot Phase (1 Ward / 10 Hospitals, e.g., Dombivli–Kalyan)**:
   - Replace demo OTP `1234` with Firebase Phone Auth + App Check.
   - Move `assignAndDispatch`, `rerouteIncident`, and SLA timers to Cloud Run / Cloud Functions.
   - Add FCM Critical notifications + automated SMS fallback.
2. **City Integration Phase (KDMC / Thane / Mumbai BMC)**:
   - Integrate FHIR/HIS feed adapters for live hospital partners.
   - Self-host OSRM/Valhalla with live traffic + BMC monsoon sensor feeds.
   - Enable encrypted vitals handoff & supervisor MCI dashboard.
3. **Regional Scale (Full MMR 108/112)**:
   - Multi-AZ Postgres/PostGIS + Redis migration with immutable medico-legal ledger.
   - Traffic Police green-corridor API + DPDP compliance audit + DR failover drills.
