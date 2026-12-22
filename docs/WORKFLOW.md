# Tayyar — Complete End-to-End System Workflow

> **"Not the nearest hospital. The ready one."**
>
> Real-time Golden-Hour Ambulance Routing & Hospital Pre-Alert across **MMR** (31 hospitals: Dombivli, Kalyan, Ulhasnagar, Thane, Mumbai & Navi Mumbai).

---

## 1. Architecture Overview

Two sibling repos share a single **Firebase Spark-plan project (`tayyar-79d5b`)** with **no Cloud Functions and no custom backend server**. Every client stays synchronized via Firestore `onSnapshot` listeners.

| Repo | Stack | Users |
| :--- | :--- | :--- |
| **`tayyar`** (Mobile) | Expo SDK 58, `expo-router`, TypeScript, Zustand, `react-native-webview` (native) / `react-leaflet` (web), `expo-location`, `expo-audio`, `@react-native-community/netinfo` | **Patient / Family**, **Ambulance Crew** (Phone + demo OTP `1234`, zero email UI) |
| **`tayyar-web`** (Web) | Next.js 15 App Router, React 19, Tailwind CSS v4, TypeScript, Zustand, `react-leaflet`, Lucide icons | **Dispatcher**, **Hospital Desk**, **Admin**, plus public no-login **Family Tracker** (`/track?id=...&t=<token>`) |

### Firestore Collections & Access Control

Enforced by `firestore.rules` (published ruleset: `4998d41d-72e1-4567-9962-b46789c65908`).

| Collection | Read Access | Write Access | Contents |
| :--- | :--- | :--- | :--- |
| `users/{uid}` | Self, Dispatcher, Admin | Family (self-create `role: 'family'` only), Admin | `name`, `role`, `hospitalId?`, `ambulanceId?` |
| `hospitals/{id}` | All signed-in users | Admin | 31 real MMR hospitals, coords, capabilities, `feedStatus` (`live` \| `simulated` \| `none`), `phone` |
| `hospitals/{id}/capacity/current` | All signed-in users | Matching Hospital, Admin | `icuFree`, `ventFree`, `bloodByGroup{}`, `specialists{}`, `erLoad`, `updatedAt`, `source` (`simulated` \| `manual`) |
| `ambulances/{id}` | All signed-in users | Crew, Dispatcher, Admin | 3 units (`amb-108-a1`/`1081`, `amb-108-b2`/`1082`, `amb-108-c3`/`1083`), live GPS, `status`, `activeIncidentId`, last hospital `area` |
| `incidents/{id}` | Staff (all), owning Family (`patientUid`) | Family (create `requested` + pre-dispatch cancel), Dispatcher/Admin, Crew (assigned unit), Hospital (assigned hospital) | Full incident state (`routeGeoJson` / `pickupRouteGeoJson` stored as JSON strings via `firestoreGeo.ts`) |
| `incidents/{id}/events/{eid}` | Staff, owning Family | Staff, owning Family (append-only) | Complete chronological audit timeline |
| `alerts/{id}` | Dispatcher/Admin, Crew, matching Hospital | Staff (create), matching Hospital/Crew/Dispatcher (update), Admin (delete) | **Zero-PII** pre-alert (`condition`, `severity`, `ageBand`, `etaSeconds`, `requiredTeam[]`, `status`) |
| `publicTracking/{trackToken}` | Public `get` (`list` blocked) | Family (`requested` create / pre-dispatch `closed`), Staff, Admin (delete) | Minimal public payload: `status`, `destinationHospitalName`, `etaSeconds`, `updatedAt` |
| `settings/{docId}` | All signed-in users | Dispatcher, Admin | `monsoonMode`, `peakHourMode`, `timeOfDayMode`, `simulatorRunning`, `lastSimulatedAt` |

---

## 2. End-to-End Sequence Diagram

