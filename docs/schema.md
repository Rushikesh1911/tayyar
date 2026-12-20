# Tayyar — Firestore Schema

All collections run on the free **Firebase Spark plan** (no Cloud Functions required).

## Collections

### `users/{uid}`
Role profile linked to Firebase Auth UID.
| Field | Type | Notes |
| --- | --- | --- |
| `name` | `string` | Display name |
| `email` | `string` | Login email |
| `role` | `'dispatcher' \| 'crew' \| 'hospital' \| 'admin'` | Controls route guards & Firestore rules |
| `hospitalId` | `string?` | Assigned hospital ID (for `hospital` role) |
| `ambulanceId` | `string?` | Assigned ambulance ID (for `crew` role) |

### `hospitals/{id}`
Static metadata for 25 Mumbai/MMR hospitals.
| Field | Type | Notes |
| --- | --- | --- |
| `name` | `string` | Full hospital name |
| `shortName` | `string` | Compact map/heatmap label |
| `type` | `'BMC' \| 'private'` | Municipal vs private |
| `lat`, `lng` | `number` | Approximate WGS84 coordinates |
| `area` | `string` | Mumbai locality |
| `capabilities` | `Capability[]` | Subset of `CT`, `cathlab`, `trauma`, `NICU`, `obstetric`, `ventilator` |
| `feedStatus` | `'live' \| 'simulated' \| 'none'` | `none` triggers "Call to confirm" & caps confidence at `0.40` |
| `phone` | `string?` | Emergency desk number |

### `hospitals/{id}/capacity/current`
Realtime bed/specialist snapshot.
| Field | Type | Notes |
| --- | --- | --- |
| `icuFree` | `number` | Available ICU beds |
| `ventFree` | `number` | Available ventilators |
| `bloodByGroup` | `Record<BloodGroup, number>` | Units per group (`O+`, `O-`, `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`) |
| `specialists` | `{ cardiologist, neurosurgeon, trauma, obstetric }` | On-duty counts |
| `erLoad` | `number` | `0–100` percentage |
| `updatedAt` | `number` | Epoch ms |
| `source` | `'simulated' \| 'manual'` | Always visibly labeled |

### `incidents/{id}`
Active and historical ambulance dispatches. Authenticated staff only.
| Field | Type | Notes |
| --- | --- | --- |
| `condition` | `'stroke' \| 'cardiac' \| 'trauma' \| 'obstetric'` | Emergency type |
| `severity` | `1 \| 2 \| 3` | 1=Moderate, 2=High, 3=Critical |
| `ageBand` | `AgeBand` | `0-12` .. `75+` |
| `pickup` | `{ lat, lng, label }` | Map pin or preset area |
| `status` | `'created' \| 'matched' \| 'enroute' \| 'arrived' \| 'declined' \| 'rerouted' \| 'closed'` | Lifecycle state |
| `assignedHospitalId` | `string \| null` | Current destination |
| `assignedHospitalName` | `string?` | Denormalized name |
| `excludedHospitalIds` | `string[]` | Declined/refused hospitals skipped on reroute |
| `candidates` | `MatchCandidate[]` | Top 3 with full score breakdown |
| `crewId` | `string \| null` | Assigned ambulance ID |
| `etaSeconds` | `number` | Adjusted ETA (OSRM/haversine × TOD × monsoon) |
| `routeGeoJson` | `LineString \| null` | GeoJSON polyline |
| `trackToken` | `string` | Unguessable token for `publicTracking/{token}` |
| `createdAt`, `updatedAt` | `number` | Epoch ms |
| `createdBy` | `string` | Dispatcher name |
| `rerouteCount` | `number?` | Number of auto-reroutes |
| `redirectionAvoided` | `boolean?` | True when matcher skipped a closer unready ER |

### `incidents/{id}/events/{eid}`
Append-only audit timeline (`update`/`delete` denied in `firestore.rules`).
| Field | Type | Notes |
| --- | --- | --- |
| `type` | `IncidentEventType` | `created`, `matched`, `dispatched`, `alert_sent`, `alert_accepted`, `alert_declined`, `enroute`, `arrived`, `refused`, `rerouted`, `closed`, `note` |
| `actor` | `string` | Staff member name or `System` |
| `detail` | `string` | Human-readable audit note |
| `ts` | `number` | Epoch ms |

### `alerts/{id}`
**Privacy contract**: NO patient name, phone, or PII anywhere in `alerts`.
| Field | Type | Notes |
| --- | --- | --- |
| `hospitalId` | `string` | Target hospital |
| `incidentId` | `string` | Linked incident |
| `condition` | `Condition` | Emergency type |
| `severity` | `1 \| 2 \| 3` | Severity level |
| `ageBand` | `AgeBand` | Age band only |
| `etaSeconds` | `number` | Initial ETA for live countdown |
| `requiredTeam` | `string[]` | Team checklist |
| `status` | `'sent' \| 'accepted' \| 'declined'` | Hospital response |
| `ts` | `number` | Sent timestamp |
| `respondedAt` | `number?` | Response timestamp |
| `declineReason` | `string?` | Reason if declined |

### `publicTracking/{trackToken}`
Minimal unauthenticated companion doc for family view (`/track/[incidentId]?t=<token>`). Public `get` only (`list` denied). Security rules strictly enforce only these 4 keys:
| Field | Type |
| --- | --- |
| `status` | `IncidentStatus` |
| `destinationHospitalName` | `string` |
| `etaSeconds` | `number` |
| `updatedAt` | `number` |

### `ambulances/{id}`
3 seeded Mumbai 108 units with `callsign`, `vehicleNo`, `area`, `status`, `lat`, `lng`, `activeIncidentId`.

### `settings/global`
Global demo & routing switches: `monsoonMode`, `peakHourMode`, `timeOfDayMode`, `simulatorRunning`, `lastSimulatedAt`.
