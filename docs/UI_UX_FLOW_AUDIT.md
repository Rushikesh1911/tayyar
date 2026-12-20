# Tayyar — Extensive UI/UX & End-to-End Flow Audit

**Scope:** Both repositories sharing Firebase project `tayyar-79d5b`
- **Mobile App (`tayyar`):** Expo SDK 58 / React Native / `expo-router` — Roles: **Patient/Family**, **Ambulance Crew**
- **Web Control Room (`tayyar-web`):** Next.js 15 / Tailwind v4 / `react-leaflet` — Roles: **Dispatcher**, **Hospital Desk**, **Admin**, **Public Family Link**

---

## 1. Executive Scorecard

| Dimension | Current Score | Notes |
| --- | :---: | --- |
| **Core Real-Time Sync** | 9 / 10 | Live Firestore `onSnapshot` across Mobile ↔ Web, GeoJSON string serialization fixed, zero Cloud Functions needed. |
| **State Machine & Guards** | 8.5 / 10 | Dispatcher now auto-switches `matching → tracking → standby`. Double-booking & stale alerts fixed. Needs **patient cancel**, **dispatcher reassign**, and **crew sound alert**. |
| **Stress-Ready Visual Hierarchy** | 7.5 / 10 | Calm obsidian palette (`#0B0E11` / `#12161C` / `#14B8A6`) & `RideProgressBar` look crisp. Remaining friction: Web still has a few noisy badges/emojis, `tel:` links missing, and Crew touch targets can be larger. |
| **Offline & Field Resilience** | 7 / 10 | Web detects `online/offline` and caches Firestore. **Gap:** React Native needs `@react-native-community/netinfo` (currently `window.addEventListener('online')` only fires on web!). |
| **Map UX & Spatial Clarity** | 7.5 / 10 | Dual route polylines & dark OSM tiles work well. **Gap:** `FitBounds` can fight manual panning when live GPS updates arrive; missing "Re-center" button & animated ambulance heading/bearing. |

---

## 2. End-to-End 9-Step System Flow (Current vs. Gaps)

```mermaid
flowchart TD
  S1["1. Patient Books<br/>(Mobile: /family)"] -->|"status: requested<br/>real GPS + top 3"| S2["2. Dispatcher Queue<br/>(Web: /dispatch)"]
  S2 -->|"GAP: no sound alert<br/>on Web arrival"| S3["3. Confirm Dispatch<br/>(Web: /dispatch)"]
  S3 -->|"status: assigned<br/>alert: sent (zero PII)"| S4["4. Hospital Pre-Alert<br/>(Web: /hospital)"]
  S3 -->|"real-time push"| S5["5. Crew Assignment<br/>(Mobile: /crew)"]
  S3 -->|"Modal + Chime"| F1["Family Alert<br/>(DispatchAlertModal)"]
  S4 -->|"Accept"| S5
  S4 -->|"Decline → Reroute"| S3
  S5 -->|"acknowledged → at_pickup<br/>→ onboard → enroute_hospital"| S6["6. Live Transit<br/>(GPS + Dual Route)"]
  S6 -->|"arrived"| S7["7. Hospital Handover<br/>(Web: /hospital)"]
  S7 -->|"handover → closed"| S8["8. Archive & Metrics<br/>(/history & /analytics)"]

  S1 -. "GAP: No Cancel button" .-> X1["Cancel Request"]
  S3 -. "GAP: No Reassign Crew" .-> X2["Swap Unit"]
  S5 -. "GAP: No assignment chime" .-> S5
```

---

## 3. Role-by-Role UI/UX Audit

### A. Patient / Family Mobile (`tayyar`)
**Files:** `app/login.tsx`, `app/family/index.tsx`, `app/family/track.tsx`, `src/components/DispatchAlertModal.tsx`