```mermaid
sequenceDiagram
    actor F as Patient / Family (Mobile)
    participant DB as Firestore (tayyar-79d5b)
    actor D as Dispatcher (Web)
    actor H as Hospital ER (Web)
    actor C as Ambulance Crew (Mobile)

    F->>DB: 1. Book ambulance (status: requested) + publicTracking
    DB-->>D: Realtime snapshot + Web Audio chime in Needs Dispatch
    Note over D: Dispatcher opens Overview -> clicks request -> MATCHING mode<br/>Top 8 closest hospitals enriched via OSRM (3s timeout / Haversine fallback)
    D->>DB: 2. Confirm Dispatch (status: assigned)<br/>+ zero-PII alert (status: sent) + Ambulance->Patient route
    DB-->>F: DispatchAlertModal + chime + vibration
    DB-->>H: Incoming pre-alert card + Web Audio chime + live ETA countdown
    DB-->>C: CrewAlertModal + chime + vibration

    H->>DB: 3a. Accept & Ready Team (hospitalAlertStatus: accepted)
    DB-->>C: Badge updates to "ER Confirmed Ready"
    DB-->>F: Shows "ER confirmed ready for arrival"

    C->>DB: 4. Accept Assignment (status: acknowledged) + live GPS
    C->>DB: 5. Arrived at Pickup (status: at_pickup)
    C->>DB: 6. Patient Onboard (status: onboard)<br/>clears pickup route, recomputes Ambulance->ER ETA
    C->>DB: 7. Depart to Hospital ER (status: enroute_hospital)
    C->>DB: 8. Arrived at Hospital ER (status: arrived)<br/>anchors unit location at hospital
    H->>DB: 9. Confirm Handover (status: handover)
    D->>DB: 10. Close Incident (status: closed)<br/>frees unit (anchored at hospital), closes stale alerts
    DB-->>F: Completion summary (Total time + Reroutes)
```

---

## 3. Roles & Authentication

### Mobile App (`tayyar`) — Phone + Demo OTP Only
- **No email login UI.** Web-only roles (`dispatcher`, `hospital`, `admin`) are signed out if used on mobile.
- **Demo OTP:** `1234` (user types it manually; button stays disabled until 4 digits).
- **Session persistence:** Uses `AsyncStorage` on native (`src/lib/firebaseAuth.ts`) and browser storage on web (`src/lib/firebaseAuth.web.ts`).
- **Patient / Family (`/family`)**: Enters mobile number → OTP `1234` → creates/signs into `users/{uid}` with `role: 'family'`.
- **Ambulance Crew (`/crew`)**: Selects unit (**`1081` / `1082` / `1083`**), persisted via `AsyncStorage` (`tayyar_selected_crew_unit_v1`), then enters phone + OTP `1234`.

### Web App (`tayyar-web`) — Email/Password + Quick Demo Buttons
- **Dispatcher (`/dispatch`)**: Control room overview, live matching, dispatch, unit swapping, mission tracking, closing. Also permitted to view `/hospital`, `/history`, `/analytics`.
- **Hospital Desk (`/hospital`)**: Incoming pre-alert inbox, Accept/Decline with reason, live bed/specialist/blood editor, handover confirmation. Also views `/history`.
- **Admin (`/admin`)**: 15s capacity simulator, Monsoon & Peak-Hour toggles, Hospital Feed Coverage table, Clear Closed Incidents, Registered Users list.
- **Family Public Tracker (`/track?id=...&t=<token>`)**: No login required. Reads only `publicTracking/{trackToken}`.

---

## 4. Detailed Step-by-Step Workflow

### Step 1 — Patient / Family Pre-Booking (`app/family/index.tsx`)
1. **GPS acquisition**: Requests foreground GPS via `expo-location`.
   - If GPS is denied/unavailable, falls back cleanly to the **last hospital visited** (e.g., `AIMS Dombivli (last location)`) before defaulting to Dombivli Station East, with a retry icon and toggleable area presets.
   - Note: `reverseGeocodeAsync` works natively on Android/iOS; Expo Web warns and falls back to `(lat, lng)` coordinates.
2. **Calm pre-booking map**:
   - Shows **only** the patient's own pickup pin and all **31 nearby hospitals colored by readiness**.
   - Does **not** show an unassigned faraway ambulance or pre-drawn route before dispatch.
   - Floating pill displays nearby unit count (distance shown only when `<= 15 km`).
3. **Plain-language intake** (no clinical jargon shown to families):
   - **Emergency**: `Cardiac`, `Stroke`, `Trauma`, `Obstetric`
   - **How Urgent?**: `Moderate` · `Urgent` · `Life-threatening` (maps to `S1` / `S2` / `S3` for staff)
   - **Age Band**: visible 2×3 grid (`0-12`, `13-17`, `18-39`, `40-59`, `60-74`, `75+`)
   - **Hospital preview card**: labeled `SUGGESTED READY ER • DISPATCHER CONFIRMS`, displaying plain status (`Ready` / `Busy` / `Full right now` / `Call to confirm availability`).
4. **Instant booking (`requestEmergencyFromFamily`)**:
   - Guards against duplicate **fresh** (`<= 2h`) active requests only (stale `> 2h` sessions never block a new booking).
   - Writes `incidents/{id}` (`status: 'requested'`), `publicTracking/{trackToken}`, and an initial `requested` audit event (`<300 ms`, reuses precomputed/Haversine candidates).
   - Triggers `DispatchAlertModal` (chime + haptic, guarded by `incidentsLoaded`) and redirects to `/family/track`.
