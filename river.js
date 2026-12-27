// A river from its course data (courses.js): water surface, flow, rocks, gates. No rendering here.
// s = metres downstream; world z = -s; x is across.
function makeRiver(def) {
  const { reaches } = def, FINISH = def.length, LEN = FINISH + 70, S0 = -200, S1 = LEN + 380;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  let seed = def.seed; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
    return lerp(lerp(hash(i, j), hash(i + 1, j), f), lerp(hash(i, j + 1), hash(i + 1, j + 1), f), g); };

  const drops = def.drops.map(([s, h]) => ({ s, h, len: def.canoe ? 1.8 + h * .08 : 3 + h * .6 }));
  const N = S1 - S0 + 1, P = [];
  const at = s => reaches.find(r => s < r[0]) || reaches.at(-1);
  for (let k = 1; k <= 6; k++) { // each parameter, eased between reaches
    const a = new Float32Array(N);
    for (let i = 0; i < N; i++) { let v = 0; for (let j = -10; j <= 10; j += 2) v += at(S0 + i + j)[k]; a[i] = v / 11; }
    P[k] = a;
  }
  const pick = (a, s) => { const f = clamp(s - S0, 0, N - 1.001), i = f | 0; return lerp(a[i], a[i + 1], f - i); };
  const width = s => pick(P[1], s), speed = s => Math.max(2.9, pick(P[2], s)), bench = s => pick(P[5], s), wall = s => pick(P[6], s);
  const E = new Float32Array(N); for (let i = 1; i < N; i++) E[i] = E[i - 1] - P[4][i];
  const elev = s => { let e = pick(E, s); for (const d of drops) if (s > d.s) e -= d.h * smooth(d.s, d.s + d.len, s); return e; };
  const cx = s => { const k = smooth(-40, 160, s); const [a, p, b, q] = def.bends; return k * (a * 1.9 * Math.sin(s / p / 1.45) + b * .8 * Math.sin(s / q / 1.4 + 1)); }; // long sweeping bends
  const cdx = s => (cx(s + 1) - cx(s - 1)) / 2;
  // bend (1 / radius) and standing-wave phase, once per metre. A river wave stands still where its own speed equals the current's, so its length is 2 pi v^2 / g
  const KA = new Float32Array(N), PH = new Float32Array(N); const wk = s => clamp(9.81 / speed(s) ** 2, .44, .82);
  for (let i = 0; i < N; i++) { const s = S0 + i; KA[i] = (cdx(s + 9) - cdx(s - 9)) / 18; if (i) PH[i] = PH[i - 1] + wk(s - .5); }
  const bend = s => pick(KA, s), phase = s => pick(PH, s);
  const inner = (side, s) => clamp(side * (cdx(s + 9) - cdx(s - 9)) * 5, 0, 1); // 1 on the inside of a bend, where gravel bars build up
  // the clean line down the river; gates sit on it and rocks keep off it
  const line = s => { const room = clamp(width(s) / 2 - 4.2, 0, 4.8 * Math.sqrt(def.sway)), k = def.sway; return cx(s) + room * .8 * smooth(60, 200, s) * (.7 * Math.sin(s / 23 / k) + .3 * Math.sin(s / 13 / k + 2)); };

  const rocks = [];
  const tryRock = (x, s, r) => {
    for (let k = -8; k <= 8; k += 2) if (Math.hypot(x - line(s + k), k) < r + 2.7) return false;
    for (const o of rocks) if (Math.hypot(o.x - x, o.s - s) < o.r + r + 1.2) return false;
    rocks.push({ x, s, r, h: r * (.55 + rnd() * .6), rot: rnd() * 6.3 }); return true;
  };
  for (const d of drops) for (const q of [-1, 1]) for (let i = 0; i < 9; i++) tryRock(cx(d.s) + q * (width(d.s) / 2 - rnd() * 5), d.s - rnd() * 2, 1.2 + rnd() * 1.1);
  let prev = 0;
  for (const r of reaches) {
    if (r[7]) { const want = (r[0] - prev) / 100 * r[7]; let n = 0;
      for (let t = 0; n < want && t < 400; t++) { const s = prev + 8 + rnd() * (r[0] - prev - 14), w = width(s);
        if (drops.some(d => s > d.s - 3 && s < d.s + 14)) continue;
        if (tryRock(cx(s) + (rnd() < .6 ? (rnd() < .5 ? -1 : 1) * (.55 + .42 * rnd()) : rnd() - .5) * (w / 2 - 1), s, .8 + rnd() * rnd() * 2)) n++; } }
    prev = r[0];
  }
  for (let s = 60; s < LEN; s += 13 + rnd() * 16) tryRock(cx(s) + (rnd() < .5 ? -1 : 1) * (width(s) / 2 + .3), s, .8 + rnd() * 1.1); // along the banks
  const bins = {}; for (const r of rocks) for (let b = Math.floor((r.s - 6) / 10); b <= Math.floor((r.s + 16) / 10); b++) (bins[b] ||= []).push(r);
  const near = s => bins[Math.floor(s / 10)] || [];

  // low ledges that run slantwise across part of a rapid, each with a breaking wave
  const ledges = [], lbins = {}; prev = 0;
  for (const r of reaches) { if (r[8]) for (let s = prev + 10; s < r[0] - 6; s += 13 + rnd() * 15) if (!drops.some(d => s > d.s - 9 && s < d.s + 14)) ledges.push({ s, k: (rnd() - .5) * .9, u: (rnd() - .5) * 1.2, w: .3 + rnd() * .55, h: .14 + r[3] * (.15 + .3 * rnd()) }); prev = r[0]; }
  for (const l of ledges) { const e = 8 + Math.abs(l.k) * width(l.s) / 2; for (let b = Math.floor((l.s - e) / 10); b <= Math.floor((l.s + e + 8) / 10); b++) (lbins[b] ||= []).push(l); }
  const ledge = (x, s, f) => { for (const l of lbins[Math.floor(s / 10)] || []) { const m = 1 - ((across(x, s) - l.u) / l.w) ** 2; if (m > 0) f(l, m, s - l.s - l.k * (x - cx(s))); } };

  const across = (x, s) => (x - cx(s)) / (width(s) / 2);
  const amp = (x, s) => { const u = Math.min(1, Math.abs(across(x, s))); return Math.max(.1, pick(P[3], s)) * (1 - .6 * u ** 4) * (.62 + .76 * noise(x * .1 + 9, s * .06)); };
  // the still shape: river bed, plus water piling up on rocks and dipping behind them
  const base = (x, s) => { let h = elev(s) - clamp(speed(s) ** 2 * bend(s) / 9.81 * (x - cx(s)), -.45, .45); // the current piles up on the outside of a bend
    for (const r of near(s)) { const dx = x - r.x, d = s - r.s;
      h += .38 * r.r * Math.exp(-(dx * dx + (d + r.r) ** 2) / (r.r * r.r * .8)) - .22 * r.r * Math.exp(-(dx * dx + (d - r.r * 1.3) ** 2) / (r.r * r.r)); }
    for (const d of drops) { const q = s - d.s - d.len - 2.5; h += Math.min(.7, d.h * .22) * Math.exp(-q * q / 5) - Math.min(.5, d.h * .16) * Math.exp(-((q + 2.6) ** 2) / 2); }
    ledge(x, s, (l, m, q) => { h += m * l.h * (Math.exp(-q * q / 2.2) - .7 * Math.exp(-((q + 2.4) ** 2) / 2.5)); });
    return h; };
  // the moving part: standing waves with sharp crests and flat troughs that surge in place, crossed by chop. The same formula is in the water shader (scene.js).
  const wave = (x, s, t) => { const p = phase(s), q = p + .9 * Math.sin(x * .31 + t * .33) + .55 * Math.sin(t * .6 - x * .17); return .5 * (Math.sin(q) - .28 * Math.cos(2 * q)) * (1 + .22 * Math.sin(t * .9 + p * .3)) + .27 * Math.sin(x * .9 + p * .73 + t * 1.7) + .18 * Math.sin(x * 1.3 - p * 2 + t * 2.3); };
  const depth = (x, s) => { const u = Math.min(1, Math.abs(across(x, s))), pool = 1 - Math.min(1, pick(P[3], s) / .6); return .05 + (.5 + Math.min(2.4, width(s) * .045)) * (.5 + .65 * pool) * (1 - u ** 2.4) * (.7 + .6 * noise(x * .12, s * .07)); };
  const height = (x, s, t) => base(x, s) + amp(x, s) * wave(x, s, t);
  const flow = (x, s) => { // [across, downstream] m/s
    const u = Math.min(1, Math.abs(across(x, s))); let v = speed(s) * (1 - .62 * u ** 3), side; v *= 1 - clamp(bend(s) * (x - cx(s)) * 1.2, -.18, .18); side = cdx(s) * v; const v0 = v;
    for (const d of drops) if (s > d.s - 2 && s < d.s + d.len + 3) v *= 1.35;
    for (const r of near(s)) { const dx = x - r.x, d = s - r.s, w = Math.max(0, 1 - Math.abs(dx) / (r.r + 2.2));
      if (d < r.r * .5 && d > -r.r - 5) side += (dx < 0 ? -1 : 1) * v * .6 * w * smooth(-r.r - 5, -r.r, d);
      // water parts around a rock, speeds up past its sides and is slack behind it (ideal flow round a cylinder, plus a wake)
      const k = Math.max(dx * dx + d * d, r.r * r.r), a = v0 * r.r * r.r * (1 - smooth(r.r + 2, 6.5, Math.sqrt(k))) / (k * k); side -= a * 2 * dx * d * .7; v += Math.max(-.5 * v, a * (dx * dx - d * d) * .7);
      if (d > 0 && d < r.r * 5) v *= 1 - .75 * Math.exp(-((dx / (r.r * .95)) ** 2)) * (1 - d / (r.r * 5)); }
    return [side, v]; };
  const foam = (x, s) => { let f = Math.min(.36, pick(P[3], s) * .55);
    for (const d of drops) { const q = s - d.s; if (q > -.5) f += q < d.len ? .55 : 1.1 * Math.exp(-(q - d.len) / 6); }
    for (const r of near(s)) { const dx = Math.abs(x - r.x), d = s - r.s, ring = Math.hypot(dx, d) - r.r;
      if (ring < 1) f += .7 * (1 - Math.max(0, ring)); if (d > 0) f += .75 * Math.max(0, 1 - Math.abs(dx - r.r * .7) / 1.1) * Math.max(0, 1 - d / (r.r * 6)); }
    ledge(x, s, (l, m, q) => { if (q > -.8) f += m * 1.05 * Math.exp(-Math.max(0, q) / 3.2); });
    return Math.min(1.5, f + .1 * smooth(.9, 1, Math.abs(across(x, s)))); };
  // canyon wall height above the water, d metres back from the bank
  const land = (side, d, s) => { const bar = inner(side, s), b = bench(s) * (.55 + noise(s * .03, side * 9)) * (1 + 1.3 * bar), H = wall(s) * (.7 + .6 * noise(s * .012 + 40, side * 5));
    if (d < 0) return d * .7;
    let h = .22 * (1 - .5 * bar) * Math.min(d, b) + .5 * noise(s * .3, d * .3 + side) * Math.min(1, d);
    const k = d - b; if (k <= 0) return h;
    if (def.shape === 'canyon') { const y = k * 1.25 + 5 * noise(s * .06, side * 3 + d * .05), st = 11, n = Math.floor(y / st), f = y / st - n;
      h += Math.min(H + 6 * noise(s * .04, d * .06), st * (n + smooth(0, .45, f) * .85 + f * .15)); }
    else if (def.shape === 'gorge') h += Math.min(H + 9 * noise(s * .05, d * .1), k * 4.5 + 7 * (noise(s * .13, side * 3) - .5) * Math.min(1, k)) + k * .2;
    else if (def.shape === 'alpine') h += H * smooth(0, 95, k) * (.6 + .7 * noise(s * .025, d * .02 + side * 4)) + 7 * noise(s * .09, d * .09) * Math.min(1, k / 9);
    else h += H * smooth(0, 90, k) + 3 * noise(s * .05, d * .05) * Math.min(1, k / 8);
    return h; };

  const gates = []; for (let s = 90; s < FINISH - 20; s += s % 3 ? 52 : 61) if (!drops.some(d => s > d.s - 7 && s < d.s + 12)) gates.push({ s, x: line(s) });
  const bags = def.bags.map(s => ({ s, x: clamp(2 * cx(s) - line(s), cx(s) - width(s) / 2 + 3, cx(s) + width(s) / 2 - 3) }));
  for (const b of bags) for (const r of rocks) if (Math.hypot(r.x - b.x, r.s - b.s) < r.r + 1.5) b.s = r.s - r.r - 4;
  const rapids = []; prev = 0; for (const r of reaches) { if (r[8]) rapids.push({ from: prev, to: r[0], name: r[8], cls: r[9] }); prev = r[0]; }
  let wMin = 99, wMax = 0; for (let s = 0; s < FINISH; s += 5) { wMin = Math.min(wMin, width(s)); wMax = Math.max(wMax, width(s)); }
  return { def, wMin: Math.round(wMin), wMax: Math.round(wMax), LEN, FINISH, S0, S1, clamp, lerp, smooth, rnd, noise, reaches, drops, rocks, near, gates, bags, rapids, width, speed, bench, elev, cx, cdx, inner, line, across, amp, base, phase, wk, depth, height, flow, foam, land };
}
