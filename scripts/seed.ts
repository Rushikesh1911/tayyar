/**
 * Tayyar Firestore + Firebase Auth seed script.
 * Usage: npm run seed
 *
 * Requires service account credentials via either:
 *   - GOOGLE_APPLICATION_CREDENTIALS=./service-account.json
 *   - FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'
 */
import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { DEMO_ACCOUNTS } from '../src/constants/mumbai';
import { serializeIncidentForFirestore } from '../src/lib/firestoreGeo';
import { buildSeedBundle } from '../src/services/demoData';

function initAdmin() {
  const inlineJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;

  if (inlineJson) {
    const parsed = JSON.parse(inlineJson);
    return initializeApp({ credential: cert(parsed) });
  }

  if (credPath) {
    const resolved = path.resolve(process.cwd(), credPath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Service account JSON not found at ${resolved}`);
    }
    const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
    return initializeApp({ credential: cert(parsed) });
  }

  return initializeApp({ credential: applicationDefault() });
}

async function main() {
  console.log('🚑 Seeding Tayyar (Mumbai Golden-Hour Routing)...');
  initAdmin();
  const auth = getAuth();
  const db = getFirestore();
  const password = process.env.DEMO_USER_PASSWORD || 'TayyarDemo!2026';

  const bundle = buildSeedBundle(Date.now());

  // 1. Seed 4 demo Firebase Auth users + users/{uid} role profiles
  console.log('👤 Creating/updating 4 demo users...');
  for (const acc of DEMO_ACCOUNTS) {
    let uid: string;
    try {
      const existing = await auth.getUserByEmail(acc.email);
      uid = existing.uid;
      await auth.updateUser(uid, { password, displayName: acc.name });
    } catch {
      const created = await auth.createUser({
        email: acc.email,
        password,
        displayName: acc.name,
      });
      uid = created.uid;
    }

    const profile: Record<string, string> = {
      name: acc.name,
      email: acc.email,
      role: acc.role,
    };
    if (acc.hospitalId) profile.hospitalId = acc.hospitalId;
    if (acc.ambulanceId) profile.ambulanceId = acc.ambulanceId;

    await db.collection('users').doc(uid).set(profile, { merge: true });
    console.log(`   ✓ ${acc.role.padEnd(10)} ${acc.email} (uid: ${uid})`);
  }

  // 2. Seed 25 real Mumbai hospitals + capacity/current
  console.log(`🏥 Seeding ${bundle.hospitals.length} Mumbai hospitals...`);
  const hospBatch = db.batch();
  for (const h of bundle.hospitals) {
    const hRef = db.collection('hospitals').doc(h.id);
    hospBatch.set(hRef, h, { merge: true });
    const cRef = hRef.collection('capacity').doc('current');
    hospBatch.set(cRef, bundle.capacities[h.id], { merge: true });
  }
  await hospBatch.commit();

  // 3. Seed 3 ambulances
  console.log(`🚑 Seeding ${bundle.ambulances.length} ambulances...`);
  const ambBatch = db.batch();
  for (const a of bundle.ambulances) {
    ambBatch.set(db.collection('ambulances').doc(a.id), a, { merge: true });
  }
  await ambBatch.commit();

  // 4. Global settings
  console.log('⚙️  Seeding settings/global...');
  await db.collection('settings').doc('global').set(bundle.settings, { merge: true });

  // 5. Sample incidents, events, alerts, and minimal publicTracking docs
  console.log(`📋 Seeding ${bundle.incidents.length} sample incidents & alerts...`);
  for (const inc of bundle.incidents) {
    await db.collection('incidents').doc(inc.id).set(serializeIncidentForFirestore(inc), { merge: true });
    const evs = bundle.eventsByIncident[inc.id] || [];
    for (const ev of evs) {
      await db
        .collection('incidents')
        .doc(inc.id)
        .collection('events')
        .doc(ev.id)
        .set(ev, { merge: true });
    }
  }
  for (const alert of bundle.alerts) {
    await db.collection('alerts').doc(alert.id).set(alert, { merge: true });
  }
  for (const [token, docData] of Object.entries(bundle.publicTracking)) {
    await db.collection('publicTracking').doc(token).set(docData, { merge: true });
  }

  console.log('\n✅ Seed complete!');
  console.log(`   Demo password: ${password}`);
  console.log('   Sample family tracking URL: /track/inc-demo-101?t=tayyardemo101trk');
}

main().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