5. **Pre-dispatch cancellation**: While status is `requested`, `matching`, or `pre_alerted`, the family can tap **Cancel Request** (`cancelEmergencyRequest`), closing both `incidents/{id}` and `publicTracking/{trackToken}`.

---

### Step 2 — Matching Engine (`src/lib/match.ts`)
Pure, deterministic, unit-tested (**14/14 Vitest tests passing**).

1. **Hard Clinical Filter (`passesHardFilter`)**:
   - **Stroke**: `CT` + `neurosurgeon > 0`
   - **Cardiac**: `cathlab` + `cardiologist > 0`
   - **Trauma**: `trauma` + `trauma specialist > 0` + `icuFree > 0` + `bloodTotal > 0`
   - **Obstetric**: `obstetric` + `NICU` + `obstetrician > 0`
   - Hospitals with `feedStatus: 'none'` pass the filter if they hold the required static capability, flagged **`Call to confirm`**.
2. **Routing & Adjusted ETA (`src/lib/routing.ts`)**:
   - Dispatcher Web calls **OSRM** (`router.project-osrm.org`) in parallel for the 8 closest eligible hospitals with a **3 s timeout**, falling back automatically to Haversine (~25 km/h).
   - Multiplies duration by:
     - **Time-of-day**: `peak` **×1.6**, `normal` **×1.0**, `night` **×0.8**
     - **Monsoon flood-zone penalty**: applies penalty across Dombivli Subway, Kalyan-Shil, Kurla, Hindmata, Sion, and Andheri Subway when `monsoonMode` is ON (`monsoonPenaltyApplied: true`).
3. **Composite Score (0–100)**:
   `total = 0.40 * readiness + 0.35 * etaScore + 0.15 * dataConfidence + 0.10 * loadScore`
   - **Readiness (40%)**: Condition-weighted (specialist, ICU, ER load, blood for trauma). **Hard-capped at `22` when `icuFree <= 0`**, printing `ICU FULL` in the reason line.
   - **ETA Score (35%)**: Normalized `0–100` across eligible candidates.
   - **Data Confidence (15%)**: `live` starts at `100` (decays `-2.2/min` after 2 min, floor `50`); `simulated` starts at `82` (floor `45`); `none` strictly capped at **`40` (`0.40`)**.
   - **Load Score (10%)**: `100 - erLoad` (`45` prior when `none`).
4. **Top 3 Output**: Ranked descending with full breakdown and a one-line human reason (e.g., `"2 Cardiologists on duty, ICU 4 free, 9 min"`). **Decision support only — the dispatcher always confirms.**

---

### Step 3 — Dispatcher Console (`tayyar-web/src/app/dispatch/page.tsx`)
When a new `requested` booking arrives, `Providers.tsx` plays an urgent Web Audio chime and displays a toast (guarded by `incidentsLoaded`).

Operates across **4 clean modes**:
1. **`overview` (default landing — never hijacks into stale missions)**:
   - **Left column**: **Needs Dispatch** queue (with live wait timer), **Active Missions** (with separate **`Crew`** and **`ER`** status badges + **`STALE`** flag if open `> 2h`), and **Fleet Status** (`1081`, `1082`, `1083`).
   - **Center column**: Full MMR readiness map auto-fitted (`fitBounds`) around **all 31 hospitals** (Ready green, Busy amber, Critical red, No feed gray) + all 3 live ambulance markers + dashed active mission routes.
   - **Right column**: **Control Room Ready** shift summary (`Units Free`, `Waiting`, `Active`, `Hospitals`), **Hospital Feed Coverage** (`Live` / `Simulated` / `Call to confirm`), and **`+ Log Manual 108 Call`**.
2. **`matching`** (click any `Needs Dispatch` request):
   - Locks onto the patient's real condition, severity, age band, and GPS pickup.
   - Enriches Top 3 Ready Hospitals via OSRM, shows **FLOOD PENALTY** and `CALL TO CONFIRM` badges, score bars, unit picker, and **Confirm Dispatch**.
   - `assignAndDispatch` checks both active incidents and `amb.status`, fetches **Ambulance → Patient** route, writes `status: 'assigned'`, `hospitalAlertStatus: 'sent'`, creates a **zero-PII** pre-alert in `alerts/{id}`, and transitions directly to `tracking`.
