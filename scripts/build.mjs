// Build step for Vercel: index.html + published Sanity copy -> dist/.
// Without SANITY_PROJECT_ID (or if Sanity can't be reached and CMS_STRICT is not set)
// it falls back to content/defaults.json, so the page always builds.
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = '2025-02-19';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = s => esc(s).replace(/"/g, '&quot;');
const get = (obj, key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

export function merge(defaults, cms) {
  if (cms == null) return defaults;
  if (typeof defaults !== 'object' || Array.isArray(defaults)) return cms === '' ? defaults : cms;
  const out = {};
  for (const k of Object.keys(defaults)) out[k] = merge(defaults[k], cms[k]);
  return out;
}

/** Wrap the LAST occurrence of `part` in <tag>. If part is missing or not found, plain text. */
export function withMark(text, part, tag, warn) {
  if (!part) return esc(text);
  const i = text.lastIndexOf(part);
  if (i < 0) { warn(`"${part}" is not in "${text}", rendered without <${tag}>`); return esc(text); }
  return esc(text.slice(0, i)) + `<${tag}>` + esc(part) + `</${tag}>` + esc(text.slice(i + part.length));
}

export const minutes = n => `${Number(n)}′`;

export function render(html, c, warn = console.warn) {
  let out = html;
  let count = 0;
  // element text: <tag ... data-cms="key" [data-cms-em="key"] [data-cms-b="key"] ...>inner</tag>
  out = out.replace(/<(title|a|h1|h2|p|span|button)(\s[^>]*?\bdata-cms="([^"]+)"[^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, attrs, key) => {
    const text = get(c, key);
    if (typeof text !== 'string') { warn(`no content for ${key}, kept the HTML default`); return m; }
    const em = /\bdata-cms-em="([^"]+)"/.exec(attrs), b = /\bdata-cms-b="([^"]+)"/.exec(attrs);
    const inner = em ? withMark(text, get(c, em[1]), 'em', warn) : b ? withMark(text, get(c, b[1]), 'b', warn) : esc(text);
    count++;
    return `<${tag}${attrs}>${inner}</${tag}>`;
  });
  // attributes: data-cms-attr="attr:key;attr2:key2"
  out = out.replace(/<[a-z]+\s[^>]*\bdata-cms-attr="([^"]+)"[^>]*>/g, (tagHtml, spec) => {
    for (const pair of spec.split(';')) {
      const [attr, key] = pair.split(':');
      const v = get(c, key);
      if (typeof v !== 'string') { warn(`no content for ${key}`); continue; }
      const re = new RegExp(`(\\s${attr.replace(/[-]/g, '\\-')}=")[^"]*(")`);
      tagHtml = tagHtml.replace(re, (_, a, z) => a + escAttr(v) + z);
      count++;
    }
    return tagHtml;
  });
  // minutes in the bars, and the after/before ratio
  out = out.replace(/(<span data-cms-min="([^"]+)">)[^<]*(<\/span>)/g, (m, a, key, z) => {
    const n = get(c, key);
    return Number.isFinite(Number(n)) && Number(n) > 0 ? (count++, a + minutes(n) + z) : m;
  });
  out = out.replace(/<i data-cms-ratio="([^"]+)"[^>]*><\/i>/g, (m, key) => {
    const s = get(c, key) || {};
    const r = Number(s.afterMinutes) / Number(s.beforeMinutes);
    if (!(r > 0 && r <= 1)) { warn('measured minutes are not a valid before/after pair, kept the default bars'); return m; }
    const v = String(Math.round(r * 1000) / 1000);
    count++;
    return `<i data-cms-ratio="${key}" data-s="${v}" style="transform:scaleX(${v})"></i>`;
  });
  // horizon statement + question (the question words light up last)
  out = out.replace(/(<p class="statement" id="statement" data-q=")[^"]*(">)[^<]*(<\/p>)/, (m, a, mid, z) => {
    const st = get(c, 'horizon.statement'), q = get(c, 'horizon.question') || '';
    if (typeof st !== 'string') return m;
    count++;
    return a + escAttr(q) + mid + esc([st, q].filter(Boolean).join(' ')) + z;
  });
  return { html: out, replaced: count };
}

export async function fetchCms(env, fetchImpl = fetch) {
  const pid = env.SANITY_PROJECT_ID; if (!pid) return null;
  const ds = env.SANITY_DATASET || 'production';
  const q = encodeURIComponent('*[_id == "landingPage"][0]');
  const r = await fetchImpl(`https://${pid}.apicdn.sanity.io/v${API}/data/query/${ds}?query=${q}&perspective=published`);
  if (!r.ok) throw new Error(`Sanity query failed: ${r.status}`);
  return (await r.json()).result;
}

async function main() {
  const env = process.env;
  const defaults = JSON.parse(await readFile(path.join(root, 'content/defaults.json'), 'utf8'));
  let cms = null, source = 'defaults';
  try { cms = await fetchCms(env); if (cms) source = `sanity:${env.SANITY_PROJECT_ID}/${env.SANITY_DATASET || 'production'}`; }
  catch (e) { if (env.CMS_STRICT) throw e; console.warn(`CMS unavailable (${e.message}); building with content/defaults.json`); }
  if (env.SANITY_PROJECT_ID && !cms && !env.CMS_STRICT) console.warn('No published landingPage document yet; building with defaults.');
  const content = merge(defaults, cms);
  const template = await readFile(path.join(root, 'index.html'), 'utf8');
  const { html, replaced } = render(template, content);
  const dist = path.join(root, 'dist');
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  await writeFile(path.join(dist, 'index.html'), html);
  await cp(path.join(root, 'media'), path.join(dist, 'media'), { recursive: true });
  await cp(path.join(root, 'public'), dist, { recursive: true });
  console.log(`built dist/index.html from ${source} (${replaced} fields)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch(e => { console.error(e); process.exit(1); });
