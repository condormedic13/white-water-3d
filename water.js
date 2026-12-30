// The live water. A stretch of river about 100 m long, moving along with you, is cut into cells. Every cell knows how deep
// its water is and how fast it moves, and the shallow-water equations (conservation of mass and momentum) decide what happens
// next: water runs downhill over the bed, piles up on rocks, spins in eddies behind them, stands up in waves over humps, and
// breaks where fast water meets slow. Nothing here says where a wave goes; it all follows from the shape of the bed.
// Two tanks run side by side: a fine one around you, and a coarse one (cells three times larger) that reaches as far as you can see.
// Fresh water for the fine tank comes from the coarse one. Droplets in spray.js take water out of the fine tank and give it back.
// Depth is stored at cell centres and speed on the faces between them (after Stelling and Duinmeijer, 2003).
function tank(W, H, CELL, BACK, SHARP, feed) {
  const N = W * H, g = 9.81, THIN = .02, f32 = () => new Float32Array(N), COARSE = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches ? 1.35 : 1;
  let R = null, DX = .5, DT = .02, j0 = 0, acc = 0, tick = 0, bodies = [], T0 = 0;
  // rows are kept in a ring: river row j lives in slot j mod H, and off[] is the first column of each row, which follows the bends
  const off = new Int32Array(H), lo = new Int32Array(H), hi = new Int32Array(H), cf = new Float32Array(H), rel = new Float32Array(H), vd = new Float32Array(H);
  const z = f32(), h = f32(), u = f32(), v = f32(), qx = f32(), qs = f32(), un = f32(), vn = f32(), eta = f32(), e0 = f32(), base = f32(), press = f32(), turb = f32(), gx = f32(), gs = f32(), brk = f32(), half = new Uint16Array(N * 4);
  let foam = f32(), f2 = f32(), f0 = f32();
  // swirls: a tile of divergence-free noise that drifts through the rapids
  const T = 64, swX = new Float32Array(T * T), swS = new Float32Array(T * T);
  (() => { const p = new Float32Array(T * T); for (const [k, a] of [[8, 1], [16, .45]]) { const g = [...Array(k * k)].map(() => Math.random()); for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const x = i * k / T, y = j * k / T, a0 = x | 0, b0 = y | 0; let f = x - a0, h = y - b0; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); const q = (m, n) => g[(n % k) * k + m % k]; p[j * T + i] += a * ((q(a0, b0) * (1 - f) + q(a0 + 1, b0) * f) * (1 - h) + (q(a0, b0 + 1) * (1 - f) + q(a0 + 1, b0 + 1) * f) * h); } }
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { swX[j * T + i] = (p[((j + 1) % T) * T + i] - p[((j + T - 1) % T) * T + i]) * 5; swS[j * T + i] = -(p[j * T + (i + 1) % T] - p[j * T + (i + T - 1) % T]) * 5; } })();

  const slot = j => ((j % H) + H) % H;

  function row(j) { // a new row comes into view: look up its bed, and start it off at the depth and speed the river should have there
    const r = slot(j), s = (j + .5) * DX, c = R.cx(s), w = R.width(s) / 2, o = off[r] = Math.round(c / DX - W / 2), q0 = r * W, D = R.deepness(s), V = R.speed(s), k = R.cdx(s), e = R.elev(s), S = R.elev(s - .5) - R.elev(s + .5);
    lo[r] = Math.max(2, Math.floor((c - w) / DX - o) - 2); hi[r] = Math.min(W - 3, Math.ceil((c + w) / DX - o) + 2); cf[r] = R.grip(s); rel[r] = e; vd[r] = V; const gk = 1 / (1 + Math.max(0, S - .06) ** 2 * 1.4);
    for (let i = 0; i < W; i++) { const q = q0 + i, x = (o + i + .5) * DX; press[q] = brk[q] = 0; if (i < lo[r] - 2 || i > hi[r] + 2) { z[q] = eta[q] = e0[q] = e + 5; h[q] = u[q] = v[q] = qx[q] = qs[q] = foam[q] = f0[q] = base[q] = turb[q] = 0; continue; }
      z[q] = R.bed(x, s); h[q] = Math.max(0, e - z[q]); if (S > .25) h[q] = Math.min(h[q], D * .5); eta[q] = e0[q] = z[q] + h[q]; base[q] = R.base(x, s); const wet = h[q] > THIN; v[q] = wet ? V : 0; u[q] = wet ? V * k : 0; qs[q] = v[q] * h[q]; qx[q] = u[q] * h[q]; foam[q] = f0[q] = wet ? R.foam(x, s) * .6 : 0; turb[q] = Math.max(0, R.amp(x, s) - .08);
      if (wet && feed && S < .12) { const t = feed.top(R, x, s), f = t !== null && feed.current(R, x, s); if (f) { h[q] = Math.max(THIN, Math.min(D * 2.5, t - z[q])); eta[q] = e0[q] = z[q] + h[q]; u[q] = f[0]; v[q] = f[1]; qx[q] = u[q] * h[q]; qs[q] = v[q] * h[q]; } } }
    // on something as steep as a waterfall, gravity mostly pulls the water down, not along
    slow[r] = gk; }
  const slow = new Float32Array(H);
  function start(river, s) { R = river; DX = Math.max(CELL, (R.wMax + 5) / (W - 8)) * COARSE; DT = DX / 25; api.DX = DX; j0 = Math.round(s / DX - H * BACK); for (let j = j0; j < j0 + H; j++) row(j); acc = 0; }
  function follow(s) { const want = Math.round(s / DX - H * BACK); if (Math.abs(want - j0) > H * .6) { start(R, s); warm(60); } while (j0 < want) { row(j0 + H); j0++; } while (j0 > want) { j0--; row(j0); } }
  const warm = n => { for (let i = 0; i < n; i++) step(); };

  function weigh(b) { // a floating body: its weight presses a dent in the water, and its hull drags on it. That is all it takes to make a wake
    const c = Math.cos(b.yaw), n = Math.sin(b.yaw), rr = b.l + .6, a0 = Math.max(j0 + 2, Math.floor((b.s - rr) / DX)), a1 = Math.min(j0 + H - 3, Math.ceil((b.s + rr) / DX)), vy = Math.max(-3, Math.min(3, b.vy || 0));
    for (let j = a0; j <= a1; j++) { const r = slot(j), i0 = Math.max(lo[r], Math.floor((b.x - rr) / DX) - off[r]), i1 = Math.min(hi[r], Math.ceil((b.x + rr) / DX) - off[r]); for (let i = i0; i <= i1; i++) { const q = r * W + i; if (h[q] < THIN) continue; const dx = (off[r] + i + .5) * DX - b.x, ds = (j + .5) * DX - b.s, m = ((-n * dx + c * ds) / b.l) ** 4 + ((c * dx + n * ds) / b.w) ** 4; if (m > 2.4) continue;
      const w = m < .6 ? 1 : 1 - (m - .6) / 1.8, k = Math.min(.5, w * DT * 1.6); press[q] = w * ((b.p ?? .09) - vy * .03); u[q] += (b.vx - u[q]) * k; v[q] += (b.vs - v[q]) * k; const sp = Math.hypot(b.vx - u[q], b.vs - v[q]); if (m > .5) foam[q] = Math.min(1.2, foam[q] + DT * w * (Math.max(0, sp - .8) * .9 + Math.abs(vy) * .4)); } } }

  function step() {
    press.fill(0); for (const b of bodies) weigh(b); tick++; T0 += DT; const k = DT / DX, so = T0 * 1.4 / DX | 0, J = j0 + H; e0.set(eta);
    // 1. speeds: carried along by the flow, pushed downhill by the slope of the surface, held back by the bed
    for (let j = j0 + 1; j < J - 1; j++) { const r = slot(j), a = r * W, rp = slot(j - 1), rn = slot(j + 1), sn = off[r] - off[rn], sp = off[r] - off[rp], an = rn * W + sn, ap = rp * W + sp, C = cf[r], gk = g * k * (slow[r] < slow[rn] ? slow[r] : slow[rn]);
      for (let i = lo[r]; i <= hi[r]; i++) { const q = a + i, E = eta[q], hq = h[q], zq = z[q], er = eta[q + 1], qn = an + i, en = eta[qn], qp = ap + i, tz = turb[q] > .02 ? ((j - so & 63) << 6) + (off[r] + i & 63) : -1;
        // face to the right
        const zr = zq > z[q + 1] ? zq : z[q + 1]; let hf = (E > er ? E : er) - zr;
        if (hf < THIN || hq < THIN && E <= er && h[q + 1] < THIN) un[q] = 0; else { const hb = Math.max(.08, .5 * (hq + h[q + 1])), U = u[q], ql = .5 * (qx[q - 1] + qx[q]), qr = .5 * (qx[q] + qx[q + 1]), qb = .5 * (qs[qp] + qs[qp + 1]), qt = .5 * (qs[q] + qs[q + 1]);
          let adv = 0; if (ql > 0) adv += ql * (U - u[q - 1]); if (qr < 0) adv += qr * (u[q + 1] - U); if (qb > 0) adv += qb * (U - u[qp]); if (qt < 0) adv += qt * (u[qn] - U);
          let w = U - k * adv / hb - g * k * (er + press[q + 1] - E - press[q]); if (tz >= 0) w += swX[tz] * turb[q] * DT * STIR; const V = .25 * (v[q] + v[q + 1] + v[qp] + v[qp + 1]); w /= 1 + DT * C * Math.sqrt(U * U + V * V) / hb; un[q] = w > 6 ? 6 : w < -6 ? -6 : w; }
        // face downstream
        const zn = zq > z[qn] ? zq : z[qn]; hf = (E > en ? E : en) - zn;
        if (hf < THIN || hq < THIN && E <= en && h[qn] < THIN) vn[q] = 0; else { const hb = Math.max(.08, .5 * (hq + h[qn])), V = v[q], qb = .5 * (qs[qp] + qs[q]), qt = .5 * (qs[q] + qs[qn]), ql = .5 * (qx[q - 1] + qx[qn - 1]), qr = .5 * (qx[q] + qx[qn]);
          let adv = 0; if (qb > 0) adv += qb * (V - v[qp]); if (qt < 0) adv += qt * (v[qn] - V); if (ql > 0) adv += ql * (V - v[q - 1]); if (qr < 0) adv += qr * (v[q + 1] - V);
          let w = V - k * adv / hb - gk * (en + press[qn] - E - press[q]); if (tz >= 0) w += swS[tz] * turb[q] * DT * STIR; const U = .25 * (u[q] + u[q - 1] + u[qn] + u[qn - 1]); w /= 1 + DT * C * Math.sqrt(U * U + V * V) / hb; vn[q] = w > 9 ? 9 : w < -5 ? -5 : w; } } }
    // 2. how much water crosses each face
    for (let j = j0 + 1; j < J - 1; j++) { const r = slot(j), a = r * W, rn = slot(j + 1), an = rn * W + off[r] - off[rn]; for (let i = lo[r]; i <= hi[r]; i++) { const q = a + i, qn = an + i, U = u[q] = un[q], V = v[q] = vn[q];
      let d = (U > 0 ? eta[q] : U < 0 ? eta[q + 1] : 0) - (z[q] > z[q + 1] ? z[q] : z[q + 1]); qx[q] = U && d > 0 ? U * Math.min(d, U > 0 ? h[q] : h[q + 1]) : 0; d = (V > 0 ? eta[q] : V < 0 ? eta[qn] : 0) - (z[q] > z[qn] ? z[q] : z[qn]); qs[q] = V && d > 0 ? V * Math.min(d, V > 0 ? h[q] : h[qn]) : 0; } }
    // 3. depths: what came in minus what went out. Where water runs together hard it breaks, which makes foam
    for (let j = j0 + 2; j < J - 2; j++) { const r = slot(j), a = r * W, rp = slot(j - 1), ap = rp * W + off[r] - off[rp]; for (let i = lo[r]; i <= hi[r]; i++) { const q = a + i, qp = ap + i, d = qx[q] - qx[q - 1] + qs[q] - qs[qp]; let n = h[q] - k * d; h[q] = n = n > 0 ? n < 12 ? n : 12 : 0; eta[q] = z[q] + n; brk[q] = n > .06 ? -(u[q] - u[q - 1] + v[q] - v[qp]) / DX : 0; } }
    // 4. the ends of the stretch: the river's full flow keeps arriving at the top, and leaves at the river's normal level
    for (let m = 0; m < 6; m++) { const r = slot(J - 1 - m), a = r * W, w = m < 2 ? 1 : .2; for (let i = lo[r]; i <= hi[r]; i++) { const q = a + i, t = Math.max(0, rel[r] - z[q]); h[q] += (t - h[q]) * w; eta[q] = z[q] + h[q]; if (m < 2) { v[q] = h[q] > THIN ? vd[r] : 0; qs[q] = v[q] * h[q]; } } }
    let sum = 0; for (let j = j0 + 1; j < j0 + 5; j++) { const r = slot(j), a = r * W; for (let i = lo[r]; i <= hi[r]; i++) sum += qs[a + i]; } const m = Math.max(.97, Math.min(1.03, 1 + (R.Q / Math.max(1, sum * DX / 4) - 1) * .15));
    for (let j = j0; j < j0 + 5; j++) { const r = slot(j), a = r * W; for (let i = lo[r]; i <= hi[r]; i++) { v[a + i] *= m; qs[a + i] *= m; } }
    if (tick % 3 === 0) froth(); }
  const STIR = 1.1;

  function froth() { // foam: made where water breaks, carried by the current, fading as the bubbles rise
    f0.set(foam); const dt = DT * 3, k = dt / DX, fade = 1 - dt * .3;
    for (let j = j0 + 1; j < j0 + H - 1; j++) { const r = slot(j), a = r * W; for (let i = lo[r]; i <= hi[r]; i++) { const q = a + i; if (h[q] < THIN) { f2[q] = 0; continue; }
      let y = j - v[q] * k; const x = off[r] + i - .5 * (u[q] + u[q - 1]) * k; if (y < j0) y = j0; const b = Math.floor(y), t = y - b, r1 = slot(b), r2 = slot(b + 1), X = Math.floor(x), f = x - X, n = r1 * W + Math.max(1, Math.min(W - 2, X - off[r1])), m = r2 * W + Math.max(1, Math.min(W - 2, X - off[r2]));
      let F = ((foam[n] * (1 - f) + foam[n + 1] * f) * (1 - t) + (foam[m] * (1 - f) + foam[m + 1] * f) * t) * fade; const B = brk[q] * SHARP - .55; if (B > 0) F += B * dt * 2.6; if (h[q] < .3 && v[q] > 3) F += dt * 1.5; f2[q] = F > 1.4 ? 1.4 : F; } }
    [foam, f2] = [f2, foam]; }

  // bilinear reading, ignoring dry cells (a rock's top is not water)
  const out = [0, 0, 0, 0]; let part = 0;
  function read(x, s, what) { const y = s / DX - .5, b = Math.floor(y), t = y - b; if (b < j0 + 1 || b > j0 + H - 4) return 0; const X = x / DX - .5, a = Math.floor(X), f = X - a; let W0 = 0; out[0] = out[1] = out[2] = 0;
    for (let n = 0; n < 2; n++) { const r = slot(b + n), wy = n ? t : 1 - t; for (let m = 0; m < 2; m++) { const i = a + m - off[r]; if (i < lo[r] || i > hi[r]) continue; const q = r * W + i; if (h[q] < THIN) continue; const w = wy * (m ? f : 1 - f) + 1e-4; W0 += w; if (what) { const rp = slot(b + n - 1); out[0] += w * .5 * (u[q] + u[q - 1]); out[1] += w * .5 * (v[q] + v[rp * W + i + off[r] - off[rp]]); } else out[0] += w * (e0[q] + (eta[q] - e0[q]) * part + press[q]); } }
    if (!W0) return 0; out[0] /= W0; out[1] /= W0; return 1; }

  const api = { W, H, DX, half, tex: null, box: [0, 1, 0, 0], set bodies(b) { bodies = b; }, get grid() { return { z, h, u, v, eta, foam, brk, off, lo, hi, slot, rel, j0, DX, DT }; },
    // move the water on by dt seconds around river position s
    run(river, dt, s) { feed?.run(river, dt, s); if (R !== river) { start(river, s); warm(90); } follow(s); acc = Math.min(acc + dt, DT * (api.free || Water.free ? 99 : 5)); while (acc >= DT) { step(); acc -= DT; } part = acc / DT; },
    top(river, x, s) { return river === R && read(x, s, 0) ? out[0] : null; },
    current(river, x, s) { return river === R && read(x, s, 1) ? [out[0], out[1]] : null; },
    // hand the picture to the graphics card: height above the stand-in river, foam, and the current
    paint() { if (!R) return; const hf = THREE.DataUtils.toHalfFloat, kf = ((tick % 3) + part) / 3; for (let j = j0; j < j0 + H; j++) { const r = slot(j), a = r * W, sh = R.cx((j + .5) * DX) / DX - W / 2 - off[r]; let keep = 0;
        for (let i = lo[r] - 2; i <= hi[r] + 2; i++) { const q = a + i; if (h[q] > THIN) keep = Math.max(-3, Math.min(3, e0[q] + (eta[q] - e0[q]) * part - base[q])); show[i] = keep; fo[i] = f0[q] + (foam[q] - f0[q]) * kf; }
        for (let i = lo[r]; i <= hi[r]; i++) { const p = i + sh, b = Math.floor(p), f = p - b, q = a + i, o = q * 4, n = Math.max(lo[r] - 2, Math.min(hi[r] + 1, b)); half[o] = hf(show[n] + (show[n + 1] - show[n]) * f); half[o + 1] = hf(fo[n] + (fo[n + 1] - fo[n]) * f); half[o + 2] = hf(u[q]); half[o + 3] = hf(v[q]); } }
      api.box[0] = (j0 + 2) * DX; api.box[1] = (j0 + H - 4) * DX; api.box[2] = 1 / (W * DX); api.box[3] = 1 / (H * DX); if (api.tex) api.tex.needsUpdate = true; },
    // a splash: pushes the water down in the middle and leaves foam
    poke(x, s, d, f, r = 1) { if (!R) return; for (let j = Math.max(j0 + 2, Math.floor((s - r) / DX)); j <= Math.min(j0 + H - 3, Math.ceil((s + r) / DX)); j++) { const w = slot(j); for (let i = Math.max(lo[w], Math.floor((x - r) / DX) - off[w]); i <= Math.min(hi[w], Math.ceil((x + r) / DX) - off[w]); i++) { const q = w * W + i, m = 1 - (((off[w] + i + .5) * DX - x) ** 2 + ((j + .5) * DX - s) ** 2) / (r * r); if (m > 0 && h[q] > .15) { h[q] = Math.max(.1, h[q] + d * m); eta[q] = z[q] + h[q]; foam[q] = Math.min(1.4, foam[q] + f * m); } } } },
    // the surface at one spot, quickly (null where it is dry or not simulated)
    level(x, s) { const j = Math.floor(s / DX); if (!R || j < j0 + 2 || j > j0 + H - 4) return null; const r = slot(j), i = Math.floor(x / DX) - off[r], q = r * W + i; return i >= lo[r] && i <= hi[r] && h[q] > THIN ? eta[q] : null; },
    // water that lands (or, with a minus, leaves as spray): litres in, with the speed it brings along
    add(x, s, litres, vx = 0, vs = 0) { const j = Math.floor(s / DX); if (!R || j < j0 + 2 || j > j0 + H - 4) return; const r = slot(j), i = Math.floor(x / DX) - off[r], q = r * W + i; if (i < lo[r] || i > hi[r] || h[q] < .12) return; const d = litres / 1000 / (DX * DX); h[q] = Math.max(.1, h[q] + d); eta[q] = z[q] + h[q];
      if (d > 0) { const m = Math.min(.25, d / h[q]); u[q] += (vx - u[q]) * m; v[q] += (vs - v[q]) * m; foam[q] = Math.min(1.4, foam[q] + d * 6); } },
    // one random cell with thick foam on it, for the froth in drift.js
    scum(a, b, o) { if (!R) return false; const j = Math.floor((a + Math.random() * (b - a)) / DX); if (j < j0 + 4 || j > j0 + H - 8) return false; const r = slot(j), i = lo[r] + Math.random() * (hi[r] - lo[r] + 1) | 0, q = r * W + i; if (h[q] < .15 || foam[q] < .36 + Math.random() * .75) return false; o.x = (off[r] + i + Math.random()) * DX; o.s = (j + Math.random()) * DX; o.y = eta[q]; o.u = u[q]; o.v = v[q]; o.f = Math.min(1, foam[q]); return true; },
    // try one random cell between two river positions: is the water breaking there, how hard, and which way does the front lean?
    probe(a, b, o) { if (!R) return false; const j = Math.floor((a + Math.random() * (b - a)) / DX); if (j < j0 + 4 || j > j0 + H - 8) return false; const r = slot(j), i = lo[r] + Math.random() * (hi[r] - lo[r] + 1) | 0, q = r * W + i, rn = slot(j + 1), rp = slot(j - 1), qn = rn * W + i + off[r] - off[rn], qp = rp * W + i + off[r] - off[rp]; if (brk[q] < .8 || h[q] < .1 || h[q + 1] < THIN || h[q - 1] < THIN || h[qn] < THIN || h[qp] < THIN) return false;
      o.x = (off[r] + i + Math.random()) * DX; o.s = (j + Math.random()) * DX; o.y = eta[q]; o.u = u[q]; o.v = v[q]; o.up = (eta[q] - e0[q]) / DT; o.b = brk[q]; o.gx = (eta[q + 1] - eta[q - 1]) / (2 * DX); o.gs = (eta[qn] - eta[qp]) / (2 * DX); return true; } };
  const show = new Float32Array(W + 4), fo = new Float32Array(W + 4);
  return api;
}
const Far = tank(56, 340, 1.35, .02, 2.1, null), Water = tank(152, 224, .45, .27, 1, Far);

