import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBooking, resolveNotification, composeEmail, handleBooking, parseRecipients, NOTIFY_DOC_ID } from '../lib/booking.mjs';
import { makeDeps } from '../api/book.mjs';

const NOW = 1_800_000_000_000;
const good = { name: ' Ada  Lovelace ', email: 'Ada@Example.com', company: 'Analytical Ltd', phone: '+31 20 123 4567', message: 'Invoices\nall day', t: String(NOW - 60_000), website: '' };

test('valid booking is normalised', () => {
  const v = validateBooking(good, NOW);
  assert.equal(v.ok, true);
  assert.deepEqual(v.data, { name: 'Ada Lovelace', email: 'ada@example.com', company: 'Analytical Ltd', phone: '+31 20 123 4567', message: 'Invoices\nall day' });
});

test('missing and malformed fields are reported', () => {
  const v = validateBooking({ name: '', email: 'nope', company: '', phone: 'call me', t: '' }, NOW);
  assert.deepEqual(v.errors.sort(), ['company', 'email', 'name', 'phone']);
  assert.deepEqual(validateBooking({ ...good, message: 'x'.repeat(2001) }, NOW).errors, ['message']);
  assert.deepEqual(validateBooking({ ...good, email: 'a@b.c, evil@x.com' }, NOW).errors, ['email']);
});

test('honeypot and too-fast submissions count as spam', () => {
  assert.equal(validateBooking({ ...good, website: 'http://spam' }, NOW).spam, true);
  assert.equal(validateBooking({ ...good, t: String(NOW - 500) }, NOW).spam, true);
});

test('recipients: CMS wins, env is fallback, nothing is hard-coded', () => {
  assert.deepEqual(resolveNotification(null, {}).recipients, []);
  assert.equal(resolveNotification(null, {}).source, 'none');
  assert.deepEqual(resolveNotification(null, { BOOKING_NOTIFY_TO: 'a@x.io, b@x.io;bad' }).recipients, ['a@x.io', 'b@x.io']);
  const cms = resolveNotification({ recipients: ['One@x.io', 'one@x.io', 'two@x.io'] }, { BOOKING_NOTIFY_TO: 'env@x.io' });
  assert.deepEqual(cms.recipients, ['one@x.io', 'two@x.io']);
  assert.equal(cms.source, 'cms');
  const off = resolveNotification({ enabled: false, recipients: ['one@x.io'] }, { BOOKING_NOTIFY_TO: 'env@x.io' });
  assert.deepEqual(off.recipients, []);
  assert.equal(off.source, 'disabled');
  assert.deepEqual(parseRecipients(undefined), []);
});

test('email escapes visitor input and sets reply-to', () => {
  const cfg = resolveNotification({ recipients: ['team@x.io'], subjectPrefix: 'Visit' }, {});
  const m = composeEmail({ ...validateBooking(good, NOW).data, company: '<script>x</script>' }, cfg, 'Site <s@x.io>', 'T');
  assert.equal(m.reply_to, 'ada@example.com');
  assert.deepEqual(m.to, ['team@x.io']);
  assert.ok(m.subject.startsWith('Visit: <script>'));
  assert.ok(!m.html.includes('<script>'));
  assert.ok(m.html.includes('&lt;script&gt;'));
  const noReply = composeEmail(validateBooking(good, NOW).data, resolveNotification({ recipients: ['t@x.io'], replyToVisitor: false }, {}), 'f@x.io', 'T');
  assert.equal(noReply.reply_to, undefined);
});

const fakeDeps = (over = {}) => {
  const calls = { stored: [], sent: [] };
  return { calls, deps: { now: () => NOW, log: { warn() {}, error() {} }, getSettings: async () => ({ recipients: ['team@x.io'] }),
    storeBooking: async d => { calls.stored.push(d); }, sendEmail: async m => { calls.sent.push(m); }, ...over } };
};

test('flow: stores and emails', async () => {
  const { calls, deps } = fakeDeps();
  const r = await handleBooking(good, { BOOKING_FROM: 'f@x.io' }, deps);
  assert.equal(r.status, 200);
  assert.equal(calls.stored.length, 1);
  assert.equal(calls.stored[0].status, 'new');
  assert.deepEqual(calls.sent[0].to, ['team@x.io']);
});

test('flow: no recipients configured still keeps the request', async () => {
  const { calls, deps } = fakeDeps({ getSettings: async () => null });
  const r = await handleBooking(good, { BOOKING_FROM: 'f@x.io' }, deps);
  assert.equal(r.status, 200);
  assert.equal(calls.sent.length, 0);
  assert.equal(calls.stored.length, 1);
});

test('flow: settings unreachable -> env fallback', async () => {
  const { calls, deps } = fakeDeps({ getSettings: async () => { throw new Error('down'); } });
  await handleBooking(good, { BOOKING_FROM: 'f@x.io', BOOKING_NOTIFY_TO: 'env@x.io' }, deps);
  assert.deepEqual(calls.sent[0].to, ['env@x.io']);
});

test('flow: nothing stored and nothing sent is an error, never a silent success', async () => {
  const { deps } = fakeDeps({ storeBooking: async () => { throw new Error('x'); }, sendEmail: async () => { throw new Error('y'); } });
  assert.equal((await handleBooking(good, { BOOKING_FROM: 'f@x.io' }, deps)).status, 503);
  const none = fakeDeps({ getSettings: async () => null, storeBooking: null, sendEmail: null });
  assert.equal((await handleBooking(good, {}, none.deps)).status, 503);
});

test('flow: invalid -> 400, spam -> silent 200 with no side effects', async () => {
  const { calls, deps } = fakeDeps();
  assert.equal((await handleBooking({ ...good, email: 'x' }, {}, deps)).status, 400);
  assert.equal((await handleBooking({ ...good, website: 'x' }, { BOOKING_FROM: 'f' }, deps)).status, 200);
  assert.equal(calls.stored.length + calls.sent.length, 0);
});

test('Sanity and Resend requests have the expected shape', async () => {
  const seen = [];
  const f = async (url, init = {}) => { seen.push({ url, init }); return { ok: true, json: async () => ({ result: { recipients: ['t@x.io'] } }) }; };
  const d = makeDeps({ SANITY_PROJECT_ID: 'p1', SANITY_DATASET: 'production', SANITY_API_WRITE_TOKEN: 'tok', RESEND_API_KEY: 'rk' }, f);
  assert.deepEqual(await d.getSettings(), { recipients: ['t@x.io'] });
  assert.ok(seen[0].url.startsWith('https://p1.api.sanity.io/v2025-02-19/data/query/production?query='));
  assert.ok(decodeURIComponent(seen[0].url).includes(`$id="${NOTIFY_DOC_ID}"`));
  assert.equal(seen[0].init.headers.authorization, 'Bearer tok');
  await d.storeBooking({ name: 'n' });
  const mut = JSON.parse(seen[1].init.body).mutations[0].create;
  assert.match(mut._id, /^booking\.[0-9a-f-]{36}$/);
  assert.equal(mut._type, 'bookingRequest');
  await d.sendEmail({ to: ['t@x.io'] });
  assert.equal(seen[2].url, 'https://api.resend.com/emails');
  assert.equal(makeDeps({}).storeBooking, null);
  assert.equal(makeDeps({}).sendEmail, null);
});
