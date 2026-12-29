// How it plays: sound, physics, camera, menus and controls. The scenery is in scene.js.
/* ---------- sound ---------- */
let au = null, muted = false; try { muted = localStorage.getItem('rivers.mute') === '1'; } catch { }
function audio() { if (au) { au.c.resume(); return; } const C = self.AudioContext || self.webkitAudioContext; if (!C) return; const c = new C(), out = c.createGain(); out.gain.value = muted ? 0 : .8; out.connect(c.destination);
  const buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loop = (type, f, r) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; s.loop = true; s.playbackRate.value = r; b.type = type; b.frequency.value = f; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(); return { b, g }; };
  au = { c, out, buf, low: loop('lowpass', 260, .6), hi: loop('bandpass', 1300, 1) }; }
function burst(vol, f, dur) { if (!au) return; const s = au.c.createBufferSource(), b = au.c.createBiquadFilter(), g = au.c.createGain(), t = au.c.currentTime; s.buffer = au.buf; b.type = 'lowpass'; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f * .25, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b).connect(g).connect(au.out); s.start(t, Math.random() * 2); s.stop(t + dur); }
function tone(f, dur, vol = .16, type = 'triangle', at = 0) { if (!au) return; const o = au.c.createOscillator(), g = au.c.createGain(), t = au.c.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(au.out); o.start(t); o.stop(t + dur); }

/* ---------- game state ---------- */
const keys = {}, G = {}; let mode = 'menu', time = 0, look = { x: 0, y: 0, tx: 0, ty: 0 }, best = {};
try { best = JSON.parse(localStorage.getItem('rivers.best2')) || {}; } catch { }
function reset() {
  Object.assign(G, { x: R.cx(14), s: 14, vx: 0, vs: 1.5, yaw: 0, om: 0, y: R.elev(14), vy: 0, pitch: 0, roll: 0, vp: 0, vr: 0, air: 100, time: 0, score: 0, cleared: 0, bags: 0, stroke: 0, side: 1, shake: 0, flip: 0, tossT: 0, rough: 0, warn: 0, rapid: -1, lip: null, bump: 0, punch: 0, hitT: 0, bow: 0, swims: 0, swim: null, hostSwim: null, cap: 0, right: 0, up: false, free: 0, touch: -9, pinS: 14, pinT: 0 });
  for (const m of mates) { board(m); m.stam = 1; m.spent = false; } G.restT = 0; for (const b of bagObjs) { b.done = false; b.o.visible = true; }
  canoe.setup(); drips = []; sheet = 0; $('dunk').style.opacity = 0; $('sign').style.opacity = 0; $('say').style.opacity = 0;
}
let sayT = 0, signT = 0;
function say(t, warn) { const e = $('say'); e.textContent = t; e.className = warn ? 'warn' : ''; e.style.opacity = 1; sayT = 2.4; }
function sign(a, b) { const e = $('sign'); e.children[0].textContent = a; e.children[1].textContent = b; e.style.opacity = 1; signT = 4; }
const RESCUE = 30; // seconds to reach someone in the water; after that they are gone until the next run
function lose(m) { m.lost = m.out = true; m.g.visible = false; }
function board(m) { m.out = m.lazy = m.lost = m.hurry = false; m.t = 0; m.g.visible = true; raft.add(m.g); m.g.position.copy(m.g.home); m.g.rotation.set(0, 0, 0); m.el.className = ''; m.el.lastChild.textContent = m.name; }
function overboard(m) { m.out = true; m.t = 0; m.x = G.x + Math.cos(G.yaw) * m.side * 3; m.s = G.s + 2.5; scene.add(m.g); m.el.className = 'out'; m.el.lastChild.textContent = m.name + ' out'; }
function toss(m) { if (!m || m.out) return; overboard(m); G.tossT = 4; say(`${m.name} is in the water. Steer to them!`, true); splash(m.x, G.y + .3, m.s, 40, 4, .14); tone(520, .3, .12, 'square'); tone(390, .4, .12, 'square', .16); }
function hurt(n) { if (G.swim || G.cap) return; const had = G.air; G.air = Math.max(0, G.air - n * (R.def.harsh || 1)); if (had && !G.air) { say('Raft is flat! It is slow now, and hits throw your crew out', true); sayT = 4; } } // a flat raft never ends the run
function capsize(side) { const held = G.hold; G.flip = 2.6; G.flipSide = side || 1; G.swims++; hurt(15); if (playing()) { G.right = 0; G.up = false; for (const m of mates) { if (!m.out) { overboard(m); m.x = G.x + m.side * (2 + Math.random() * 3.5); m.s = G.s + 2 + Math.random() * 8; } m.lazy = true; } if (!coach.on) say(`Flipped! ${held ? 'Hit it straighter' : 'Hold on'} next time`, true); } }
function shock(v, side) { // how hard the crew is thrown; about 1 loses someone, from 1.35 the raft may flip
  G.shake = Math.min(1.4, G.shake + v); wetLens(v); burst(Math.min(1, .25 + v * .5), 900, .5 + v * .4);
  if (v > 1.35 && Math.random() < .2 + (v - 1.35) * 1.3 && !G.flip && !G.swim && !G.cap) capsize(side);
  else if (v > (G.air ? .9 : .4) && G.tossT <= 0) { const inn = mates.filter(m => !m.out).sort((a, b) => a.stam - b.stam); toss(inn.find(m => m.side === side) || inn[0]); } }
function drift(m, dt, vx, vs) { const [fx, fv] = R.flow(m.x, m.s); m.x += (fx + vx) * dt; m.s += (fv + vs) * dt; const w = R.width(m.s) / 2 - 1, c = R.cx(m.s); m.x = clamp(m.x, c - w, c + w); for (const r of R.near(m.s)) { const dx = m.x - r.x, ds = m.s - r.s, k = Math.hypot(dx, ds) || .1; if (k < r.r + .4) { m.x = r.x + dx / k * (r.r + .4); m.s = r.s + ds / k * (r.r + .4); } } }
// stamina, for the computer crew only (real players never tire): paddling flat out empties a crewmate in about 40 seconds, resting fills them in about 15.
// Tired arms pull less; a worn-out crewmate stops paddling until they have some breath back
const FIT = [1, .85, 1.12, .94], effort = m => m.out || m.spent ? 0 : .5 + .5 * Math.min(1, m.stam / .45);
function tire(dt) { G.restT -= dt; mates.forEach((m, i) => { if (m.who) { m.stam = 1; m.spent = false; return; } if (m.lost) return; const work = m.out ? 1 : m.spent ? 0 : G.act, hold = G.hold;
  m.stam = clamp(m.stam + dt * (work ? -1 / (40 * FIT[i]) : FIT[i] / (hold ? 30 : 15)), 0, 1);
  if (!m.stam && !m.spent) { m.spent = true; if (!m.out && G.restT <= 0 && sayT <= 0) { G.restT = 12; say(`${m.name} is worn out. Stop paddling to rest your crew`, true); } } else if (m.spent && m.stam > .35) m.spent = false; }); }
