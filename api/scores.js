// The online leaderboard. One database entry per river holds its 20 best scores.
// GET /api/scores says whether a database is connected. GET /api/scores?river=id gives the list. POST { river, name, score, time, who } adds a score.
// Nothing about a player is kept except the name they typed, their score and time, and a scrambled id that lets them replace their own entry.
const { createHash } = require('node:crypto');
const RIVERS = require('./_rivers.json'); // the fastest believable time and highest believable score on each river

const KEEP = 20, recent = new Map();
const BAD = /fuck|shit|cunt|bitch|nigg|fagg|\bfag|rape|nazi|hitler|whore|slut|penis|vagina|dick|cock|pussy|porn|kkk|retard|asshole|bastard|wank|twat|jizz|dildo|kike|spic\b|chink|tranny|cum\b|sex/;
const plain = s => s.toLowerCase().normalize('NFKD').replace(/[@4]/g, 'a').replace(/3/g, 'e').replace(/[1!|]/g, 'i').replace(/0/g, 'o').replace(/[5$]/g, 's').replace(/7/g, 't').replace(/[^a-z]/g, '');

function cleanName(v) {
  const n = String(v ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim();
  if (!n || !/[\p{L}\p{N}]/u.test(n)) return { error: 'Type a name first.' };
  if ((n.match(/\d/g) || []).length > 4) return { error: 'Use fewer numbers in your name.' };
  if (BAD.test(plain(n)) || BAD.test(n.toLowerCase())) return { error: 'Pick a different name.' };
  return { name: n };
}

// An Upstash Redis database, reached over the web. Connecting one to the project in Vercel sets these two values.
const env = process.env, URL_ = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL, KEY = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
async function redis(...cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${KEY}` }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(6000) }), d = await r.json();
  if (!r.ok || d.error) throw new Error('database: ' + (d.error || r.status)); return d.result; }
const SWAP = "if (redis.call('GET',KEYS[1]) or '')==ARGV[1] then redis.call('SET',KEYS[1],ARGV[2]) return 1 end return 0"; // write only if nothing has changed since it was read
const key = river => 'wild-rivers:scores:' + river;
const db = { on: () => !!(URL_ && KEY), get: river => redis('GET', key(river)), swap: async (river, was, now) => await redis('EVAL', SWAP, 1, key(river), was, now) === 1 };
const read = async (river, store) => { const was = await store.get(river) || ''; return { was, list: was ? JSON.parse(was) : [] }; };

const show = (list, who) => list.map(e => ({ name: e.n, score: e.s, time: e.t, ...(who && e.w === who ? { you: true } : {}) }));

async function handle(req, res, store = db) {
  const send = (code, body, cache) => { res.setHeader('Cache-Control', cache || 'no-store'); res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)); };
  try {
    if (req.method === 'GET') {
      const river = new URL(req.url, 'http://x').searchParams.get('river');
      if (river === null) return send(200, { on: store.on() }, 'public, max-age=0, s-maxage=60');
      if (!Object.hasOwn(RIVERS, river)) return send(404, { error: 'No such river.' }, 'public, s-maxage=3600');
      return send(200, { scores: show((await read(river, store)).list) }, 'public, max-age=0, s-maxage=30, stale-while-revalidate=120');
    }
    if (req.method !== 'POST') return send(405, { error: 'Use GET or POST.' });
    const site = req.headers['sec-fetch-site']; if (site && site !== 'same-origin') return send(403, { error: 'Post from the game.' });

    const b = req.body; if (!b || typeof b !== 'object') return send(400, { error: 'That score could not be read.' });
    const { river, score, time, who } = b;
    if (typeof river !== 'string' || !Object.hasOwn(RIVERS, river)) return send(404, { error: 'No such river.' });
    const lim = RIVERS[river];
    if (!Number.isInteger(score) || score < 1 || score > lim.s || !Number.isFinite(time) || time < lim.t || time > 7200 || typeof who !== 'string' || !/^[a-z0-9]{16,40}$/.test(who)) return send(400, { error: 'That score does not look right.' });
    const c = cleanName(b.name); if (c.error) return send(400, c);

    // at most 6 posts a minute from one connection; kept in memory only, never stored
    const from = String(req.headers['x-real-ip'] || ''), now = Date.now(), hits = (recent.get(from) || []).filter(t => now - t < 60000);
    if (hits.length >= 6) return send(429, { error: 'Too many scores at once. Wait a minute.' });
    hits.push(now); recent.set(from, hits); if (recent.size > 2000) recent.clear();

    const w = createHash('sha256').update('river:' + who).digest('hex').slice(0, 16), entry = { n: c.name, s: score, t: Math.round(time * 10) / 10, w };
    for (let k = 0; k < 5; k++) { // two people can post at once: write only if nobody else has since the list was read, otherwise read it again
      const { list, was } = await read(river, store), mine = list.find(e => e.w === w);
      if (mine && mine.s >= score) return send(200, { rank: list.indexOf(mine) + 1, kept: true, scores: show(list, w) });
      const next = [...list.filter(e => e.w !== w), entry].sort((a, b) => b.s - a.s || a.t - b.t).slice(0, KEEP), rank = next.indexOf(entry) + 1;
      if (!rank) return send(200, { rank: 0, scores: show(list, w) });
      if (await store.swap(river, was, JSON.stringify(next))) return send(200, { rank, scores: show(next, w) });
      await new Promise(r => setTimeout(r, 40 + Math.random() * 160));
    }
    return send(503, { error: 'The leaderboard is busy. Try again.' });
  } catch (e) {
    console.error('scores', e.name, e.message);
    return send(503, { error: 'The leaderboard is not available right now.' });
  }
}
module.exports = (req, res) => handle(req, res);
Object.assign(module.exports, { handle, cleanName });