// Tiling pictures the water shader reads: soft noise, a net of foam, and the slopes of small ripples.
function bakeWater(P = 256) {
  let sd = 9; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647, f = () => new Float32Array(P * P);
  const val = (k, out, fn) => { const g = [...Array(k * k)].map(rnd); for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) { const x = i * k / P, y = j * k / P, a = x | 0, b = y | 0; let u = x - a, v = y - b; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); const q = (m, n) => g[(n % k) * k + m % k]; fn(out, j * P + i, (q(a, b) * (1 - u) + q(a + 1, b) * u) * (1 - v) + (q(a, b + 1) * (1 - u) + q(a + 1, b + 1) * u) * v); } };
  const soft = f(), rip = f(), net = f(); for (const [k, a] of [[8, .5], [16, .27], [32, .15], [64, .08]]) val(k, soft, (o, q, v) => o[q] += a * v);
  for (const [k, a] of [[7, .5], [13, .3], [27, .15], [51, .07]]) val(k, rip, (o, q, v) => o[q] += a * (1 - Math.abs(2 * v - 1)) ** 1.4); // sharp little crests
  for (const [k, a] of [[11, .5], [23, .32], [44, .18]]) { const p = [...Array(k * k)].map(() => [rnd(), rnd()]); for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) { const x = i * k / P, y = j * k / P, a0 = x | 0, b0 = y | 0; let d1 = 9, d2 = 9; for (let n = -1; n < 2; n++) for (let m = -1; m < 2; m++) { const c = p[((b0 + n + k) % k) * k + (a0 + m + k) % k], d = Math.hypot(a0 + m + c[0] - x, b0 + n + c[1] - y); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } net[j * P + i] += a * Math.max(0, 1 - (d2 - d1) * 1.7); } }
  const out = new Uint8Array(P * P * 4), g = (i, j) => rip[((j + P) % P) * P + (i + P) % P], c = v => Math.max(0, Math.min(255, Math.round(v * 255))); for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) { const q = j * P + i; out.set([c((soft[q] - .2) / .6), c(net[q] * .8 + soft[q] * .3 - .05), c(.5 + (g(i + 1, j) - g(i - 1, j)) * 3), c(.5 + (g(i, j + 1) - g(i, j - 1)) * 3)], q * 4); }
  return out;
}
