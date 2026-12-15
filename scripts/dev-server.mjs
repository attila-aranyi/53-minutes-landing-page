// Local preview: serves dist/ and runs /api/book in-process.
// DEV_FAKE_DELIVERY=1 prints the stored request and the email instead of calling Sanity/Resend.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleBooking } from '../lib/booking.mjs';
import { makeDeps } from '../api/book.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const types = { '.html': 'text/html; charset=utf-8', '.mp4': 'video/mp4', '.jpg': 'image/jpeg' };
const port = Number(process.env.PORT || 8053);

http.createServer(async (req, res) => {
  if (req.url.startsWith('/api/book')) {
    let raw = ''; for await (const c of req) raw += c;
    let body; try { body = JSON.parse(raw); } catch { body = Object.fromEntries(new URLSearchParams(raw)); }
    const env = process.env;
    const deps = env.DEV_FAKE_DELIVERY
      ? { now: Date.now, getSettings: async () => ({ recipients: (env.BOOKING_NOTIFY_TO || 'editor-one@example.test,editor-two@example.test').split(',') }),
          storeBooking: async d => console.log('STORED', JSON.stringify(d)), sendEmail: async m => console.log('EMAIL', JSON.stringify({ to: m.to, subject: m.subject, reply_to: m.reply_to })) }
      : makeDeps(env);
    const out = await handleBooking(body, { BOOKING_FROM: 'dev@example.test', ...env }, deps);
    res.writeHead(out.status, { 'content-type': 'application/json' }); return res.end(JSON.stringify(out.body));
  }
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end('not found'); }
}).listen(port, () => console.log(`http://localhost:${port}`));