| Priority | Issue / Opportunity | Why It Matters | Concrete Fix |
| :---: | --- | --- | --- |
| **P0** | **No "Cancel Request" action** on `/family/track` while `status === 'requested'` | Accidental taps during demos or panic leave a stuck emergency in Dispatcher's queue. | Add a subtle secondary **"Cancel Request"** button (visible only while `requested`/`matching`) with confirmation dialog → sets `status: 'closed'` + closes alerts. |
| **P0** | **No one-tap Emergency Call (`tel:108` / `tel:<hospital>`)** | In a real golden-hour emergency, families expect a fallback voice call if network lags. | Add a compact **Call 108** button on `/family/track` header and **Call Hospital ER** (`Linking.openURL('tel:...')`) once assigned. |
| **P1** | **Location permission denied feels silent** | Currently silently falls back to Dombivli Station East with minimal visual cue. | Show a clean amber inline pill inside the pickup card: `"GPS off — tap map or enable location"` with a one-tap retry. |
| **P1** | **Age & Condition cards missing visual clarity** | Horizontal scroll for Age Band on narrow phones hides `60-74` and `75+` off-screen. | Replace horizontal scroll with a clean 2×3 compact grid or native bottom-sheet picker so every option is visible without scrolling. |
| **P1** | **Sheet height ratio is fixed (`height={290}`)** | On small Android screens, the map + sheet can squeeze the Book button below the fold. | Use `useWindowDimensions()` to size map dynamically (`Math.min(310, Math.max(210, height * 0.36))`). |
| **P1** | **No live countdown ETA ticker** | ETA displays a static snapshot (`7 min`) until Firestore updates. | Tick `etaSeconds` down locally every 15s (or recompute from live ambulance GPS using Haversine speed!) when `acknowledged`/`enroute_hospital`. |
| **P2** | **Share Family Link directly from mobile** | Families want to WhatsApp the live status link (`/track?id=...&t=...`) to relatives. | Add a crisp **Share Link** icon button using React Native `Share.share(...)` in `/family/track`. |
| **P2** | **Trip completion summary feels abrupt** | When `closed`, the sheet shows only `"Handover Complete"` + `"Book Another"`. | Show a clean 3-stat summary: **Total Time (request → handover)**, **Distance**, and **Hospital**. |

---

### B. Ambulance Crew Mobile (`tayyar`)
**Files:** `app/crew/index.tsx`, `app/crew/history.tsx`, `app/crew/_layout.tsx`

| Priority | Issue / Opportunity | Why It Matters | Concrete Fix |
| :---: | --- | --- | --- |
| **P0** | **No audible alert / vibration when a new dispatch arrives** | Paramedics driving or at station won't stare at the screen waiting for a Firestore push. | Reuse `assets/dispatch-alert.wav` + `expo-audio` + `Vibration.vibrate` in `app/crew/_layout.tsx` whenever a new incident becomes `assigned` to `myAmbId` (mirroring `DispatchAlertModal`). |
| **P0** | **No native offline connectivity detection** | `app/_layout.tsx` uses `window.addEventListener('online')`, which **does not fire on Android/iOS**. Offline queue (`flushQueuedCrewUpdates`) won't auto-flush on phones! | Install `@react-native-community/netinfo` (`npx expo install @react-native-community/netinfo`) and hook `NetInfo.addEventListener` in `app/_layout.tsx`. |
| **P1** | **No "Open in Google Maps" turn-by-turn button** | Leaflet shows route overview, not spoken turn-by-turn navigation in traffic. | Add a crisp **"Navigate"** button (`https://www.google.com/maps/dir/?api=1&destination=lat,lng`) targeting Pickup (before `onboard`) or Hospital (after `onboard`). |
| **P1** | **One-tap accidental advance risk** | Single tap jumps straight from `Arrived at Pickup` → `Patient Onboard` → `Arrived at ER` without undo/confirmation. | Either add a **slide-to-confirm** bar for critical transitions (`Complete Handover`, `Hospital Refused`) OR a 5-second **"Undo"** toast. |
| **P1** | **Refusal reason picker missing** | Tapping **Hospital Refused / No Capacity** hardcodes one generic reason. | Show a fast 3-chip modal: `No ICU Bed` / `Specialist Unavailable` / `Equipment Down` → immediately triggers reroute with accurate audit reason. |
| **P1** | **Cannot see if Hospital accepted the pre-alert** | Crew drives to an ER without knowing whether the ER desk clicked **Accept & Ready Team**. | Subscribe to `alerts` for the active incident and display a clean status line right under Hospital name: **`ER Confirmed Ready`** (green) vs **`Awaiting ER Ack`** (amber). |
| **P2** | **Hardcoded crew unit `MH-05-EM-1081`** | Login only signs into `amb-108-a1`, preventing multi-ambulance live demos on 2 phones. | Add a compact **Unit Selector** (`1081` / `1082` / `1083`) on Crew Login (or crew screen header). |
| **P2** | **History screen shows all incidents, not filtered by crew** | `crew/history.tsx` shows every incident in Firestore including unrelated units. | Add a clean toggle: **`My Unit`** (default) vs **`All`**. |

---

### C. Dispatcher Web Control Room (`tayyar-web`)
**Files:** `src/app/dispatch/page.tsx`, `src/components/HospitalMapInner.tsx`, `src/components/AppShell.tsx`

