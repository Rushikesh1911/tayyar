# Tayyar — Golden-Hour Ambulance Routing & Hospital Pre-Alert (Mumbai)

> **"Not the nearest hospital. The ready one."**

Tayyar is a responsive web & mobile-compatible Expo (React Native Web) application built for Mumbai's golden-hour emergency response. It pairs a transparent clinical readiness matching engine with realtime hospital pre-alerts, automatic rerouting on refusal/decline, offline crew resilience, and a privacy-minimal family tracking link — all running on the **free Firebase Spark plan** with zero Cloud Functions.

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["Expo (React Native Web) + Zustand"]
    D[Dispatcher Console]
    H[Hospital Pre-Alert Desk]
    C[Ambulance Crew View]
    A[Admin & Simulator]
    F[Family Tracker<br/>/track/:id?t=token]
  end

  subgraph Engine["Pure Core Services"]
    M["match.ts<br/>Hard filter + weighted score"]
    R["routing.ts<br/>OSRM (3s timeout) + Haversine 25km/h"]
    SIM["simulatorService.ts<br/>15s capacity drift"]
  end

  subgraph External["Free Infrastructure"]
    OSRM["Public OSRM API<br/>router.project-osrm.org"]
    OSM["OpenStreetMap Tiles<br/>(react-leaflet)"]
    FBAuth["Firebase Auth<br/>Email/Password + Roles"]
    FS["Cloud Firestore<br/>Realtime onSnapshot + Offline Cache"]
  end

  D --> M
  M --> R
  R -->|3s timeout| OSRM
  D & C --> OSM
  D & H & C & A --> FBAuth
  D & H & C & A <--> FS
  SIM --> FS
  F -->|get only, 4 fields| FS
```

---

## Matching Engine (`src/lib/match.ts`)

1. **Hard Filter**:
   - `stroke`: requires `CT` capability + neurosurgeon/neurologist on duty
   - `cardiac`: requires `cathlab` capability + cardiologist on duty
   - `trauma`: requires `trauma` capability + trauma specialist + `icuFree > 0` + blood stock > 0
   - `obstetric`: requires `obstetric` + `NICU` capabilities + obstetrician on duty
   - Hospitals with `feedStatus: 'none'` pass static capability checks so they remain visible as `"Call to confirm"` fallbacks.
2. **Weighted Score (0–100)**:
   $$\text{Score} = 0.40 \times \text{Readiness} + 0.35 \times \text{ETA} + 0.15 \times \text{DataConfidence} + 0.10 \times \text{LoadScore}$$
   - **ETA** = route duration × time-of-day multiplier (`peak` 1.6×, `normal` 1.0×, `night` 0.8×) × monsoon flood-zone penalty (Hindmata, Kurla, Sion, Andheri Subway).
   - **Data Confidence**: `live` = 100 (decays with age), `simulated` = 82 (decays with age), `none` = capped strictly at **40** (`0.40`) and flagged **CALL TO CONFIRM**.
3. **Decision support only**: dispatcher always reviews the top 3 breakdown cards and confirms dispatch.

---

## Real vs. Simulated Data

| Dataset | Source | Status |
| --- | --- | --- |
| 25 Mumbai/MMR hospitals (names, BMC/private type, approximate lat/lng, areas) | Curated real-world list in `src/constants/mumbai.ts` | **Real (approx. coords)** |
| Flood-prone zones (Hindmata, Kurla, Sion, Andheri Subway) | Known Mumbai monsoon bottlenecks | **Real locations / modeled penalty** |
| Driving routes & durations | Public OSRM demo server (3s timeout) + Haversine fallback (25 km/h) | **Live API with fallback** |
| Bed counts, ventilators, blood stock, specialists on duty, ER load | In-app 15s simulator (`source: simulated`) or manual hospital edit (`source: manual`) | **SIMULATED** (clearly badged) |
| 3 hospitals with `feedStatus: 'none'` (Rajawadi, Bhabha Kurla, Shatabdi Govandi) | Intentionally unverified | **Fallback demo** |
| Incidents, alerts, analytics KPIs ("redirections avoided") | Seed script + live demo actions | **SIMULATED DEMO DATA** |

---

## Setup & Commands

1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Configure Firebase (optional — app also offers Local Preview Mode without `.env`)**
   - Copy `.env.example` to `.env` and fill your Firebase Web App keys.
   - Download a service account JSON from Firebase Console → Project Settings → Service accounts, save as `service-account.json` (git-ignored).
   - Copy `.firebaserc.example` to `.firebaserc` and put your Firebase project ID.
   - Enable **Email/Password** in Firebase Auth and create a **Firestore** database.
3. **Seed Firestore + 4 Demo Users**
   ```bash
   npm run seed
   ```
4. **Run unit tests (matcher & routing)**
   ```bash
   npm test
   ```
5. **Start dev server**
   ```bash
   npm run dev
   ```
6. **Build static web bundle for Firebase Hosting (`dist/`)**
   ```bash
   npm run build
   ```
7. **Deploy Hosting + Firestore rules & indexes**
   ```bash
   npm run deploy
   ```

### Pre-seeded Demo Accounts
Default password: `TayyarDemo!2026` (override via `DEMO_USER_PASSWORD` / `EXPO_PUBLIC_DEMO_PASSWORD`)
- **Dispatcher**: `dispatcher@tayyar.demo`
- **Crew (`MH-01-EM-1081`)**: `crew@tayyar.demo`
- **Hospital (`KEM Parel`)**: `hospital@tayyar.demo`
- **Admin**: `admin@tayyar.demo`

### Firestore Schema
See [schema.md](./schema.md) for full collection documentation, privacy guarantees, and security rules details.
