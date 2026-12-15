// Vercel serverless function: POST /api/book
// Env (server only, set in Vercel project settings, never in the page):
//   SANITY_PROJECT_ID, SANITY_DATASET          which Sanity project holds settings and requests
//   SANITY_API_WRITE_TOKEN                     robot token with Editor rights (reads the private settings doc, writes requests)
//   RESEND_API_KEY, BOOKING_FROM               email delivery; BOOKING_FROM e.g. "Fifty-Three Minutes <visits@your-domain>"
//   BOOKING_NOTIFY_TO                          optional fallback recipients (comma separated) if the CMS list is empty
//   ALLOWED_ORIGINS                            optional, comma separated, e.g. https://fifty-three-minutes-landing.vercel.app
import { randomUUID } from 'node:crypto';
import { handleBooking, NOTIFY_DOC_ID } from '../lib/booking.mjs';

const API = '2025-02-19';
const hits = new Map(); // best-effort per-instance rate limit
const WINDOW_MS = 10 * 60 * 1000, MAX_HITS = 5;

function limited(ip, now) {
  const arr = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > MAX_HITS;
}

export function makeDeps(env, fetchImpl = fetch) {
  const pid = env.SANITY_PROJECT_ID, ds = env.SANITY_DATASET || 'production', token = env.SANITY_API_WRITE_TOKEN;
  const sanity = pid && token ? `https://${pid}.api.sanity.io/v${API}/data` : null;
  const auth = { authorization: `Bearer ${token}` };
  return {
    now: () => Date.now(),
    async getSettings() {
      if (!sanity) return null;
      const q = encodeURIComponent('*[_id == $id][0]{enabled, recipients, subjectPrefix, replyToVisitor, storeInSanity}');
      // published settings only; drafts in the Studio don't take effect until Publish
      const r = await fetchImpl(`${sanity}/query/${ds}?query=${q}&%24id=${encodeURIComponent(JSON.stringify(NOTIFY_DOC_ID))}&perspective=published`, { headers: auth });
      if (!r.ok) throw new Error(`sanity query ${r.status}`);
      return (await r.json()).result || null;
    },
    storeBooking: sanity ? async doc => {
      const r = await fetchImpl(`${sanity}/mutate/${ds}`, {
        method: 'POST', headers: { ...auth, 'content-type': 'application/json' },
        // "booking." prefix keeps requests private in a public dataset (dotted ids need a token to read)
        body: JSON.stringify({ mutations: [{ create: { _id: `booking.${randomUUID()}`, _type: 'bookingRequest', ...doc } }] }),
      });
      if (!r.ok) throw new Error(`sanity mutate ${r.status}`);
    } : null,
    sendEmail: env.RESEND_API_KEY ? async mail => {
      const r = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify(mail),
      });
      if (!r.ok) throw new Error(`resend ${r.status}`);
    } : null,
  };
}

export default async function handler(req, res) {
  const env = process.env;
  const wantsJson = String(req.headers.accept || '').includes('application/json');
  const reply = (status, body) => {
    if (!wantsJson && req.method === 'POST') { // plain form post without JS
      res.statusCode = 303; res.setHeader('location', body.ok ? '/#booked' : '/#book'); return res.end();
    }
    res.statusCode = status; res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'POST') { res.setHeader('allow', 'POST'); return reply(405, { ok: false, errors: ['method'] }); }

  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const origin = req.headers.origin;
  if (allowed.length && origin && !allowed.includes(origin)) return reply(403, { ok: false, errors: ['origin'] });

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  if (limited(ip, Date.now())) return reply(429, { ok: false, errors: ['rate'] });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = Object.fromEntries(new URLSearchParams(body)); } }
  const out = await handleBooking(body, env, makeDeps(env));
  return reply(out.status, out.body);
}