3. **`tracking`** (click any active mission or right after dispatch):
   - Displays **separate `Crew` and `ER` pills**, **`STALE`** notice if open `> 2h`, live routes (Ambulance → Patient dashed sky-blue, Patient → Hospital glowing teal), **Swap Unit** dropdown, **Open Family Link**, **Close Incident** (confirmation-gated), **Crew Journey Progress** bar, and live **Audit Timeline**.
4. **`manual`**: Explicit phone-in intake with area search, preset chips, and click-on-map pickup.

---

### Step 4 — Hospital Pre-Alert Desk (`tayyar-web/src/app/hospital/page.tsx`)
- **Grouped hospital selector** (`Dombivli`, `Kalyan / Ulhasnagar`, `Thane`, `Mumbai`, `Navi Mumbai`) for Dispatcher/Admin preview; Hospital users see their assigned ER.
- **Incoming Pre-Alert Card**: Condition, severity, age band, required team chips, **live ETA countdown**, zero patient PII (ghost alerts from closed/rerouted incidents are filtered out).
- **Accept & Ready Team** (`acceptPreAlert`): Marks alert `accepted` and propagates `hospitalAlertStatus: 'accepted'` + `hospitalAckAt` onto `incidents/{id}` so both Crew Mobile and Family Mobile immediately show **ER ready**.
- **Decline & Auto-Reroute** (`declinePreAlertAndReroute`):
  - Opens **Decline Reason Modal** (4 preset chips).
  - Excludes hospital, re-runs matching (**from live ambulance GPS** if patient is already `onboard`/`enroute_hospital`/`arrived`), issues a new pre-alert to the #1 alternate hospital, updates `publicTracking`, and **preserves the crew's current operational step** instead of resetting them to "Accept Assignment".
- **Live Bed, Specialist & Blood Editor**: ICU, Ventilators, ER Load, 4 specialist counts, and Blood Bank units (`O+`, `O-`, `A+`, `B+`). Shows an amber **Unsaved changes** bar with Reset and `Last updated` timestamp. Saves with `source: 'manual'`.
- **Confirm Handover** (`confirmHospitalHandover`): Guarded so it only runs after crew marks `status === 'arrived'`. Anchors the ambulance's stored GPS/area at that hospital.

---

### Step 5 — Ambulance Crew Mission (`app/crew/index.tsx` & `history.tsx`)
- **GPS handling (`watchLiveGps`)**:
  - Immediately requests foreground permission, fetches **one instant fix** on grant (even while parked), and streams live updates to `ambulances/{id}`.
  - If denied/unavailable, shows an amber **`Location permission needed`** card with **`Allow GPS`** and defaults the unit's position near its **last drop-off hospital** (e.g., `AIMS Dombivli`).
- **Stale handling**: Fresh (`<= 2h`) missions auto-open with `CrewAlertModal` (chime + vibration); stale (`> 2h`) missions stay in **`Online — Standby`** with a compact **`STALE • Open mission`** card (`Open →` / `← Standby`).
- **9-step primary CTA (`54px`)**:
  1. `assigned` / `rerouted` → `acknowledged` (*Accept Assignment*)
  2. `acknowledged` → `at_pickup` (*Arrived at Pickup*)
  3. `at_pickup` → `onboard` (*Patient Onboard* — clears pickup route, recomputes Ambulance → ER ETA)
  4. `onboard` → `enroute_hospital` (*Depart to Hospital ER*)
  5. `enroute_hospital` → `arrived` (*Arrived at Hospital ER* — anchors unit at hospital, zeroes ETA)
  6. `arrived` → `handover` (*Complete Handover*)
  7. `handover` → `closed` (*Close & Go Available* — releases unit anchored at hospital, declines stale pending alerts)
- **Always-available tools**: **Navigate** (Google Maps directions), **Call ER**, **GPS Live / Retry GPS**, live **ER Confirmed Ready / Awaiting ER confirmation** badge, reroute banner, and **Hospital Refused / No Capacity — Reroute** (4-reason modal triggering `rerouteIncident`).
- **History (`/crew/history`)**: `My Unit` / `All` toggle (defaults to `My Unit`).

---

### Step 6 — Family Live Tracking (`app/family/track.tsx` & web `/track`)
- **Mobile (`/family/track`)**:
  - Prefers fresh active requests; displays a clean `No active request` empty state if none are open (never falls back to old closed trips).
  - If viewing a stale (`> 2h`) open request, shows an amber **`STALE`** banner with **`New Booking`**.
  - Calm wording (`Standard` / `Urgent` / `Priority response`, hides `S1/S2/S3` codes).
  - Live ambulance pin + route, ETA recomputed from live GPS via `haversineRouteFallback`, **ER confirmed ready** status, reroute notice, **Call 108**, **Call ER**, **Share**, pre-dispatch **Cancel Request**, and post-close summary (`TOTAL TIME` + `REROUTES`).
