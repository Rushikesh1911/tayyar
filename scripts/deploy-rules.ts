/**
 * Publishes firestore.rules directly to Firebase using service-account.json
 * via the official firebase-admin/security-rules SDK.
 * Usage: npx tsx scripts/deploy-rules.ts
 */
import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import { initializeApp, cert } from 'firebase-admin/app';
import { getSecurityRules } from 'firebase-admin/security-rules';

async function main() {
  const credPath = path.resolve(
    process.cwd(),
    process.env.GOOGLE_APPLICATION_CREDENTIALS || './service-account.json'
  );
  if (!fs.existsSync(credPath)) {
    throw new Error(`Service account JSON not found at ${credPath}`);
  }
  const sa = JSON.parse(fs.readFileSync(credPath, 'utf8'));
  initializeApp({ credential: cert(sa) });

  const rulesSource = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const rulesClient = getSecurityRules();

  console.log(`🔒 Publishing firestore.rules to project ${sa.project_id}...`);
  const ruleset = await rulesClient.releaseFirestoreRulesetFromSource(rulesSource);
  console.log(`✅ Released ruleset: ${ruleset.name}`);
}

main().catch((err) => {
  console.error('❌ Failed to publish firestore.rules:', err);
  process.exit(1);
});
