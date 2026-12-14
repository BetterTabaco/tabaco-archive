// Submits Tabaco City's public pages and documents, and the budget and audit documents
// BetterTabaco cites, to the Internet Archive's Wayback Machine (Save Page Now).
//
//   node scripts/wayback.mjs                  work through wayback/urls-*.txt in order, resuming
//   node scripts/wayback.mjs --minutes 100    stop after about 100 minutes (for GitHub Actions)
//   node scripts/wayback.mjs --report         rewrite wayback/ARCHIVED.tsv and print a summary
//
// Progress is in wayback/state.tsv (committed), one line per attempt, so any run can stop at any
// time and the next carries on. A URL that failed 3 times is skipped. Requests are spaced out; on
// "too many requests" or a server error it waits and retries.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../wayback/', import.meta.url));
const STATE = path.join(DIR, 'state.tsv'),
  REPORT = path.join(DIR, 'ARCHIVED.tsv');
const GAP_MS = 8000,
  MAX_FAILS = 3;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const now = () => new Date().toISOString().slice(0, 19) + 'Z';
const ok = r => r && (r.code === '200' || r.code === '302') && r.snap;

// Latest attempt per URL, and how many attempts failed.
const readState = () => {
  const last = new Map(),
    fails = new Map();
  if (fs.existsSync(STATE))
    for (const l of fs.readFileSync(STATE, 'utf8').split('\n')) {
      const [when, code, url, snap] = l.split('\t');
      if (!url) continue;
      const r = { when, code, url, snap: (snap || '').trim() };
      last.set(url, r);
      if (!ok(r)) fails.set(url, (fails.get(url) || 0) + 1);
    }
  return { last, fails };
};

const lists = () =>
  fs
    .readdirSync(DIR)
    .filter(f => /^urls-.*\.txt$/.test(f))
    .sort()
    .map(f => ({
      name: f.replace(/^urls-|\.txt$/g, ''),
      urls: [
        ...new Set(
          fs
            .readFileSync(path.join(DIR, f), 'utf8')
            .split('\n')
            .map(s => s.trim())
            .filter(Boolean),
        ),
      ],
    }));

function report() {
  const { last, fails } = readState(),
    rows = [],
    seen = new Set();
  const lines = ['list\turl\tsaved\tsnapshot'];
  for (const L of lists()) {
    let n = 0,
      bad = 0,
      total = 0;
    for (const u of L.urls) {
      if (seen.has(u)) continue; // listed twice: count it once, in its first list
      seen.add(u);
      total++;
      const r = last.get(u);
      if (ok(r)) n++;
      else if ((fails.get(u) || 0) >= MAX_FAILS) bad++;
      lines.push(`${L.name}\t${u}\t${ok(r) ? r.when.slice(0, 10) : ''}\t${ok(r) ? r.snap : ''}`);
    }
    rows.push(`${L.name}: ${n} of ${total} archived, ${bad} gave up, ${total - n - bad} to do`);
  }
  fs.writeFileSync(REPORT, lines.join('\n') + '\n');
  console.log(rows.join('\n'));
}

async function save(u) {
  for (let t = 1; t <= 4; t++) {
    let r;
    try {
      r = await fetch('https://web.archive.org/save/' + u, {
        redirect: 'manual',
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; tabaco-archive)' },
        signal: AbortSignal.timeout(180000),
      });
    } catch {
      await sleep(60000 * t);
      continue;
    }
    const code = String(r.status),
      snap = r.headers.get('location') || r.headers.get('content-location') || '';
    if (code === '429' || r.status >= 500) {
      await sleep(60000 * t);
      continue;
    }
    return { code, snap: snap.startsWith('/') ? 'https://web.archive.org' + snap : snap };
  }
  return { code: 'gave-up', snap: '' };
}

const args = process.argv.slice(2);
if (args.includes('--report')) report();
else {
  const mi = args.indexOf('--minutes');
  const stopAt = mi >= 0 ? Date.now() + Number(args[mi + 1]) * 60000 : Infinity;
  const { last, fails } = readState();
  let done = 0;
  outer: for (const L of lists())
    for (const u of L.urls) {
      if (Date.now() > stopAt) break outer;
      if (ok(last.get(u)) || (fails.get(u) || 0) >= MAX_FAILS) continue;
      const r = await save(u);
      fs.appendFileSync(STATE, [now(), r.code, u, r.snap].join('\t') + '\n');
      if (ok({ ...r, snap: r.snap })) last.set(u, { ...r, when: now(), url: u });
      else fails.set(u, (fails.get(u) || 0) + 1);
      console.log(r.code, u);
      done++;
      await sleep(GAP_MS);
    }
  console.log(`${done} submitted this run.`);
  report();
}