- **Public Web (`/track?id=...&t=<token>`)**: Login-free minimal card showing only status, destination hospital name, and ETA countdown.

---

### Step 7 — Post-Incident Ops: History, Analytics & Admin
- **Incident History (`/history`)**: Text search (ID, pickup, hospital, unit), Condition / Status / Date (`All` / `Today` / `24h` / `7d`) filters, computed **Dispatch / Pickup Time / Total** durations, reroute badges, click-through audit timeline modal, Family Tracker link, and CSV export.
- **Analytics (`/analytics`)**: KPIs (`Incidents`, `Avg ETA`, `Redirections Avoided`, `Auto-Reroutes`), empty state when 0 incidents exist, dynamic data-source badge, and live **31-hospital Readiness Heatmap** with `Live` / `Simulated` / `Unlinked` counts.
- **Admin (`/admin`)**:
  - **15s Hospital Capacity Simulator**: Start/Stop or Run 1 Tick Now (skips `feedStatus: 'none'`).
  - **Monsoon Mode** and **Peak-Hour Traffic (×1.6)** toggles synced globally to both apps.
  - **Hospital Feed Coverage Table**: Every hospital's feed status, manual override indicator, last update age, and phone.
  - **Clear Closed Incidents**: Confirmation-gated cleanup for `closed` incidents + alerts + `publicTracking` docs.
  - **Registered Users** directory.

---

## 5. MMR Hospital Network (31 Hospitals)

| Region | Hospitals | Seeded Status Mix |
| :--- | :--- | :--- |
| **Dombivli (8)** | AIMS, Icon, SRV Mamata, Neptune, RR, Shastri Nagar KDMC, Shivam, Optilife Palava | Ready / Busy / Critical (Neptune) / No feed (Shastri Nagar) |
| **Kalyan & Ulhasnagar (5)** | Fortis Kalyan, Vedant, Aayush, Rukminibai KDMC, Central Ulhasnagar | Ready / Critical (Vedant) / No feed (Rukminibai, Central) |
| **Thane (4)** | Jupiter, Bethany, Hiranandani Thane, Thane Civil | Ready / Critical (Thane Civil) |
| **Mumbai Central & South (5)** | KEM Parel, LTMG Sion, JJ Byculla, Hinduja Mahim, Jaslok Pedder Rd | Ready / Busy (JJ) / Critical (KEM, Sion) |
| **Mumbai Suburbs & Mira Rd (7)** | Fortis Mulund, Shatabdi Govandi, Lilavati Bandra, Kokilaben Andheri, Cooper Juhu, Rajawadi Ghatkopar, Wockhardt Mira Rd | Ready / Busy (Cooper) / Critical (Rajawadi) / No feed (Shatabdi) |
| **Navi Mumbai (2)** | Fortis Vashi, Apollo Belapur | Ready / Busy (Fortis Vashi) |

**Initial seeded readiness totals:** `15 Ready` · `6 Busy` · `6 Critical (ICU 0 / ER 92–97%)` · `4 No feed (Call to confirm)`.

---

## 6. Offline, Stale & Resilience Guards

- **Offline detection**: `@react-native-community/netinfo` on native mobile + `navigator.onLine`/window events on web; displays `Offline — last synced HH:mm`.
- **Crew offline queue**: Status updates and refusal/reroute actions queue locally in Zustand when offline and replay automatically via `flushQueuedCrewUpdates()` on reconnect.
- **Map resilience**: WebView Leaflet failure on native shows `"Map unavailable offline"` with **Retry Map**. Both web Leaflet components (`HospitalMapInner.tsx` and `HospitalMap.web.tsx`) guard `_mapPane`/`_container`, call `map.stop()` on cleanup, and use `animate: false` on reactive bounds fits to prevent `_leaflet_pos` unmount crashes.
- **Routing fallback**: OSRM 3 s timeout automatically falls back to Haversine (~25 km/h).
- **Stale-incident protection (2 h threshold)**: Shared across Web Dispatcher, Mobile Family, Mobile Crew, and alert modals so forgotten open test calls never hijack screens, block new bookings, or fire false chimes.
- **Last drop-off anchor**: Completing arrival, handover, or closure persists the destination hospital's coordinates onto `ambulances/{crewId}`, giving GPS-denied units a realistic resting location.