| Priority | Issue / Opportunity | Why It Matters | Concrete Fix |
| :---: | --- | --- | --- |
| **P0** | **No audible ping / browser toast when a Patient Mobile request arrives** | A dispatcher looking at `/history` or another browser tab can miss a critical S3 cardiac request. | Add a subtle Web Audio chime + high-priority toast inside `Providers.tsx` whenever a **new** `status: 'requested'` doc arrives (and pulse the `Dispatcher Console` nav dot). |
| **P0** | **No "Reassign Unit" or "Override Hospital" while `tracking`** | If an ambulance breaks down or gets stuck near Dombivli Subway, dispatcher has no button to swap unit or hospital mid-mission. | Add compact **"Swap Unit"** and **"Change Hospital"** controls in the left Mission Summary panel during `tracking`. |
| **P1** | **Manual Call form still lets dispatcher dispatch with default preset accidentally** | If someone clicks `+ Manual Call`, the default pickup is `Dombivli Station East`. | Require explicit pickup confirmation (map click or search dropdown) before enabling `Confirm Dispatch` in `manual` mode. |
| **P1** | **No area search box inside Manual Call** | Right now dispatcher can only click map or pick 1 of 6 hardcoded presets. | Add an instant type-ahead search filtering all Dombivli/Kalyan/Mumbai presets (or Nominatim OSM free geocoder fallback). |
| **P1** | **Map `FitBounds` can override manual zoom/pan** | `HospitalMapInner.tsx` refits whenever route coordinates change (e.g., if `routeGeoJson` refreshes). | Track `lastIncidentId` + add a small floating **Re-center** button so dispatchers can pan freely across Thane/Kalyan without the camera snapping back. |
| **P1** | **Show `excludedHospitalIds` visually on map & mission panel** | When a hospital declines, dispatchers need to see *why* it was skipped. | Add a compact `"Excluded: Neptune Dombivli (no ICU)"` line in the Mission Summary card. |
| **P2** | **Hospital pre-alert timeout warning** | If Hospital Desk hasn't accepted after 90 seconds, the golden hour is slipping. | Turn the `SENT` pre-alert indicator amber→red with a live `Waiting 01:45` timer and prompt **"Call ER Desk (`tel:...`)"**. |
| **P2** | **Keyboard shortcuts for control room power users** | Dispatchers handle rapid triage. | Support `R` = Re-match, `Esc` = exit manual modal, `1`/`2`/`3` = select Top 3 hospital candidates. |

---

### D. Hospital Pre-Alert Desk (`tayyar-web`)
**Files:** `src/app/hospital/page.tsx`

| Priority | Issue / Opportunity | Why It Matters | Concrete Fix |
| :---: | --- | --- | --- |
| **P0** | **No sound alert when a new pre-alert hits the ER desk** | ER charge nurses don't watch a static browser tab continuously. | Play a crisp ER triage chime inside `Providers.tsx` (for `hospital` role) whenever a new `status: 'sent'` alert arrives for `user.hospitalId`. |
| **P0** | **Decline button skips reason selection** | Clicking **Decline & Auto-Reroute** sends a generic hardcoded reason. | Open a 1-click inline reason popover: `No ICU Bed` / `Specialist Unavailable` / `Cathlab/CT Busy` / `ER Overloaded`. |
| **P1** | **Capacity panel misses Blood Bank & `feedStatus: none` indicator** | Hospitals can update ICU/Vents/ER/Specialists, **not** Blood Bank stock (even though Trauma matching requires `blood > 0`!). | Add compact O+ / O− / A+ / B+ blood stock steppers and show last-updated timestamp (`Updated 12s ago • manual`). |
| **P1** | **No warning when unsaved capacity edits exist** | Staff clicking steppers (`+` / `-`) can switch tabs forgetting to press `Save Live Capacity`. | Show a crisp `"Unsaved changes"` amber bar with **Save** / **Reset** buttons whenever `draft` differs from `currentCap`. |
| **P2** | **Dropdown switcher for Dispatcher/Admin shows all 18 hospitals ungrouped** | Harder to scan quickly. | Group `<optgroup>` by **Dombivli**, **Kalyan**, and **Thane / Navi Mumbai**. |

---

### E. Analytics, History & Admin (`tayyar-web`)
**Files:** `src/app/analytics/page.tsx`, `src/app/history/page.tsx`, `src/app/admin/page.tsx`

