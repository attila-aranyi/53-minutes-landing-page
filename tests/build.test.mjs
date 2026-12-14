import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { render, merge, withMark, fetchCms } from '../scripts/build.mjs';

const tpl = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const defaults = JSON.parse(await readFile(new URL('../content/defaults.json', import.meta.url), 'utf8'));
const strip = s => s.replace(/ data-cms[a-z-]*="[^"]*"/g, '').replace(/"0\.025"|scaleX\(0\.025\)/g, m => m.replace('0.', '.'));

test('defaults reproduce the live page exactly (apart from markers)', () => {
  const warns = [];
  const { html, replaced } = render(tpl, defaults, w => warns.push(w));
  assert.deepEqual(warns, []);
  assert.ok(replaced >= 30, `replaced ${replaced}`);
  assert.equal(strip(html), strip(tpl));
});

test('CMS values are escaped and placed, emphasis and bars follow', () => {
  const c = merge(defaults, {
    hero: { headline: 'Less typing, <more> doing.', headlineEmphasis: 'doing.', fact: 'Now 9 minutes & falling.', factHighlight: '9 minutes' },
    measured: { beforeMinutes: 300, afterMinutes: 30 },
    horizon: { statement: 'All yours.', question: 'Now what?' },
    seo: { description: 'Say "hi"' },
    booking: { success: 'Got it <3' },
  });
  const { html } = render(tpl, c, () => {});
  assert.ok(html.includes('>Less typing, &lt;more&gt; <em>doing.</em></h1>'));
  assert.ok(html.includes('Now <b>9 minutes</b> &amp; falling.'));
  assert.ok(html.includes('>300′</span>') && html.includes('>30′</span>'));
  assert.ok(html.includes('data-s="0.1" style="transform:scaleX(0.1)"'));
  assert.ok(html.includes('data-q="Now what?">All yours. Now what?</p>'));
  assert.ok(html.includes('content="Say &quot;hi&quot;"'));
  assert.ok(html.includes('data-ok="Got it &lt;3"'));
  assert.ok(!html.includes('<more>'));
});

test('bad emphasis or bars degrade gracefully with a warning', () => {
  const warns = [];
  const c = merge(defaults, { above: { heading: 'New heading', headingEmphasis: 'not there' }, measured: { beforeMinutes: 10, afterMinutes: 50 } });
  const { html } = render(tpl, c, w => warns.push(w));
  assert.ok(html.includes('>New heading</h2>'));
  assert.ok(html.includes('data-s=".025"'), 'default bars kept');
  assert.equal(warns.length, 2);
  assert.equal(withMark('a b', '', 'em', () => {}), 'a b');
});

test('empty CMS strings fall back to defaults', () => {
  assert.equal(merge(defaults, { hero: { lede: '' } }).hero.lede, defaults.hero.lede);
});

test('fetchCms: no project id -> null; queries the published landingPage on the CDN', async () => {
  assert.equal(await fetchCms({}), null);
  let url;
  const r = await fetchCms({ SANITY_PROJECT_ID: 'p1' }, async u => { url = u; return { ok: true, json: async () => ({ result: { _id: 'landingPage' } }) }; });
  assert.equal(r._id, 'landingPage');
  assert.ok(url.startsWith('https://p1.apicdn.sanity.io/') && url.includes('perspective=published'));
});
