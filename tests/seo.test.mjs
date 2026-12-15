import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('head carries canonical, share image, icons and valid JSON-LD', () => {
  for (const needle of [
    '<link rel="canonical" href="https://fiftythreeminutes.com/">',
    '<meta property="og:image" content="https://fiftythreeminutes.com/og.png">',
    '<meta property="og:url" content="https://fiftythreeminutes.com/">',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
  ]) assert.ok(html.includes(needle), needle);
  const ld = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
  assert.ok(ld, 'JSON-LD present');
  const data = JSON.parse(ld[1]);
  assert.ok(data['@graph'].some(n => n['@type'] === 'Organization'));
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, 'exactly one h1');
});

test('every icon and crawl file the head or robots.txt points to exists', async () => {
  for (const f of ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'og.png', 'site.webmanifest', 'robots.txt', 'sitemap.xml'])
    await access(new URL(`../public/${f}`, import.meta.url));
  const manifest = JSON.parse(await readFile(new URL('../public/site.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.icons.length, 2);
  assert.match(await readFile(new URL('../public/robots.txt', import.meta.url), 'utf8'), /Sitemap: https:\/\/fiftythreeminutes\.com\/sitemap\.xml/);
});

test('film watch page and video markup', async () => {
  const film = await readFile(new URL('../public/film.html', import.meta.url), 'utf8');
  const ld = JSON.parse(film.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld['@type'], 'VideoObject');
  for (const k of ['name', 'description', 'thumbnailUrl', 'uploadDate', 'contentUrl', 'duration']) assert.ok(ld[k], k);
  assert.ok(film.includes('<link rel="canonical" href="https://fiftythreeminutes.com/film">'));
  assert.ok(film.includes('src="/media/studio.en.vtt"'));
  const home = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.ok(home['@graph'].some(n => n['@type'] === 'VideoObject'));
  const vtt = await readFile(new URL('../media/studio.en.vtt', import.meta.url), 'utf8');
  assert.ok(vtt.startsWith('WEBVTT'));
  assert.match(await readFile(new URL('../public/sitemap.xml', import.meta.url), 'utf8'), /<loc>https:\/\/fiftythreeminutes\.com\/film<\/loc>/);
});
