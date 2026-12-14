// Saves the text of every public page, post, advisory, office and program on tabacocity.com.ph,
// plus the list of uploaded files, from the site's public WordPress API. Run daily: Git history then
// shows every change the city makes (a new advisory, an edited hotline, a removed document).
//
//   node scripts/snapshot.mjs
//
// Writes site/<type>/<id>-<slug>.md (front matter + plain text) and site/<type>/index.tsv, and
// site/media.tsv (uploaded files: date, type, title, URL). Items the city removes are kept here and
// marked `removed:` in their front matter. New pages, posts, advisories and documents are added to
// wayback/urls-0-new.txt so the Wayback job saves them. Bidders' sworn statements are left out of
// the Wayback list (they hold personal details).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const API = 'https://tabacocity.com.ph/wp-json/wp/v2/';
const TYPES = ['pages', 'posts', 'tabaco_advisory', 'tabaco_office', 'tco_program'];
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; tabaco-archive)' };
const PRIVATE = /sworn|affidavit|personal[-_ ]?data/i; // never sent to the Wayback Machine
const sleep = ms => new Promise(r => setTimeout(r, ms));
const today = new Date().toISOString().slice(0, 10);

async function all(base, fields) {
  const out = [];
  for (let page = 1; ; page++) {
    const url = `${API}${base}?per_page=100&page=${page}&_fields=${fields}`;
    let r;
    for (let t = 1; t <= 4; t++) {
      r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) }).catch(() => null);
      if (r && (r.ok || r.status === 400)) break;
      await sleep(15000 * t);
    }
    if (!r || r.status === 400) break; // 400 = past the last page
    if (!r.ok) throw new Error(`${base} page ${page}: HTTP ${r.status}`);
    const rows = await r.json();
    out.push(...rows);
    if (page >= Number(r.headers.get('x-wp-totalpages') || 1)) break;
    await sleep(1500);
  }
  return out;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…' };
const decode = s =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m)
    .replace(/&#8217;/g, '’');
// HTML to readable plain text: keeps paragraphs, list items, headings and link targets.
const text = html =>
  decode(
    (html || '')
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, h, t) => `${t} (${h})`)
      .replace(/<h([1-6])[^>]*>/gi, (_, n) => '\n\n' + '#'.repeat(+n) + ' ')
      .replace(/<li[^>]*>/gi, '\n- ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|ul|ol|table|tr|section|article)>/gi, '\n\n')
      .replace(/<\/t[dh]>/gi, ' | ')
      .replace(/<[^>]+>/g, ''),
  )
    .split('\n')
    .map(l => l.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
const yaml = s => JSON.stringify(String(s ?? ''));
const tsv = s => String(s ?? '').replace(/[\t\r\n]+/g, ' ');

const newUrls = new Set();
const known = new Set(
  fs
    .readdirSync(path.join(ROOT, 'wayback'))
    .filter(f => /^urls-.*\.txt$/.test(f))
    .flatMap(f => fs.readFileSync(path.join(ROOT, 'wayback', f), 'utf8').split('\n'))
    .map(s => s.trim())
    .filter(Boolean),
);
const queue = u => {
  if (u && !known.has(u) && !PRIVATE.test(u)) newUrls.add(u);
};

const summary = [];
for (const type of TYPES) {
  const dir = path.join(ROOT, 'site', type);
  fs.mkdirSync(dir, { recursive: true });
  const items = await all(type, 'id,date,modified,slug,link,title,content,excerpt');
  const live = new Set();
  const index = ['id\tdate\tmodified\ttitle\tlink'];
  for (const it of items.sort((a, b) => a.id - b.id)) {
    const title = decode(it.title?.rendered || '').trim();
    const body = text(it.content?.rendered) || text(it.excerpt?.rendered);
    const file = `${it.id}-${(it.slug || 'item').slice(0, 80)}.md`;
    live.add(file);
    const fm = [
      '---',
      `title: ${yaml(title)}`,
      `link: ${yaml(it.link)}`,
      `date: ${yaml(it.date)}`,
      `modified: ${yaml(it.modified)}`,
      `id: ${it.id}`,
      '---',
      '',
    ];
    fs.writeFileSync(path.join(dir, file), fm.join('\n') + body + '\n');
    index.push([it.id, it.date, it.modified, title, it.link].map(tsv).join('\t'));
    queue(it.link);
  }
  // Keep what the city removed, and say when we noticed.
  let removed = 0;
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.md') && !live.has(f))) {
    const p = path.join(dir, f),
      s = fs.readFileSync(p, 'utf8');
    if (!/^removed: /m.test(s))
      fs.writeFileSync(p, s.replace(/\n---\n/, `\nremoved: "${today}"\n---\n`));
    removed++;
  }
  fs.writeFileSync(path.join(dir, 'index.tsv'), index.join('\n') + '\n');
  summary.push(`${type}: ${items.length}${removed ? ` (+${removed} removed earlier)` : ''}`);
}

const media = await all('media', 'id,date,modified,mime_type,title,source_url');
const mrows = ['id\tdate\tmime_type\ttitle\turl'];
for (const m of media.sort((a, b) => a.id - b.id)) {
  mrows.push(
    [m.id, m.date, m.mime_type, decode(m.title?.rendered || ''), m.source_url].map(tsv).join('\t'),
  );
  if (!/^image\//.test(m.mime_type || '')) queue(m.source_url); // documents and videos, not every image
}
fs.writeFileSync(path.join(ROOT, 'site', 'media.tsv'), mrows.join('\n') + '\n');
summary.push(`media: ${media.length}`);

if (newUrls.size)
  fs.appendFileSync(path.join(ROOT, 'wayback', 'urls-0-new.txt'), [...newUrls].join('\n') + '\n');
summary.push(`new for the Wayback Machine: ${newUrls.size}`);
console.log(summary.join('\n'));
