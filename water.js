// The live water around the raft. A grid of cells, 40 cm each, moves along with you. In it, small waves on top of the
// river's own shape follow the shallow-water equations: they travel, are carried by the current, bounce off rocks and
// banks, and are pushed by rafts, paddles and splashes. Foam is made where water breaks, then drifts and fades.
const Water = (() => {
  const DX = .4, W = 112, H = 144, N = W * H, DT = 1 / 40, G = 9.8, DEPTH = .42, f32 = () => new Float32Array(N);
  let R = null, oi = 0, oj = 0, acc = 0, tick = 0;
  let eta = f32(), u = f32(), v = f32(), foam = f32(), e2 = f32(), u2 = f32(), v2 = f32(), f2 = f32();
  const U = f32(), V = f32(), src = f32(), rough = f32(), wet = f32(), half = new Uint16Array(N * 2), e0 = f32(), f0 = f32(), show = f32(); // e0, f0 = waves and foam one step ago; show = what is on screen
  // swirls: a tile of divergence-free noise that drifts through the rapids
  const T = 64, swX = new Float32Array(T * T), swS = new Float32Array(T * T);
  (() => { const p = new Float32Array(T * T); for (const [k, a] of [[8, 1], [16, .45]]) { const g = [...Array(k * k)].map(() => Math.random()); for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const x = i * k / T, y = j * k / T, a0 = x | 0, b0 = y | 0; let f = x - a0, h = y - b0; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); const q = (m, n) => g[(n % k) * k + m % k]; p[j * T + i] += a * ((q(a0, b0) * (1 - f) + q(a0 + 1, b0) * f) * (1 - h) + (q(a0, b0 + 1) * (1 - f) + q(a0 + 1, b0 + 1) * f) * h); } }
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { swX[j * T + i] = (p[((j + 1) % T) * T + i] - p[((j + T - 1) % T) * T + i]) * 5; swS[j * T + i] = -(p[j * T + (i + 1) % T] - p[j * T + (i + T - 1) % T]) * 5; } })();

  function fill(i0, i1, j0, j1) { // look up the riverbed facts for cells that just came into the grid
    for (let j = j0; j < j1; j++) { const s = (oj + j + .5) * DX, near = R.near(s); for (let i = i0; i < i1; i++) { const q = j * W + i, x = (oi + i + .5) * DX; let w = Math.abs(R.across(x, s)) < 1.03 ? 1 : 0;
      if (w) for (const r of near) if ((x - r.x) ** 2 + (s - r.s) ** 2 < r.r * r.r * .85) { w = 0; break; }
      wet[q] = w; eta[q] = e0[q] = u[q] = v[q] = 0; if (!w) { U[q] = V[q] = src[q] = rough[q] = foam[q] = f0[q] = 0; continue; }
      const f = R.flow(x, s); U[q] = f[0]; V[q] = f[1]; foam[q] = f0[q] = src[q] = R.foam(x, s); rough[q] = Math.max(0, R.amp(x, s) - .1); } } }
  function shift(di, dj) { oi += di; oj += dj; if (Math.abs(di) >= W || Math.abs(dj) >= H) return fill(0, W, 0, H);
    for (const a of [eta, u, v, foam, e0, f0, U, V, src, rough, wet]) { const o = a.slice(); for (let j = 0; j < H; j++) { const k = j + dj; if (k < 0 || k >= H) continue; for (let i = Math.max(0, -di), e = Math.min(W, W - di); i < e; i++) a[j * W + i] = o[k * W + i + di]; } }
    if (dj > 0) fill(0, W, H - dj, H); else if (dj < 0) fill(0, W, 0, -dj); const a = Math.max(0, -dj), b = H - Math.max(0, dj); if (di > 0) fill(W - di, W, a, b); else if (di < 0) fill(0, -di, a, b); }

  function carry(dt, foamToo, t) { // move everything along with the current
    const k = dt / DX, kf = k * 3, X = W - 1.001, Y = H - 1.001, so = t * 1.5 | 0;
    for (let j = 0, q = 0; j < H; j++) for (let i = 0; i < W; i++, q++) { if (!wet[q]) { e2[q] = u2[q] = v2[q] = f2[q] = 0; continue; }
      let x = i - U[q] * k, y = j - V[q] * k; x = x < 0 ? 0 : x > X ? X : x; y = y < 0 ? 0 : y > Y ? Y : y; let a = x | 0, b = y | 0, f = x - a, g = y - b, n = b * W + a; const A = (1 - f) * (1 - g), B = f * (1 - g), C = (1 - f) * g, D = f * g;
      e2[q] = eta[n] * A + eta[n + 1] * B + eta[n + W] * C + eta[n + W + 1] * D; u2[q] = u[n] * A + u[n + 1] * B + u[n + W] * C + u[n + W + 1] * D; v2[q] = v[n] * A + v[n + 1] * B + v[n + W] * C + v[n + W + 1] * D;
      if (!foamToo) continue; const z = ((oj + j - so & 63) << 6) + (oi + i & 63), turb = .5 + 2.6 * rough[q];
      x = i - (U[q] + u[q] + swX[z] * turb) * kf; y = j - (V[q] + v[q] + swS[z] * turb) * kf; x = x < 0 ? 0 : x > X ? X : x; y = y < 0 ? 0 : y > Y ? Y : y; a = x | 0; b = y | 0; f = x - a; g = y - b; n = b * W + a;
      f2[q] = (foam[n] * (1 - f) + foam[n + 1] * f) * (1 - g) + (foam[n + W] * (1 - f) + foam[n + W + 1] * f) * g; }
    [eta, e2] = [e2, eta]; [u, u2] = [u2, u]; [v, v2] = [v2, v]; if (foamToo) [foam, f2] = [f2, foam]; }

  function push(b, dt) { // a floating body drags water along, shoves up a bow wave and slaps the surface
    const c = Math.cos(b.yaw), n = Math.sin(b.yaw), r = b.l + .8, i0 = Math.max(1, (b.x - r) / DX - oi | 0), i1 = Math.min(W - 1, (b.x + r) / DX - oi + 1 | 0), j0 = Math.max(1, (b.s - r) / DX - oj | 0), j1 = Math.min(H - 1, (b.s + r) / DX - oj + 1 | 0), slap = Math.max(-3, Math.min(3, b.vy || 0));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const q = j * W + i; if (!wet[q]) continue; const dx = (oi + i + .5) * DX - b.x, ds = (oj + j + .5) * DX - b.s, f = (-n * dx + c * ds) / b.l, a = (c * dx + n * ds) / b.w, m = f ** 4 + a ** 4; if (m > 2.6) continue;
      const w = m < 1 ? 1 : 1 - (m - 1) / 1.6, k = Math.min(1, w * dt * 9), ru = b.vx - U[q], rv = b.vs - V[q]; u[q] += (ru * .75 - u[q]) * k; v[q] += (rv * .75 - v[q]) * k; eta[q] += slap * w * dt * .7;
      if (m > .7) foam[q] = Math.min(1.3, foam[q] + dt * w * (Math.max(0, Math.hypot(ru, rv) - .7) * 1.1 + Math.abs(slap) * .5)); } }

  function step(t, bodies) {
    const foamToo = tick++ % 3 === 0; e0.set(eta); if (foamToo) f0.set(foam); carry(DT, foamToo, t); for (const b of bodies) push(b, DT);
    // unsteady water: rapids pulse and boil, so new waves keep coming off ledges and rocks
    for (let n = 0; n < 26; n++) { const i = 3 + Math.random() * (W - 6) | 0, j = 3 + Math.random() * (H - 6) | 0, q = j * W + i, p = rough[q] * .16 + Math.max(0, src[q] - .45) * .07; if (p < .012 || !wet[q]) continue; const a = p * (Math.random() * 2 - .9); eta[q] += a; eta[q + 1] += a * .6; eta[q - 1] += a * .6; eta[q + W] += a * .6; eta[q - W] += a * .6; }
    const gk = G * DT / DX, hk = DEPTH * DT / DX, dampU = 1 - .5 * DT, dampE = 1 - .32 * DT;
    for (let j = 0; j < H - 1; j++) for (let i = 0, q = j * W; i < W - 1; i++, q++) { u[q] = wet[q] && wet[q + 1] ? (u[q] - gk * (eta[q + 1] - eta[q])) * dampU : 0; v[q] = wet[q] && wet[q + W] ? (v[q] - gk * (eta[q + W] - eta[q])) * dampU : 0; }
    for (let j = 1; j < H - 1; j++) for (let i = 1, q = j * W + 1; i < W - 1; i++, q++) if (wet[q]) { const e = (eta[q] - hk * (u[q] - u[q - 1] + v[q] - v[q - W])) * dampE; eta[q] = e > .5 ? .5 : e < -.45 ? -.45 : e === e ? e : 0; }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const m = Math.min(i, j, W - 1 - i, H - 1 - j); if (m < 6) eta[j * W + i] *= .8 + m * .03; else i = Math.max(i, W - 7); } // waves leave quietly at the edge of the grid
    if (foamToo) for (let q = 0; q < N; q++) if (wet[q]) { const s = src[q], steep = eta[q] > .1 ? (eta[q] - .1) * 1.5 : 0, f = foam[q] * (1 - DT * 3 * (rough[q] > .25 ? .34 : .55)); foam[q] = Math.min(1.5, Math.max(f, s > .5 ? s : s * .8, steep)); } }

  const toHalf = x => THREE.DataUtils.toHalfFloat(x);
  const api = { W, H, DX, half, box: [0, 0, 1 / (W * DX), 1 / (H * DX)], tex: null, cost: 0,
    update(river, dt, t, x, s, bodies) { const i = Math.round(x / DX - W / 2), j = Math.round(s / DX - H * .3); if (R !== river) { R = river; oi = i; oj = j; fill(0, W, 0, H); } else if (i !== oi || j !== oj) shift(i - oi, j - oj);
      acc = Math.min(acc + dt, DT * 3); while (acc >= DT) { step(t, bodies); acc -= DT; }
      const k = acc / DT, kf = ((tick + 2) % 3 + k) / 3; // the steps are 25 ms apart (foam 75), so glide from one to the next
      for (let q = 0; q < N; q++) { half[q * 2] = toHalf(show[q] = e0[q] + (eta[q] - e0[q]) * k); half[q * 2 + 1] = toHalf(f0[q] + (foam[q] - f0[q]) * kf); } api.box[0] = oi * DX; api.box[1] = oj * DX; if (api.tex) api.tex.needsUpdate = true; },
    at(x, s) { if (!R) return 0; const a = x / DX - oi - .5, b = s / DX - oj - .5; if (!(a > 6 && b > 6 && a < W - 8 && b < H - 8)) return 0; const i = a | 0, j = b | 0, f = a - i, g = b - j, q = j * W + i; return (show[q] * (1 - f) + show[q + 1] * f) * (1 - g) + (show[q + W] * (1 - f) + show[q + W + 1] * f) * g; },
    poke(x, s, h, f, r = 1) { if (!R) return; const a = x / DX - oi - .5, b = s / DX - oj - .5, k = Math.ceil(r / DX); for (let j = Math.max(1, Math.round(b) - k); j <= Math.min(H - 2, Math.round(b) + k); j++) for (let i = Math.max(1, Math.round(a) - k); i <= Math.min(W - 2, Math.round(a) + k); i++) { const q = j * W + i, m = 1 - ((i - a) ** 2 + (j - b) ** 2) * DX * DX / (r * r); if (m > 0 && wet[q]) { eta[q] += h * m; foam[q] = Math.min(1.4, foam[q] + f * m); } } },
    // a random patch of breaking water in the grid, for spray
    breaking() { const q = (6 + Math.random() * (H - 12) | 0) * W + (6 + Math.random() * (W - 12) | 0); return wet[q] && src[q] > .75 && rough[q] > .12 ? [(oi + q % W + .5) * DX, (oj + (q / W | 0) + .5) * DX, rough[q]] : null; } };
  return api;
})();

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