const holding = () => keys.hold && !G.flip, playing = () => mode === 'run' || mode === 'paused'; // steps only run while paused if friends are playing

// the current under a boat, averaged over its hull, and how hard it twists it round
function afloat(l, w) { const hx = -Math.sin(G.yaw), hs = Math.cos(G.yaw), a = R.flow(G.x + hx * l, G.s + hs * l), b = R.flow(G.x - hx * l, G.s - hs * l), c = R.flow(G.x + hs * w, G.s - hx * w), d = R.flow(G.x - hs * w, G.s + hx * w); return [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, clamp(-((a[0] - b[0]) * hs - (a[1] - b[1]) * hx) / (2 * l), -1.6, 1.6)]; }
// a boat slides down the slope of the water it sits on: it surfs, and gets held back climbing out of a hole
function slide(f, r, l, w, hx, hs, dt) { const k = 9.81 * .45 * dt, a = clamp(f / l, -.45, .45) * k, b = clamp(r / w, -.45, .45) * k; G.vx -= hx * a + hs * b; G.vs -= hs * a - hx * b; }
function step(dt) {
  if (canoe.on) return canoe.step(dt);
  G.time += dt; time += dt; G.tossT -= dt; Water.run(R, dt, G.s); G.wet = true;
  const fl = G.flow = afloat(1.5, .8), [fx, fv, spin] = fl, fyaw = Math.atan2(-fx, fv), hx = -Math.sin(G.yaw), hs = Math.cos(G.yaw), rx = hs, rs = -hx;
  // paddling
  // everyone aboard paddles: 1 left, 2 right, 4 forward, 8 back, 16 hold on
  const list = G.flip || G.cap || G.swim && !net.crew ? [] : net.inputs(), n = mates.reduce((a, m) => a + effort(m), 0), share = 2 / (1 + list.length); let held = 0, push = 0, turn = 0; G.act = G.fwd = false;
  for (const b of list) { if (b & 16) { held++; continue; } const t = (b & 1) - (b >> 1 & 1); push += b & 4 ? 1 : b & 8 ? -.8 : t ? .4 : 0; turn += t; if (b & 15) G.act = true; if (b & 4) G.fwd = true; }
  const hold = G.hold = held > 0 && held * 2 >= list.length; const was = G.stroke; if (G.act) G.stroke += dt / .82; const ph = G.stroke % 1, pull = .975 + .6 * Math.sin(ph * 2 * Math.PI);
  tire(dt); if (turn) G.side = turn > 0 ? 1 : -1; G.dir = push < 0 ? -1 : 1; G.turn = clamp(turn * share, -1.3, 1.3);
  if (G.act && Math.floor(was) !== Math.floor(G.stroke)) { burst(.16, 1500, .3); const q = G.side; splash(G.x + rx * q * 1.4 + hx * .6, G.y + .1, G.s + rs * q * 1.4 + hs * .6, 7, 2, .06); }
  const pw = (1.15 + .3 * n) * pull, thrust = pw * push * share * (G.air ? 1 : .7);
  G.vx += (hx * thrust + (fx - G.vx) * .85) * dt; G.vs += (hs * thrust + (fv - G.vs) * .85) * dt;
  G.om += (G.turn * (1.35 + .15 * n) * (pull * .5 + .5) - G.om * 1.7 - .4 * Math.sin(G.yaw - fyaw) + spin * 1.3) * dt; // the current pulls harder on one end than the other, at an eddy line for instance
  G.yaw += G.om * dt; G.x += G.vx * dt; G.s += G.vs * dt; G.bump -= dt;
  // rocks and banks: three circles along the raft. Pinned on a rock for 5 seconds, it slides over
  G.free = Math.max(0, G.free - dt); if (Math.abs(G.s - G.pinS) > 1.5 || G.time - G.touch > 1) { G.pinS = G.s; G.pinT = G.time; } else if (G.time - G.pinT > 5) { G.free = 1.6; G.pinT = G.time; say('Slid off the rock'); }
  const hit = (o, nx, ns, over, soft) => { G.x += nx * over; G.s += ns * over; const vn = G.vx * nx + G.vs * ns; if (vn >= 0) return; const j = -vn * (soft ? 1.1 : 1.35); G.vx += nx * j; G.vs += ns * j; G.om -= clamp(o * (nx * rx + ns * rs) * j * .3, -1.6, 1.6);
    const v = -vn; if (v > 1.1 && G.bump <= 0) { G.bump = .5; if (v > 1.5) hurt(Math.min(20, (v - 1.2) * (soft ? 2.5 : 4.5))); splash(G.x - nx * 1.3, G.y + .3, G.s - ns * 1.3, 10 + v * 8 | 0, 2 + v, .11); tone(70, .25, .4, 'sine'); shock(v * (soft ? .1 : .2) * (hold ? .4 : 1), Math.sign(-(nx * rx + ns * rs)) || 1); } };
  for (const o of [1.35, 0, -1.35]) { const px = G.x + hx * o, ps = G.s + hs * o; for (const r of R.near(ps)) { const dx = px - r.x, ds = ps - r.s, d = Math.hypot(dx, ds) || .01, over = r.r + .9 - d; if (over > 0 && !G.free) { G.touch = G.time; hit(o, dx / d, ds / d, over); } }
    const u = px - R.cx(ps), lim = R.width(ps) / 2 - .8; if (Math.abs(u) > lim) { const q = -Math.sign(u), k = R.cdx(ps), m = Math.hypot(1, k); hit(o, q / m, -q * k / m, Math.abs(u) - lim, true); } }
  G.s = Math.max(4, G.s);
  // ride the surface
  const H = (f, r) => R.height(G.x + hx * f + rx * r, G.s + hs * f + rs * r, time), a = H(1.7, 0), b = H(-1.7, 0), c = H(0, .85), d = H(0, -.85), mean = (a + b + c + d) / 4;
  // some steep waves are too quick to climb: the bow goes in and the crest breaks over the raft
  const bow = H(2.7, 0) - mean; G.hitT -= dt; if (bow > .42 && G.bow <= .42 && G.hitT <= 0 && G.vs > 3 && Math.random() < .5) { G.punch = 1; G.hitT = 3.5; } G.bow = bow;
  const pw0 = G.punch; G.punch = Math.max(0, G.punch - dt / .8); const dip = Math.sin(Math.PI * G.punch), ty = mean - .26 * dip; slide(a - b, c - d, 3.4, 1.7, hx, hs, dt);
  if (pw0 > .62 && G.punch <= .62) { G.vs *= .8; G.vx *= .85; G.shake = Math.min(1.4, G.shake + .55); wetLens(1.1); burst(.75, 1100, .9); tone(55, .3, .35, 'sine');
    splash(G.x + hx * 2, G.y + 1, G.s + hs * 2, 150, 6, .24, 2.4); splash(G.x + hx * .9, G.y + 1.1, G.s + hs * .9, 60, 4, .16, 1.8); }
  G.vy += -9.8 * dt; if (G.y < ty + .05) G.vy += ((ty - G.y) * 95 + 9.8 - (G.vy - (ty - (G.ty ?? ty)) / dt) * 9) * dt; G.ty = ty; G.y += G.vy * dt; G.y = clamp(G.y, ty - .35, ty + 2);
  G.vp += ((Math.atan2(a - b, 3.4) * (1 - .9 * dip) - .16 * dip - G.pitch) * 60 - G.vp * 9) * dt; G.pitch += G.vp * dt; G.vr += ((Math.atan2(c - d, 1.7) - G.roll) * 50 - G.vr * 8) * dt; G.roll += G.vr * dt;
  // drops
  const cross = Math.abs(Math.sin(G.yaw - fyaw));
  for (const q of R.drops) if (G.s > q.s && G.s < q.s + q.len && G.lip !== q) { G.lip = q; G.lipSide = cross; G.lipHeld = hold; }
  if (G.lip && G.s > G.lip.s + G.lip.len) { const q = G.lip, side = Math.max(cross, G.lipSide), h = hold || G.lipHeld; splash(G.x + hx * 2, G.y + .5, G.s + hs * 2, 60 + q.h * 45 | 0, 3.5 + q.h, .2, 2.6); wetLens(.4 + q.h * .22); const v = Math.min(q.h, 5.4) * .45 * (h ? .33 : 1) * (1 + side * 1.2); shock(v, Math.sign(Math.sin(G.yaw - fyaw)) || 1); if (h && v < .9 && !G.cap) { G.score += Math.round(q.h * 50); say('Clean landing', false); } G.lip = null; G.lipHeld = false; }
  const A = R.amp(G.x, G.s); // big waves: each steep face is a roll of the dice, far worse sideways and far safer when holding on
  G.rough -= dt; const face = Math.max(Math.abs(a - b) / 3.4, Math.abs(c - d) / 1.7);
  if (A > .5 && face > .3 && G.rough <= 0 && !G.flip) { G.rough = 2.2; const v = A * (.36 + 1.5 * cross) * (hold ? .4 : 1) * (.6 + .8 * Math.random()); if (v > .55) shock(v, c > d ? -1 : 1); }
  if (A > .55 && cross > .75 && G.warn < G.time) { G.warn = G.time + 6; say('Sideways to the waves! Turn or hold on', true); }
  if (A > .25 && Math.random() < A * dt * 5) { splash(G.x + hx * 2.2 + rx * (Math.random() - .5) * 2, G.y + .3, G.s + hs * 2.2, 5 + A * 26 | 0, 1.5 + A * 3, .12); if (A > .35 && Math.random() < .55) wetLens(A * .4); }
  for (const q of R.drops) if (Math.abs(G.s - q.s) < 60 && Math.random() < dt * 40) { const e = q.s + q.len + Math.random() * 2, w = R.width(e) * (Math.random() - .5) * .9; const vs = G.vs; G.vs = 0; splash(R.cx(e) + w, R.elev(e) + .2, e, 2, 1.4 + q.h * .5, .2 + q.h * .06); G.vs = vs; }
  // you, in the water after a flip: forward swims where you look, which starts out facing the raft
  if (G.flip && G.flip < 1.5 && !G.swim) { const q = -(G.flipSide || 1), w = R.width(G.s + 2) / 2 - 1.2, c = R.cx(G.s + 2); G.swim = { x: clamp(G.x + rx * q * 5, c - w, c + w), s: G.s + rs * q * 5 + 2, t: 0 }; look.tx = look.x = 0; }
  if (G.swim) { const w = G.swim; w.t += dt; const dx = G.x - w.x, ds = G.s - w.s, d = Math.hypot(dx, ds) || .1, run = mode === 'run' && !G.flip, a = Math.atan2(-dx, ds) + look.tx, f = run ? (keys.fwd ? 1.7 : keys.back ? -.9 : 0) : 0, l = run ? ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 1.2 : 0, tow = d < 2 ? 0 : w.t > 20 ? 5 : w.t > 10 ? 1.6 : .3;
    drift(w, dt, -Math.sin(a) * f + Math.cos(a) * l + dx / d * tow, Math.cos(a) * f + Math.sin(a) * l + ds / d * tow); w.act = f > 0; const gap = Math.hypot(w.x - G.x, w.s - G.s) || .1; if (gap < 1.7) { w.x = G.x + (w.x - G.x) / gap * 1.7; w.s = G.s + (w.s - G.s) / gap * 1.7; } const A = R.amp(w.x, w.s);
    if (w.t > .9 && !w.told && !G.flip) { w.told = true; say('You are in the water. Swim to the raft!', true); sayT = 3.5; } if (A > .2 && Math.random() < A * dt * 1.6) wetLens(.3 + A * .4);
    if (G.cap && !G.up && d < 3 && w.t > 1.5 && (sayT < .3 || !w.near)) { w.near = true; say(document.body.classList.contains('touching') ? 'Keep pressing Hold on to flip the raft over' : 'Hold Space to flip the raft over', true); }
    if (!G.cap && w.t > 1.5 && d < 3) { G.swim = null; look.tx = 0; wetLens(.5); say(mates.some(m => m.out) ? 'You are in. Go get your crew!' : 'Back in the boat'); tone(440, .15); tone(660, .25, .16, 'triangle', .1); } }
  // the raft stays upside down until someone beside it heaves it over
  if (G.flip) G.cap = Math.min(1, G.cap + dt / .9);
  else if (G.cap) { const by = (p, b) => p && b & 16 && Math.hypot(p.x - G.x, p.s - G.s) < 3.1 ? 1 : 0, lift = by(G.swim, mode === 'run' && keys.hold ? 16 : 0) + mates.reduce((a, m) => a + (m.who && m.out ? by(m, m.who.in) : 0), 0);
    if (!G.up) { G.right = clamp(G.right + (lift ? lift / 1.5 : G.swim?.t > 28 ? .5 : -.6) * dt, 0, 1); if (G.right >= 1) { G.up = true; burst(.6, 900, .7); splash(G.x, G.y + .4, G.s, 70, 4, .18, 2.6); wetLens(.7); say('Raft is up. Climb in!'); } }
    else G.cap = Math.max(0, G.cap - dt / .7); if (!G.cap) { G.right = 0; G.up = false; G.yaw = fyaw; G.om = 0; } }
  // swimmers
  for (const m of mates) if (m.out && !m.lost) { m.t += dt; const near = Math.hypot(m.x - G.x, m.s - G.s), b = m.who && !G.flip ? m.who.in : 0, f = b & 4 ? 1.3 : 0, l = ((b >> 1 & 1) - (b & 1)) * 1.1, ux = (G.x - m.x) / (near || 1), us = (G.s - m.s) / (near || 1);
    const home = m.who ? (m.t > 20 ? 6 : 0) : !m.lazy ? 1 : m.s < G.s - 3 ? 2 : .15; drift(m, dt, clamp(G.x - m.x, -1, 1) * .55 * home + ux * f + us * l, clamp(G.s - m.s, -1, 1) * .6 * home + us * f - ux * l);
    if (m.t > (m.who ? 3.2 : 1.6) && !G.flip && !G.cap && (m.who || !G.swim) && near < 2.9) { board(m); G.score += 150; say(`Got ${m.name}. Back in the boat`); tone(440, .15); tone(660, .25, .16, 'triangle', .1); } else if (!m.who && playing() && m.t > RESCUE) { lose(m); say(`${m.name} drowned. ${mates.some(m => !m.lost) ? 'Get the others!' : 'You are on your own'}`, true); sayT = 4; tone(220, .5, .18); tone(165, .9, .18, 'triangle', .3); } else if (!m.who && m.t > RESCUE - 10 && !m.hurry) { m.hurry = true; say(`10 seconds left to get ${m.name}!`, true); } }
  // dry bags
  for (const b of bagObjs) if (!b.done && Math.hypot(G.x - b.x, G.s - b.s) < 2.3) { b.done = true; b.o.visible = false; G.bags++; G.score += 50; G.air = Math.min(100, G.air + 18); say('Repair kit. Raft air +18'); tone(300, .12, .2, 'sine'); tone(450, .2, .2, 'sine', .1); }
  // points for each rapid you get through
  const done = R.rapids[G.cleared]; if (done && G.s > done.to) { G.cleared++; G.score += 200; if (sayT <= 0 || !$('say').className) say(`${done.name} cleared +200`); tone(523, .16); tone(784, .3, .14, 'triangle', .09); }
  // calls from the bow
  R.rapids.forEach((r, i) => { if (i > G.rapid && G.s > r.from - 26) { G.rapid = i; sign(r.name, r.cls); } });
  for (const q of R.drops) if (G.s > q.s - 24 && G.s < q.s - 2 && G.call !== q) { G.call = q; say(q.h > 3 ? 'Huge drop! Nose first and hold on!' : 'Drop! Hold on!', true); }
  if (G.flip) { G.flip -= dt; $('dunk').style.opacity = G.flip < 1.85 && G.flip > .7 ? 1 : 0; // over it goes, then under, then up again
    if (G.flip <= 0) { G.flip = 0; G.yaw = fyaw; G.om = 0; } }
  if (G.s > R.FINISH && playing()) finish(true);
}
const mmss = t => `${t / 60 | 0}:${String(t % 60 | 0).padStart(2, '0')}`;
function finish(ok) { if (!playing()) return; if (coach.on) return coach.done(); mode = 'end'; unlock(); $('paused').hidden = true; $('hud').hidden = true; $('end').hidden = false; const crew = mates.filter(m => !m.out).length;
  $('endt').textContent = ok ? 'You made it' : 'Raft’s flat'; $('endp').textContent = canoe.on ? `${R.def.name}, ${mmss(G.time)}. ${canoe.summary()}` : ok ? `${R.def.name}, ${mmss(G.time)}.` + (G.swims ? '' : ' No flips.') + (mates.some(m => m.lost) ? ` Drowned: ${mates.filter(m => m.lost).map(m => m.name).join(', ')}.` : '') : `You got ${Math.round(G.s)} of ${R.FINISH} metres down ${R.def.name}. Repair kits put air back in.`;
  const rows = [[canoe.on ? 'Falls and river points' : `River points (${G.cleared} of ${R.rapids.length} rapids)`, G.score]]; if (ok) rows.push(...canoe.on ? [] : [['Crew aboard', crew * 150]], [canoe.on ? 'Kayak condition' : 'Raft air left', Math.round(G.air) * 5], ['Time bonus', Math.max(0, Math.round((R.def.par - G.time) * 8))]);
  const total = rows.reduce((a, r) => a + r[1], 0), rec = total > (best[R.def.id] || 0); if (rec) { best[R.def.id] = total; try { localStorage.setItem('rivers.best2', JSON.stringify(best)); } catch { } }
  rows.push([rec ? 'New best' : `Total (best ${best[R.def.id].toLocaleString()})`, total]); $('tally').innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1].toLocaleString()}</td></tr>`).join('');
  if (ok) [523, 659, 784, 1047].forEach((f, i) => tone(f, .4, .15, 'triangle', i * .13)); cards(); net.total = total; net.finished(ok); $('again').focus(); }

/* ---------- drawing a frame ---------- */
const strokeT = V(0, 0, 0), strokeB = V(0, 0, 0);
function paddle(who, side, ph, state, big) { // state: 1 forward, -1 back, 0 rest, 2 hold on
  const k = big ? 1 : .74; if (state === 2) { strokeT.set(-side * .3 * k, big ? .1 : .12, -.5 * k); strokeB.set(side * .85, big ? .02 : .1, -.75 * k); }
  else if (!state) { strokeT.set(-side * .34 * k, .3 * k, -.55 * k); strokeB.set(side * .95, .22, -.95 * k); }
  else { const a = (state < 0 ? 1 - ph : ph) * 2 * Math.PI, z = -1.15 - .6 * Math.cos(a), up = .5 * Math.max(0, -Math.sin(a)) ** 1.6; strokeT.set(side * .42 * k, (.52 + up * .2) * (big ? 1 : 1.2), (z * .35 - .4) * k); strokeB.set(side * (big ? 1.18 : .82), (big ? -.42 : -.5) + up, z * k); }
  return [strokeT, strokeB]; }
// the two ends of a kayak paddle, left then right. One stroke ends where the next one, on the other side, begins; again = the same side every time
function twin(side, ph, state, big, again) { const a = (state < 0 ? 1 - ph : ph) * Math.PI * (again ? 2 : 1), y = !state ? .1 : state === 2 ? -.14 : -.5 * Math.sin(a) * (again && a > Math.PI ? .5 : 1), z = !state ? -.06 : state === 2 ? -.3 : -.48 * Math.cos(a), cy = (big ? .4 : .34) - (state === 2 ? .08 : 0), cz = big ? -.52 : -.47, w = side > 0 ? strokeB : strokeT, o = side > 0 ? strokeT : strokeB; w.set(side * .88, cy + y, cz + z); o.set(-side * .88, cy - y, cz - z); return [strokeT, strokeB]; }
const SH = [V(-.19, .42, 0), V(.19, .42, 0)], MYSH = [V(-.24, .28, .12), V(.24, .28, .12)], eye = V(0, 0, 0);
// a name that floats over someone, the same size at any distance
function nameTag(name, hue) { const cv = document.createElement('canvas'); cv.width = 320; cv.height = 72; const x = cv.getContext('2d'); x.font = '800 38px "National Park",sans-serif'; const w = Math.min(300, x.measureText(name).width + 40); x.fillStyle = '#0c3a3ae6'; x.beginPath(); x.roundRect(160 - w / 2, 4, w, 62, 14); x.fill(); x.fillStyle = hue; x.fillRect(160 - w / 2 + 12, 57, w - 24, 4); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(name, 160, 46, 270);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, sizeAttenuation: false, depthTest: false, transparent: true, fog: false })); tag.scale.set(.32, .072, 1); tag.renderOrder = 8; return tag; }
// your own arms while you swim
const crawl = new THREE.Group(), CRAWL = [-1, 1].map(q => { const m = [[CYL, '#e9a21d'], [CYL, '#e9a21d'], [new THREE.SphereGeometry(.055, 10, 8), '#e9a21d'], [palmOpen(q).scale(1.15, 1.15, 1.15), '#c98f68']].map(([g, c]) => new THREE.Mesh(g, mat(c))); crawl.add(...m); return { q, m }; }); crawl.visible = false; scene.add(crawl);
let swimYaw = null, swimPh = 0, duck = 0;
function swimView(w, act, dt) { const y = R.height(w.x, w.s, time), want = Math.atan2(w.x - G.x, G.s - w.s); if (swimYaw === null) swimYaw = want; swimYaw += Math.atan2(Math.sin(want - swimYaw), Math.cos(want - swimYaw)) * (1 - Math.exp(-dt * 2.5)); swimPh += dt * (act ? .85 : .3);
  const b = Math.sin(swimPh * 6.28); cam.position.set(w.x, y + .42 + b * .04, -w.s); cam.rotation.order = 'YXZ'; cam.rotation.set(look.y + .03 + b * .02, swimYaw + look.x, (calm ? .3 : 1) * b * (act ? .07 : .03)); cam.updateMatrixWorld(); crawl.position.copy(cam.position); crawl.quaternion.copy(cam.quaternion);
  for (const { q, m } of CRAWL) { const a = (swimPh + (q > 0 ? .5 : 0)) * 6.28, s = V(q * .27, -.36, .05), h = act ? V(q * (.2 - .05 * Math.cos(a)), -.25 + .2 * Math.max(0, Math.sin(a)) + .2 * Math.min(0, Math.sin(a)), -.5 - .26 * Math.cos(a)) : V(q * (.3 + .1 * Math.sin(a)), -.33 + .03 * Math.cos(a), -.5), e = s.clone().lerp(h, .5); e.x += q * .09; e.y += act ? .05 : -.03; limb(m[0], s, e, .058); limb(m[1], e, h, .047); m[2].position.copy(e); m[3].position.copy(h); } }
function draw(dt) {
  U.t.value = time; weather(dt);
  if (dt > 0) { const bodies = canoe.on ? [canoe.body()].filter(Boolean) : [{ x: G.x, s: G.s, yaw: G.yaw, vx: G.vx, vs: G.vs, vy: G.vy, l: 2, w: 1.05 }]; for (const m of [...mates.filter(m => m.out && !m.lost), G.swim]) if (m) { bodies.push({ x: m.x, s: m.s, yaw: 0, vx: (m.x - (m.px ?? m.x)) / dt, vs: (m.s - (m.ps ?? m.s)) / dt, vy: Math.sin(time * 7) * .6, l: .45, w: .45 }); m.px = m.x; m.ps = m.s; }
    net.bodies?.(bodies); Water.bodies = bodies; if (!G.wet) Water.run(R, dt, G.s); G.wet = false; Water.paint();
    for (let k = 0; k < 5; k++) { const b = Water.breaking(); if (b && Math.random() < .5 + b[2]) splash(b[0], R.height(b[0], b[1], time) + .1, b[1], 2 + b[2] * 3 | 0, 1.2 + b[2] * 1.8, .04 + b[2] * .03, .9); } } // spray off breaking water
  const st = (net.crew ? G.hold : holding()) ? 2 : G.act ? G.dir : 0, e = 1 - Math.exp(-dt * 13);
  const over = smooth(0, 1, G.cap) * (G.up ? 1 : 1 - .3 * G.right) * Math.PI * (G.flipSide || 1);
  raft.position.set(G.x, G.y + .4 * Math.abs(over) / Math.PI, -G.s); raft.rotation.set(G.pitch, G.yaw, G.roll + over);
  const own = net.stateOf(null, 0) ?? st; canoe.on ? me.oar(...twin(G.side || 1, G.stroke % 1, own, true, !!G.turn), e, MYSH) : me.pose(...paddle(me, G.side || 1, G.stroke % 1, own, true), e, MYSH); if (helm.visible) helm.arm.pose(...paddle(helm, G.side || 1, G.stroke % 1, own, false), e, SH);
  for (const m of mates) { const g = m.g; if (m.out) { g.position.set(m.x, R.height(m.x, m.s, time) - .42, -m.s); g.rotation.set(-.25, m.side + Math.sin(time) * .4, Math.sin(time * 2.3) * .15); const w = Math.sin(time * 7 + m.side) * .18; g.arm.pose(V(-.3, .95 + w, -.15), V(.5, .95 - w, -.2), e, SH); if (m.tagged !== m.name) { if (m.tag) scene.remove(m.tag); m.tag = nameTag(m.name, '#ff8a6d'); m.tagged = m.name; scene.add(m.tag); } m.tag.position.set(m.x, g.position.y + 1.75, -m.s); }
    else { let s = net.stateOf(m, m.side) ?? (st === 1 && G.turn && !G.fwd ? (G.side === m.side ? 1 : -1) : st); if (m.spent && s !== 2) s = 0; g.arm.pose(...paddle(g, m.side, (G.stroke + 1 - m.ph) % 1, s, false), e, SH); const lean = s === 2 ? -.75 : s ? -.18 - .16 * Math.cos((G.stroke % 1) * 6.28) : m.spent ? -.42 + .05 * Math.sin(time * 5) : -.06; g.body.rotation.x += (lean - g.body.rotation.x) * e; g.arm.rotation.x = g.body.rotation.x * .5; g.position.y += (g.home.y - (s === 2 ? .16 : 0) - g.position.y) * e; } }
  mates.forEach((m, i) => { const t = time * .35 + i * 7.3, glance = (noise(t, i + 3) - .5) * 1.5; m.g.look(m.out ? .25 : -m.g.body.rotation.x * .75 + (m.spent ? .45 : 0) + (noise(t, i + 9) - .5) * .25, m.out ? 0 : glance * (st === 2 ? .3 : 1)); });
  for (const m of mates) if (m.tag) m.tag.visible = m.out && !m.lost && mode !== 'menu' && m !== net.seat;
  for (const b of bagObjs) if (!b.done) { b.o.position.y = R.height(b.x, b.s, time); b.o.rotation.set(Math.sin(time * 1.3) * .2, time * .3, Math.sin(time * 1.7) * .25); }
  for (let i = 0; i < NP; i++) if (sp.a[i * 2] > 0) { sp.a[i * 2] -= dt * .95; sp.v[i * 3 + 1] -= 7 * dt; for (let k = 0; k < 3; k++) sp.p[i * 3 + k] += sp.v[i * 3 + k] * dt; } spG.attributes.position.needsUpdate = spG.attributes.a.needsUpdate = true;
  duck += ((holding() ? 1 : 0) - duck) * (1 - Math.exp(-dt * 11)); const lk = 1 - Math.exp(-dt * (locked() ? 40 : 14)); look.x += (look.tx - look.x) * lk; look.y += (look.ty - look.y) * lk; G.shake *= Math.exp(-dt * 3.2); const q = calm ? 0 : G.shake, j = k => (noise(time * 22, k) - .5) * q;
  const wet0 = net.seat ? net.seat.out && !net.seat.lost && net.seat : G.swim, inWater = mode !== 'menu' && wet0 && G.flip < 1.5 ? wet0 : null; crawl.visible = !!inWater; if (!inWater) swimYaw = null;
  me.visible = mode !== 'menu' && !net.seat && !inWater; net.helm();
  if (mode === 'menu') { const a = time * .05, w = innerWidth > 700; if (w) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * .3, 0, innerWidth, innerHeight); else cam.clearViewOffset(); cam.position.set(G.x + 3.9 + Math.sin(a) * .5, G.y + 2.6, -G.s + 5.6); cam.up.set(0, 1, 0); cam.lookAt(G.x + (w ? -2.6 : .5), G.y + (w ? .6 : 0), -G.s - 5); }
  else { if (cam.view) { cam.clearViewOffset(); cam.view = null; } raft.updateMatrixWorld(); if (inWater) swimView(inWater, inWater.act ?? keys.fwd, dt); else { eye.set(0, (cam.aspect < 1 ? 1.62 : 1.42) - duck * .3, 1.62); const seat = net.seat; if (seat) eye.set(seat.g.home.x, seat.g.home.y + (cam.aspect < 1 ? .98 : .86) - duck * .16, seat.g.home.z + .02); if (canoe.on) canoe.eye(eye); eye.applyMatrix4(raft.matrixWorld); if (G.flip) eye.y = Math.max(eye.y, G.y + .5); cam.position.copy(eye); cam.position.y += j(3) * .25; cam.rotation.order = 'YXZ'; const hand = calm ? 0 : .25 + Math.min(1, R.amp(G.x, G.s)), w = (f, k) => (noise(time * f, k) - .5) * hand; // hand-held sway, stronger in rapids
    cam.rotation.set(-.13 + G.pitch * (canoe.on ? .85 : .6) + look.y + j(1) * .16 + w(2.6, 11) * .035, G.yaw + look.x + j(2) * .12 + w(1.9, 17) * .04, G.roll * .62 + over * (calm ? .15 : canoe.on ? .85 : .45) + j(5) * .12 + w(2.1, 23) * .06); } }
  for (let i = 0; i < chunks.length; i++) { const c = chunks[i], d = c.s - G.s; c.o.visible = d > -200 && d < 460 + i % 11 * 5; if (c.near) c.o.geometry = d > -95 && d < 45 ? c.near : c.far; }
  sunL.position.copy(raft.position).addScaledVector(SUN, 16); sunL.target.position.copy(raft.position);
  canoe.pose(mode === 'menu', e); canoe.gauge(); canoe.sea(dt); net.draw(dt); Nature.follow(-cam.position.z); Post.render(dt); drawLens(dt);
}
const put = (el, v) => { if (el.shown !== v) { el.shown = v; el.textContent = v; } };
function hud(dt) { if ((sayT -= dt) < 0) $('say').style.opacity = 0; if ((signT -= dt) < 0) $('sign').style.opacity = 0; put($('pts'), G.score.toLocaleString()); put($('clock'), mmss(G.time)); $('air').firstChild.style.transform = `scaleX(${G.air / 100})`; $('air').className = G.air < 30 ? 'low' : ''; for (const m of mates) { m.el.style.background = m.who ? 'none' : ''; m.el.style.setProperty('--st', m.lost ? 0 : m.stam.toFixed(2)); m.el.style.setProperty('--sc', m.spent || m.stam < .3 ? '#ff8a6d' : '#8fe0c4'); }
  for (const m of mates) if (m.out) { m.el.className = m.lost ? 'out gone' : 'out'; const v = m.lost ? `${m.name} drowned` : m.who ? `${m.name} out` : `${m.name} ${Math.max(0, Math.ceil(RESCUE - (m.t || 0)))}s`; if (m.el.lastChild.textContent !== v) m.el.lastChild.textContent = v; } const m = $('dot'); if (m) { m.setAttribute('cy', G.s); m.setAttribute('cx', R.cx(G.s) * 3); } }
const BEST = Math.min(devicePixelRatio, matchMedia('(pointer:coarse)').matches ? 1.5 : 1.75);
let last = 0, ratio = BEST, beat = 1 / 60, owed = 0;
// even out small wobbles in the browser's frame times without ever drifting from the real clock
function even(raw) { if (raw > .12 || raw <= 0) { owed = 0; return clamp(raw, 0, .05); } beat += (raw - beat) * .12; if (Math.abs(raw - beat) > beat * .6) { beat = raw; owed = 0; return raw; } owed += raw - beat; const d = beat + owed * .1; owed -= owed * .1; return d; }
// picture sharpness: when frames run late, try up to three cheaper settings; if none helps, the pixels were not the problem, so go back
const tune = { level: 0, wait: 0, t: 0, n: 0, base: 0, done: false }, LEVELS = [1, .82, .66, .52];
function quality(raw) { if (tune.done || raw > .25 || document.hidden || (tune.wait -= raw) > 0) return; tune.t += raw; tune.n++; if (tune.t < 1.5) return; const avg = tune.t / tune.n; tune.t = tune.n = 0; if (avg < 1 / 50) return; if (!tune.level) tune.base = avg;
  if (tune.level < 3) tune.level++; else { tune.done = true; if (avg > tune.base * .88) tune.level = 0; } ratio = Math.max(Math.min(BEST, .6), BEST * LEVELS[tune.level]); size(); Post.level(tune.level + BASE); tune.wait = .4; }
function frame(now) { requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = Math.max(.001, even(raw)); last = now; if (mode === 'paused' && !net.racing) return;
  if ((playing() || mode === 'end' && G.s < R.LEN) && !net.waiting()) { if (net.guest) net.follow(dt); else { net.bump(); const n = Math.max(1, Math.ceil(dt * 90 - .01)); for (let i = 0; i < n; i++) step(dt / n); } net.tick(); coach.tick(dt); hud(dt); }
  else { time += dt; G.y = R.height(G.x, G.s, time); G.pitch = Math.sin(time) * .02; G.roll = Math.sin(time * .8) * .025; }
  if (au) { const A = R.amp(G.x, G.s), dr = R.drops.reduce((m, d) => Math.max(m, Math.min(6, d.h) * Math.max(0, 1 - Math.abs(G.s - d.s - 4) / 45)), 0); if (canoe.stats.wet) { au.hi.g.gain.value *= .8; au.low.g.gain.value += (.5 - au.low.g.gain.value) * .1; } else au.low.g.gain.value += (.12 + A * .55 + dr * .16 - au.low.g.gain.value) * .05; if (!canoe.stats.wet) au.hi.g.gain.value += (.025 + A * .15 + dr * .03 - au.hi.g.gain.value) * .05; }
  quality(raw);
  if ($('sign').style.opacity === '1' && net.waiting()) hud(0); draw(dt); }
const BASE = matchMedia('(pointer:coarse)').matches ? 1 : 0; Post.level(BASE); // phones start one step down
function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); lens.width = w; lens.height = h; cam.aspect = w / h; cam.fov = w < h ? 94 : 76; cam.updateProjectionMatrix(); Post.size(); }
addEventListener('resize', size);

/* ---------- menus and input ---------- */
const outline = (r, flat) => { const a = [], b = [], k = 3, w = flat ? 1.5 : 4; for (let s = 0; s <= r.FINISH; s += 12) { const c = flat ? 0 : r.cx(s) * k, h = r.width(s) / 2 * w; flat ? (a.push(`${s},${70 - h}`), b.unshift(`${s},${70 + h}`)) : (a.push(`${c - h},${s}`), b.unshift(`${c + h},${s}`)); } return a.concat(b).join(' '); };
const LONG = Math.max(...rivers.map(r => r.FINISH));
function cards() { paintCraft(!!R.def.canoe); $('rivers').innerHTML = rivers.map((r, i) => !!r.def.canoe !== !!R.def.canoe ? '' : `<button role="radio" id="r-${r.def.id}" aria-checked="${r === R}"${r.def.warn ? ' class="danger"' : ''} data-i="${i}"><b>${r.def.name}</b><span>${r.FINISH.toLocaleString()} m long</span><svg viewBox="0 0 ${LONG} 140" preserveAspectRatio="none" aria-hidden="true"><polygon points="${outline(r, true)}" fill="${r.def.look.shallow}"/></svg><span style="text-align:left">${r.def.grade}${best[r.def.id] ? `. Best ${best[r.def.id].toLocaleString()}` : ''}</span><span>${r.wMin}–${r.wMax} m wide</span>${r.def.warn ? '<em class="warnin"><strong>DO NOT TRY THIS</strong>This is for professionals. Attempt at your own risk.</em>' : ''}</button>`).join(''); }
function chart() { const m = $('map'), W = 2 * Math.max(...outline(R).split(' ').map(p => Math.abs(parseFloat(p)))) + 20; m.setAttribute('viewBox', `${-W / 2} 0 ${W} ${R.FINISH}`); m.setAttribute('preserveAspectRatio', 'none'); const k = R.FINISH / 380 * 5; m.innerHTML = `<polygon points="${outline(R)}" fill="#fff" fill-opacity=".8"/>` + R.drops.map(d => `<rect x="-60" width="120" y="${d.s - k / 3}" height="${k * .6}" fill="#ff6a4d"/>`).join('') + `<ellipse id="dot" rx="${W * .115}" ry="${k * 1.3}" cx="0" cy="0" fill="#ffc81f" stroke="#1d1a05" stroke-width="2" vector-effect="non-scaling-stroke"/>`; }
function choose(r, then) { $('start').disabled = true; $('start').textContent = 'Loading river'; setTimeout(() => { build(r); reset(); chart(); cards(); $('start').disabled = false; $('start').textContent = 'Push off'; try { localStorage.setItem('rivers.last', r.def.id); localStorage.setItem(r.def.canoe ? 'rivers.canoe' : 'rivers.raft', r.def.id); } catch { } then?.(); }, 40); }
$('rivers').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || $('start').disabled) return; const r = rivers[+b.dataset.i]; for (const x of $('rivers').children) x.setAttribute('aria-checked', x === b); if (r !== R) choose(r); });
for (const b of $('craft').children) b.onclick = () => { const c = b.id === 'craft-canoe'; if ($('start').disabled || c === canoe.on) return; const k = c ? 'rivers.canoe' : 'rivers.raft'; let id = null; try { id = localStorage.getItem(k); } catch { } const list = rivers.filter(r => !!r.def.canoe === c); paintCraft(c); choose(list.find(r => r.def.id === id) || list[0]); };
function paintCraft(c) { $('craft-raft').setAttribute('aria-checked', !c); $('craft-canoe').setAttribute('aria-checked', c); }
const show = id => { for (const k of ['menu', 'paused', 'end', 'friends', 'ready']) $(k).hidden = k !== id; $('hud').hidden = !!id; };
// mouse lock: held while a run is on; losing it (Esc) pauses. Without it, the pointer's place on screen steers the view.
const locked = () => document.pointerLockElement === $('view'), unlock = () => { if (locked()) document.exitPointerLock(); };
let pausedAt = 0;
function lock(retry) { if (mode !== 'run' || locked() || document.body.classList.contains('touching') || !$('view').requestPointerLock) return;
  // browsers refuse for about a second after Esc, so try once more
  const no = () => { if (retry) setTimeout(lock, 1400); }; try { $('view').requestPointerLock()?.catch?.(no); } catch { no(); } }
document.addEventListener('pointerlockchange', () => { if (locked()) { if (mode !== 'run') unlock(); else look.tx = look.ty = 0; } else pause(true); });
function begin() { audio(); for (const k in keys) keys[k] = false; reset(); net.reset(); mode = 'run'; show(null); document.activeElement?.blur(); say(canoe.on ? 'In the air, tilt the nose into the green' : 'Stay off the rocks'); sayT = 4; look.tx = look.ty = 0; lock(true); }
function pause(on) { if (on && mode === 'run') { mode = 'paused'; pausedAt = performance.now(); unlock(); show('paused'); if (!net.racing) au?.c.suspend(); $('resume').focus(); } else if (!on && mode === 'paused') { mode = 'run'; show(null); audio(); document.activeElement?.blur(); lock(true); } for (const k in keys) keys[k] = false; }
$('start').onclick = () => coach.taught || canoe.on ? begin() : coach.start(); $('restart').onclick = () => coach.on ? coach.start() : begin(); $('again').onclick = () => net.racing ? net.lobby() : begin(); $('resume').onclick = () => pause(false); $('pauseb').onclick = () => pause(true);
for (const b of document.querySelectorAll('[data-menu]')) b.onclick = () => { if (net.racing) return net.lobby(); if (coach.on) return coach.leave(); mode = 'menu'; reset(); cards(); show('menu'); $('hud').hidden = true; audio(); };
const mutes = document.querySelectorAll('[data-mute]'), paintMute = () => mutes.forEach(b => b.textContent = muted ? 'Sound off' : 'Sound on'); paintMute();
mutes.forEach(b => b.onclick = () => { muted = !muted; paintMute(); if (au) au.out.gain.value = muted ? 0 : .8; try { localStorage.setItem('rivers.mute', muted ? '1' : '0'); } catch { } });
const KEY = { KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hold', ShiftLeft: 'hold' };
addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat && (mode === 'run' || performance.now() - pausedAt > 400)) pause(mode === 'run'); return; } const k = KEY[e.code]; if (k && mode === 'run') { keys[k] = true; e.preventDefault(); } });
addEventListener('keyup', e => { const k = KEY[e.code]; if (k) keys[k] = false; });
addEventListener('blur', () => pause(true)); document.addEventListener('visibilitychange', () => document.hidden && pause(true));
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touching');
for (const b of document.querySelectorAll('#touch button')) { const k = b.dataset.k, up = () => { keys[k] = false; b.classList.remove('on'); }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys[k] = true; b.classList.add('on'); }); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('contextmenu', e => e.preventDefault()); }
let drag = null; const cv = $('view');
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.add('touching'); });
cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') lock(); else { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); } });
addEventListener('pointermove', e => { if (mode !== 'run') return; if (e.pointerType === 'touch') { if (drag && e.target === cv) { look.tx = clamp((e.clientX - drag.x) / innerWidth * 3, -1.5, 1.5); look.ty = clamp((e.clientY - drag.y) / innerHeight * 1.2, -.5, .5); } return; }
  if (locked()) { look.tx = clamp(look.tx - e.movementX * .0024, -2.4, 2.4); look.ty = clamp(look.ty - e.movementY * .0024, -.9, .8); return; }
  const u = e.clientX / innerWidth * 2 - 1, v = e.clientY / innerHeight * 2 - 1; look.tx = -u * Math.abs(u) * 1.35; look.ty = -v * Math.abs(v) * .5; });
const drop = () => { if (locked()) return; drag = null; look.tx = look.ty = 0; }; cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop); document.documentElement.addEventListener('mouseleave', drop);

/* ---------- start ---------- */
// the person at the back, seen by friends (in your own view only your arms show)
const helm = person('#e3c62b', '#26305c', '#e9a21d', 0); helm.home = V(0, .46, 1.42); helm.position.copy(helm.home); helm.visible = false; raft.add(helm);
