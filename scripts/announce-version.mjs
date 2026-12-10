// Runs in GitHub Actions after a merge to main.
// 1) waits until the live site actually serves the new version.json (GitHub Pages deploy takes ~1 min)
// 2) writes that version to Firestore (sidebar/appVersion) so every open copy of the app shows the Update bar instantly.
import fs from 'node:fs';
import admin from 'firebase-admin';

const SITE = process.env.SITE_URL || 'https://bcova.github.io/EPPL-Socials';
const APP_ID = 'eppl-staff-hub';
const want = JSON.parse(fs.readFileSync('version.json', 'utf8')).version;

async function live() {
  try {
    const r = await fetch(`${SITE}/version.json?ts=${Date.now()}`, { cache: 'no-store' });
    return r.ok ? (await r.json()).version : null;
  } catch { return null; }
}

let seen = null;
for (let i = 0; i < 40; i++) {            // up to ~10 minutes
  seen = await live();
  if (seen === want) break;
  await new Promise(r => setTimeout(r, 15000));
}
if (seen !== want) {
  console.error(`Live site still serves ${seen}, expected ${want}. Not announcing.`);
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
await admin.firestore()
  .doc(`artifacts/${APP_ID}/public/data/sidebar/appVersion`)
  .set({ version: want, announcedAt: Date.now() });
console.log(`Announced version ${want}`);
