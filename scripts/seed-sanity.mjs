// One-off: upload content/defaults.json as the first published landingPage document,
// and create the (empty) notification settings. Needs a token with Editor rights.
//   SANITY_PROJECT_ID=xxx SANITY_DATASET=production SANITY_API_WRITE_TOKEN=xxx node scripts/seed-sanity.mjs
// Uses createIfNotExists, so it never overwrites what the editors already changed.
import { readFile } from 'node:fs/promises';
import { NOTIFY_DOC_ID } from '../lib/booking.mjs';

const { SANITY_PROJECT_ID: pid, SANITY_DATASET: ds = 'production', SANITY_API_WRITE_TOKEN: token } = process.env;
if (!pid || !token) { console.error('Set SANITY_PROJECT_ID and SANITY_API_WRITE_TOKEN'); process.exit(1); }
const { _comment, ...content } = JSON.parse(await readFile(new URL('../content/defaults.json', import.meta.url), 'utf8'));
const mutations = [
  { createIfNotExists: { _id: 'landingPage', _type: 'landingPage', ...content } },
  // recipients intentionally empty: the editors add them in the Studio
  { createIfNotExists: { _id: NOTIFY_DOC_ID, _type: 'bookingNotifications', enabled: true, recipients: [], subjectPrefix: 'Visit request', replyToVisitor: true, storeInSanity: true } },
];
const r = await fetch(`https://${pid}.api.sanity.io/v2025-02-19/data/mutate/${ds}`, {
  method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ mutations }),
});
console.log(r.status, await r.text());
if (!r.ok) process.exit(1);