| Priority | Issue / Opportunity | Concrete Fix |
| :---: | --- | --- |
| **P1** | **History missing date filter & search box** | Add instant text search (ID, pickup area, hospital) + `Today / 24h / 7d / All` pills (matching original spec). |
| **P1** | **History table missing duration metrics** | Show **Dispatch Time** (`created → assigned`), **Response Time** (`assigned → at_pickup`), and **Total Time** (`created → closed`). |
| **P1** | **Analytics missing clean empty state** | When 0 incidents exist (clean slate), render a tasteful empty hint instead of rows of `0 (0%)` bars. |
| **P2** | **Admin Simulator lacks reset button** | Add a **"Reset Demo DB"** (clear closed test incidents + reset ambulances to available) — strictly for `admin` during hackathon rehearsals. |
| **P2** | **Public Family Tracker (`/track`) doesn't show mini map** | Keep zero-PII privacy contract (no pickup/condition!), optionally show a tiny live distance/ETA ring progress bar. |

---

## 4. Unused / Cleanup Audit (Zero Tech Debt)

| File | Status | Action |
| --- | --- | --- |
| `tayyar/src/components/ScoreBreakdown.tsx` | Unused after mobile split (only Web shows top-3 score bars) | Safe to remove or move into `tayyar-web`. |
| `tayyar/src/components/WorkflowStepper.tsx` | Replaced by sleek `RideProgressBar` in `/family/track` & `/crew` | Keep only if you want a full-page "View 9 steps" modal, else remove. |
| `tayyar/src/lib/csv.ts` | Only used by Web History | Safe to remove from Mobile repo. |
| `tayyar/src/components/HospitalMap.tsx` | Hardcodes `unpkg.com` Leaflet CDN | Acceptable for Expo Go demo; for offline field resilience, bundle Leaflet JS locally or show a clear retry UI if tile/CDN fetch fails. |
| `tayyar-web/src/components/AppShell.tsx` | Uses `tayyar-79d5b` hardcoded string in footer | Replace with `process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID` so forks/staging projects display accurately. |

---

## 5. Visual Polish & Stress-Ergonomics Checklist

- [ ] **Touch targets (Mobile Crew):** Ensure all primary buttons (`Accept`, `Arrived`, `Onboard`, `Handover`) are ≥ `52px` tall with generous spacing so paramedics wearing gloves inside a moving ambulance never mis-tap.
- [ ] **Monospace/Tabular Numbers (`tabular-nums`):** Apply consistently to all **ETAs, km distances, countdown timers, ICU counts, and scores** so digits never jitter sideways as they update.
- [ ] **Consistent terminology across Mobile & Web:** Align the 6 progress labels identically everywhere:
  `Booked` → `Assigned` → `Accepted` → `Pickup` → `To ER` → `Arrived`
- [ ] **Color discipline (90 / 8 / 2 rule):**
  - **90%** obsidian neutral (`#0B0E11`, `#12161C`, `#171C24`, `#9CA3AF`)
  - **8%** single clinical teal (`#14B8A6`) for active progress, ready state & primary positive actions
  - **2%** signal red (`#DC2626`) strictly for emergency booking, critical `S3`, and refusal/reroute
- [ ] **Eliminate duplicate info:** Never repeat the same hospital name, ETA, and status pill in 3 stacked cards on one phone screen — keep 1 clear hero card per screen.

---

## 6. Recommended Implementation Order

1. **Quick Wins (~20 min, highest hackathon wow-factor):**
   - Audible alert + toast on **Dispatcher Web** (new request) & **Hospital Web** (new pre-alert) & **Crew Mobile** (new assignment).
   - **Cancel Request** button on Family Mobile (while `requested`).
   - **Decline reason chips** on Hospital Web & Crew Mobile refusal.
   - **ER Pre-Alert status badge** (`ER Confirmed Ready` / `Awaiting ER`) visible inside Crew Mobile.
2. **Real-World Polish (~45 min):**
   - Install `@react-native-community/netinfo` on Mobile for genuine offline queue auto-flush.
   - Add **Open in Google Maps** (`Navigate`) + **Call 108 / Call Hospital (`tel:`)** links.
   - Add **Share Family Link** (`Share.share`) on Mobile.
   - Add **Swap Unit** on Dispatcher Web `tracking` mode.
3. **Production Hardening (post-hackathon):**
   - Replace Demo OTP (`1234`) with Firebase Phone Auth + App Check.
   - Move matching/dispatch validation into Cloud Functions (Blaze plan) to prevent client-side race conditions completely.
   - Add unit tests for `firestoreGeo.ts` serialization + Playwright E2E smoke test across two browser contexts + mobile.
