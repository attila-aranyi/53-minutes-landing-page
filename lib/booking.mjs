// Booking request handling, kept free of network code so it can be unit-tested.
// Network calls go through the `deps` object passed to handleBooking().

export const LIMITS = { name: 120, email: 200, company: 160, phone: 40, message: 2000 };
const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;
export const MIN_FILL_MS = 2500; // faster than this from page load = bot
export const NOTIFY_DOC_ID = 'private.bookingNotifications'; // dotted id = never readable without a token

const clean = v => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim() : '');
const oneLine = v => clean(v).replace(/\s+/g, ' ');

/** Validate a submitted form. Returns {ok, data} or {ok:false, errors, spam}. */
export function validateBooking(body, now = Date.now()) {
  const b = body && typeof body === 'object' ? body : {};
  if (clean(b.website)) return { ok: false, spam: true, errors: ['spam'] };
  const t = Number(b.t);
  if (Number.isFinite(t) && t > 0 && now - t < MIN_FILL_MS) return { ok: false, spam: true, errors: ['spam'] };
  const data = {
    name: oneLine(b.name), email: oneLine(b.email).toLowerCase(), company: oneLine(b.company),
    phone: oneLine(b.phone), message: clean(b.message),
  };
  const errors = [];
  if (!data.name) errors.push('name');
  if (!data.company) errors.push('company');
  if (!EMAIL_RE.test(data.email)) errors.push('email');
  if (data.phone && !/^[+()0-9 .\-/]{5,}$/.test(data.phone)) errors.push('phone');
  for (const [k, max] of Object.entries(LIMITS)) if (data[k].length > max) errors.push(k);
  return errors.length ? { ok: false, errors: [...new Set(errors)] } : { ok: true, data };
}

export const parseRecipients = list =>
  [...new Set((Array.isArray(list) ? list : String(list || '').split(/[,;\s]+/))
    .map(x => oneLine(typeof x === 'string' ? x : x?.email).toLowerCase())
    .filter(x => EMAIL_RE.test(x)))];

/**
 * Work out who gets notified. The CMS setting (editable by the two editors) wins;
 * the BOOKING_NOTIFY_TO env var is only a fallback. No recipient is ever hard-coded.
 */
export function resolveNotification(settings, env = {}) {
  const s = settings || {};
  const fromCms = parseRecipients(s.recipients);
  const fromEnv = parseRecipients(env.BOOKING_NOTIFY_TO);
  const enabled = s.enabled !== false;
  const recipients = !enabled ? [] : fromCms.length ? fromCms : fromEnv;
  return {
    enabled,
    recipients,
    source: !enabled ? 'disabled' : fromCms.length ? 'cms' : fromEnv.length ? 'env' : 'none',
    subjectPrefix: oneLine(s.subjectPrefix) || 'Visit request',
    replyToVisitor: s.replyToVisitor !== false,
    storeInSanity: s.storeInSanity !== false,
  };
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function composeEmail(data, cfg, from, receivedAt) {
  const rows = [['Name', data.name], ['Email', data.email], ['Company', data.company], ['Phone', data.phone || '—'], ['Received', receivedAt]];
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n') + `\n\nWhich work takes the hours?\n${data.message || '—'}\n`;
  const html = `<table cellpadding="4">${rows.map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td>${esc(v)}</td></tr>`).join('')}</table>`
    + `<p><b>Which work takes the hours?</b></p><p style="white-space:pre-wrap">${esc(data.message || '—')}</p>`;
  const mail = { from, to: cfg.recipients, subject: `${cfg.subjectPrefix}: ${data.company} (${data.name})`.slice(0, 200), text, html };
  if (cfg.replyToVisitor) mail.reply_to = data.email;
  return mail;
}

/**
 * Full flow. deps: { getSettings(), storeBooking(doc), sendEmail(mail), now(), log }.
 * Returns {status, body}. A booking counts as received when it was stored OR emailed.
 */
export async function handleBooking(body, env, deps) {
  const log = deps.log || console;
  const v = validateBooking(body, deps.now());
  if (v.spam) return { status: 200, body: { ok: true } }; // don't tell bots they were caught
  if (!v.ok) return { status: 400, body: { ok: false, errors: v.errors } };

  let settings = null;
  try { settings = await deps.getSettings(); } catch (e) { log.warn('booking: could not read notification settings, using env fallback', e?.message); }
  const cfg = resolveNotification(settings, env);
  const receivedAt = new Date(deps.now()).toISOString();

  let stored = false, emailed = false;
  if (cfg.storeInSanity && deps.storeBooking) {
    try { await deps.storeBooking({ ...v.data, receivedAt, status: 'new', notifiedTo: cfg.recipients }); stored = true; }
    catch (e) { log.error('booking: storing in Sanity failed', e?.message); }
  }
  if (cfg.recipients.length && env.BOOKING_FROM && deps.sendEmail) {
    try { await deps.sendEmail(composeEmail(v.data, cfg, env.BOOKING_FROM, receivedAt)); emailed = true; }
    catch (e) { log.error('booking: sending the notification failed', e?.message); }
  } else {
    log.warn(`booking: no notification sent (recipients from ${cfg.source}, BOOKING_FROM ${env.BOOKING_FROM ? 'set' : 'missing'})`);
  }
  if (!stored && !emailed) return { status: 503, body: { ok: false, errors: ['unavailable'] } };
  return { status: 200, body: { ok: true } };
}
