// Canoe mode: one person, a wooden canoe and waterfalls. You leave the lip, fall freely, and how you land depends on how far the nose is tilted down.
const canoe = (() => {
  // the boat: an open hull with raised ends
  const hull = new THREE.Group(); { const L = 2.35, n = 28, m = 12, P = [], I = [], half = z => .41 * (1 - Math.abs(z / L) ** 2.6) + .012, top = z => .3 + .26 * Math.abs(z / L) ** 3.2, low = z => -.1 + .3 * Math.abs(z / L) ** 5;
    for (let i = 0; i <= n; i++) { const z = (i / n * 2 - 1) * L, w = half(z), t = top(z), b = low(z); for (let j = 0; j <= m; j++) { const a = Math.PI * j / m, c = Math.cos(a), s = Math.sin(a); P.push(-Math.sign(c) * Math.abs(c) ** .55 * w, t - (t - b) * s ** .6, z); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + 1, c = a + m + 1, d = c + 1; I.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const inner = g.clone().scale(.95, .96, .985).translate(0, .012, 0), wood = mat('#b5713a', { roughness: .75 }), rail = mat('#e3bd7e', { roughness: .5 }); hull.add(new THREE.Mesh(g, mat('#a8322a', { roughness: .35, side: 2 })), new THREE.Mesh(inner, mat('#b5713a', { roughness: .75, side: 2 })));
    for (const q of [-1, 1]) hull.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(15)].map((_, i) => { const z = (i / 7 - 1) * L; return V(q * half(z), top(z), z); })), 40, .022, 8), rail));
    for (let z = -1.8; z <= 1.81; z += .3) { const w = half(z) * .88; hull.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-w, top(z) - .03, z), V(-w * .84, .07, z), V(0, low(z) + .035, z), V(w * .84, .07, z), V(w, top(z) - .03, z)]), 14, .013, 5), rail)); }
    for (const z of [-1.15, .55]) { const s = new THREE.Mesh(new THREE.BoxGeometry(half(z) * 1.9, .03, .24), wood); s.position.set(0, .23, z); hull.add(s); }
    const bar = new THREE.Mesh(CYL, rail); limb(bar, V(-half(-.3), .29, -.3), V(half(-.3), .29, -.3), .022); hull.add(bar); shadowy(hull);
    const sh = new THREE.Shape(); for (let i = 0; i <= 20; i++) { const z = (i / 10 - 1) * L; i ? sh.lineTo(half(z), z) : sh.moveTo(half(z), z); } for (let i = 20; i >= 0; i--) { const z = (i / 10 - 1) * L; sh.lineTo(-half(z), z); }
    const lid = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false, side: 2 })); lid.position.y = .29; lid.renderOrder = 2; hull.add(lid); }
  const solo = person('#2f6fd0', '#e08a1e', '#26305c', 0, 'solo'); solo.position.set(0, .24, .6); hull.add(solo);
  const raftParts = raft.children.filter(o => o !== me && o !== helm && !mates.some(m => m.g === o)); hull.visible = false; raft.add(hull);

  let on = false, C = {}; const touch = () => document.body.classList.contains('touching');
  const ideal = h => .32 + .5 * clamp((h - 2) / 14, 0, 1); // the best nose-down angle: steeper for a longer fall
  const hurt = n => { if (G.cap) return; const had = G.air; G.air = Math.max(0, G.air - n); if (had && !G.air) { say('The canoe is swamped! It is slow and tips easily', true); sayT = 4; } };
  function tip(side) { if (G.cap) return; G.cap = .001; G.right = 0; G.up = false; G.flipSide = side || 1; G.swims++; C.under = 0; wetLens(1); burst(.7, 700, .8); say(touch() ? 'Upside down! Press Hold on to roll up' : 'Upside down! Hold Space to roll up', true); sayT = 6; }
  function land(fall, v, cross, hold) { const h = C.h || fall, err = Math.abs(-G.pitch - ideal(h)) + Math.max(0, cross - .4) * 1.2 - (hold ? .1 : 0), big = Math.min(1, fall / 14), deg = Math.round(-G.pitch * 57.3), hx = -Math.sin(G.yaw), hs = Math.cos(G.yaw);
    for (let k = 0; k < 3; k++) splash(G.x + hx * (k - 1), G.y + .3, G.s + hs * (k - 1), 40 + fall * 9 | 0, 3 + fall * .35, .14 + big * .12, 1.8); G.shake = Math.min(1.4, .3 + big); wetLens(.5 + big * 1.2); burst(Math.min(1, .4 + big), 900, .7 + big); tone(48, .5, .45, 'sine');
    G.vs *= .75; G.vx *= .7; C.falls++; C.best = Math.max(C.best, fall);
    const m = fall.toFixed(fall < 10 ? 1 : 0) + ' m';
    if (err < .22) { const p = Math.round(fall * 60) + 100; G.score += p; C.clean++; say(`Perfect dive, ${m} +${p}`); tone(659, .15); tone(880, .15, .15, 'triangle', .09); tone(1175, .35, .15, 'triangle', .18); }
    else if (err < .48) { const p = Math.round(fall * 30) + 50; G.score += p; say(`Good landing, ${m} +${p}`); tone(523, .15); tone(784, .3, .15, 'triangle', .1); }
    else { const flat = -G.pitch < ideal(h); hurt((err < .8 ? 5 : 10) + fall * (err < .8 ? .8 : 1.5)); if (err >= .8 || Math.random() < (hold ? .2 : .45) + (G.air ? 0 : .3)) tip(Math.sin(G.yaw) > 0 ? 1 : -1); else { say(cross > .75 ? `Sideways landing, ${m}` : flat ? `Too flat, ${m}. Tilt further down` : `Too steep, ${m}. Ease off sooner`, true); sayT = 3.5; } } }

  function step(dt) {
    G.time += dt; time += dt; const [fx, fv] = R.flow(G.x, G.s), fyaw = Math.atan2(-fx, fv), hx = -Math.sin(G.yaw), hs = Math.cos(G.yaw), rx = hs, rs = -hx, run = mode === 'run' && !G.cap, hold = G.hold = run && !!keys.hold;
    const push = run && !hold ? (keys.fwd ? 1 : 0) - (keys.back ? .7 : 0) : 0, turn = run && !hold ? (keys.left ? 1 : 0) - (keys.right ? 1 : 0) : 0, flying = C.fly;
    G.act = !flying && !!(push || turn); G.fwd = push > 0; G.dir = push < 0 ? -1 : 1; G.turn = turn; if (turn) G.side = -turn; else if (G.act && Math.floor(G.stroke / 3) % 2 !== C.sw) { C.sw = Math.floor(G.stroke / 3) % 2; G.side = C.sw ? -1 : 1; }
    const was = G.stroke; if (G.act) G.stroke += dt / .72; const pull = G.stroke % 1 < .5 ? 1.45 : .5; if (G.act && Math.floor(was) !== Math.floor(G.stroke)) { burst(.13, 1700, .25); splash(G.x + rx * G.side * .9 + hx * .6, G.y + .1, G.s + rs * G.side * .9 + hs * .6, 6, 1.8, .05); }
    if (!flying) { const th = 2.5 * pull * (push || (turn ? .25 : 0)) * (G.air ? 1 : .65); G.vx += (hx * th + (fx - G.vx) * .8) * dt; G.vs += (hs * th + (fv - G.vs) * .8) * dt; }
    G.om += (turn * (flying ? .7 : 3.1 * (pull * .5 + .5)) - G.om * (flying ? .6 : 2) - (flying ? 0 : .5 * Math.sin(G.yaw - fyaw)) + (flying ? 0 : (noise(G.s * .2, time * .5) - .5) * R.amp(G.x, G.s) * 1.8)) * dt;
    G.yaw += G.om * dt; G.x += G.vx * dt; G.s = Math.max(4, G.s + G.vs * dt); G.bump -= dt;

    // rocks and banks
    G.free = Math.max(0, G.free - dt); if (Math.abs(G.s - G.pinS) > 1.5 || G.time - G.touch > 1) { G.pinS = G.s; G.pinT = G.time; } else if (G.time - G.pinT > 4) { G.free = 1.6; G.pinT = G.time; say('Slid off the rock'); }
    const cross = Math.abs(Math.sin(G.yaw - fyaw)), hit = (o, nx, ns, over, soft) => { G.x += nx * over; G.s += ns * over; const vn = G.vx * nx + G.vs * ns; if (vn >= 0) return; const j = -vn * (soft ? 1.05 : 1.25); G.vx += nx * j; G.vs += ns * j; G.om -= clamp(o * (nx * rx + ns * rs) * j * .3, -1.4, 1.4); const v = -vn;
      if (v > 1.2 && G.bump <= 0) { G.bump = .5; hurt(Math.min(18, (v - 1) * (soft ? 2 : 4))); splash(G.x - nx, G.y + .3, G.s - ns, 10 + v * 6 | 0, 2 + v * .7, .09); tone(110, .16, .35, 'square'); burst(.4, 700, .3); G.shake = Math.min(1.2, G.shake + v * .15); if (!soft && v > 2.8 && Math.random() < (hold ? .1 : .3)) tip(nx * rx + ns * rs > 0 ? 1 : -1); } };
    if (!flying) for (const o of [1.8, .6, -.6, -1.8]) { const px = G.x + hx * o, ps = G.s + hs * o; for (const r of R.near(ps)) { const dx = px - r.x, ds = ps - r.s, d = Math.hypot(dx, ds) || .01, over = r.r + .45 - d; if (over > 0 && !G.free) { G.touch = G.time; hit(o, dx / d, ds / d, over); } } }
    for (const o of [1.6, -1.6]) { const px = G.x + hx * o, ps = G.s + hs * o, u = px - R.cx(ps), lim = R.width(ps) / 2 - .5; if (Math.abs(u) > lim) { const q = -Math.sign(u), k = R.cdx(ps), m = Math.hypot(1, k); hit(o, q / m, -q * k / m, Math.abs(u) - lim, true); } }

    // the water under the boat, or the air
    const H = (f, r) => R.height(G.x + hx * f + rx * r, G.s + hs * f + rs * r, time), a = H(1.6, 0), b = H(-1.6, 0), mid = H(0, 0), c = H(0, .45), d = H(0, -.45), ty = (a + b + 2 * mid) / 4, slope = (ty - (G.ty ?? ty)) / dt; G.ty = ty;
    G.vy -= 9.8 * dt; const deep = ty - G.y; if (deep > -.05) G.vy += (Math.min(deep, 1.4) * 62 + 9.8 - (G.vy - clamp(slope, -5, 5)) * (deep > .4 ? 4.5 : 8)) * dt; G.y += G.vy * dt; if (G.y < ty - 1.7) { G.y = ty - 1.7; G.vy = Math.max(0, G.vy); }
    const next = R.drops.find(q => G.s < q.s + q.len + 14 && G.s > q.s - 1), gap = G.y - ty;
    if (!C.fly && gap > .8) { C.fly = true; C.y0 = G.y; C.h = next ? next.h : gap; G.vp *= .4; C.spin = (Math.random() < .5 ? -1 : 1) * (.7 + Math.random() * .6); }
    if (C.fly) { // the lip knocks the nose off line, so it has to be steered back
      C.y0 = Math.max(C.y0, G.y); const lean = mode === 'run' ? (keys.back ? 1 : 0) - (keys.fwd ? 1 : 0) : 0; G.vp += (lean * 4.6 - G.vp * 2.4 + C.spin) * dt; G.pitch = clamp(G.pitch + G.vp * dt, -1.55, .9); G.vr += (-G.roll * 6 - G.vr * 3) * dt; G.roll += G.vr * dt;
      if (gap < .12) { C.fly = false; const fall = C.y0 - G.y, v = -G.vy; if (fall > 1.8) land(fall, v, cross, hold); G.vy = -Math.min(v, 8.5); } }
    else { const want = clamp(Math.atan2(a - b, 3.2), -.55, .6), wr = clamp(Math.atan2(c - d, .9), -.5, .5); G.vp += ((want - G.pitch) * 34 - G.vp * 8) * dt; G.pitch += G.vp * dt; G.vr += ((wr * .8 + turn * -.06 - G.roll) * 40 - G.vr * 7) * dt; G.roll += G.vr * dt; }

    // waves, spray and mist
    const A = R.amp(G.x, G.s); G.rough -= dt; if (!C.fly && A > .4 && cross > .6 && G.rough <= 0) { G.rough = 1.6; if (Math.random() < A * (hold ? .15 : .55) + (G.air ? 0 : .2)) tip(1); else say('Sideways to the waves! Turn or hold on', true); }
    if (A > .25 && !C.fly && Math.random() < A * dt * 5) { splash(G.x + hx * 2.2, G.y + .2, G.s + hs * 2.2, 5 + A * 20 | 0, 1.4 + A * 2.6, .09); if (Math.random() < .5) wetLens(A * .4); }
    for (const q of R.drops) if (Math.abs(G.s - q.s) < 70 && Math.random() < dt * 85) { const e = q.s + q.len + Math.random() * 3.5, w = R.width(e) * (Math.random() - .5) * .95, keep = G.vs, k = Math.min(1, q.h / 14); G.vs = 0; splash(R.cx(e) + w, R.elev(e) + .2 + Math.random() * k * 2, e, 2, 1.8 + k * 4, .25 + k * .4); G.vs = keep; }

    // upside down: hold to roll. The river rolls you up in the end if you do not
    if (G.cap) { C.under += dt; if (!G.up) { G.cap = Math.min(1, G.cap + dt / .45); const go = mode === 'run' && keys.hold; G.right = clamp(G.right + (go ? 1 / .9 : C.under > 7 ? 1 : -.8) * dt, 0, 1); if (G.right >= 1 && G.cap >= 1) { G.up = true; burst(.6, 1100, .6); splash(G.x, G.y + .4, G.s, 50, 3.5, .14, 1.6); wetLens(1); say('Rolled back up'); tone(440, .15); tone(660, .25, .16, 'triangle', .1); } } else { G.cap = Math.max(0, G.cap - dt / .5); if (!G.cap) { G.right = 0; G.up = false; } } }
    const eyeUnder = G.cap ? smooth(.3, .8, G.cap) * .72 : clamp((deep - .75) * 2.5, 0, .85); $('dunk').style.opacity = eyeUnder.toFixed(2);

    for (const k of bagObjs) if (!k.done && Math.hypot(G.x - k.x, G.s - k.s) < 2.1 && !C.fly) { k.done = true; k.o.visible = false; G.bags++; G.score += 50; G.air = Math.min(100, G.air + 25); say('Repair kit. Canoe +25'); tone(300, .12, .2, 'sine'); tone(450, .2, .2, 'sine', .1); }
    const done = R.rapids[G.cleared]; if (done && G.s > done.to) { G.cleared++; G.score += 100; }
    R.rapids.forEach((r, i) => { if (i > G.rapid && G.s > r.from - 20) { G.rapid = i; sign(r.name, r.cls); } });
    for (const q of R.drops) if (G.s > q.s - 30 && G.s < q.s - 2 && G.call !== q) { G.call = q; say(`${q.h} metre waterfall! Go over straight`, true); sayT = 3; }
    if (G.s > R.FINISH && playing()) finish(true);
  }

  // the tilt gauge: line up the canoe with the green wedge while you fall
  function gauge() { const el = $('tilt'), up = on && C.fly && C.h > 1.8 && mode === 'run'; el.hidden = !up; if (!up) return; const i = ideal(C.h), p = (a, r) => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
    if (C.drawn !== C.h) { C.drawn = C.h; $('tiltz').setAttribute('d', `M0 0L${p(i - .22, 58)}A58 58 0 0 1 ${p(i + .22, 58)}Z`); $('tiltk').textContent = touch() ? 'Paddle: nose down. Back: nose up' : 'W: nose down. S: nose up'; }
    $('tiltb').setAttribute('transform', `rotate(${(-G.pitch * 57.3).toFixed(1)})`); $('tiltb').setAttribute('fill', Math.abs(-G.pitch - i) < .22 ? '#8fe0c4' : '#ffc81f'); }

  return { get on() { return on; }, get fly() { return !!C.fly; }, step, gauge, get stats() { return C; },
    // called by reset(): put the right boat on the water
    setup() { on = !!R.def.canoe; C = { fly: false, falls: 0, clean: 0, best: 0, sw: 0, under: 0 }; G.ty = undefined; G.call = null; document.body.classList.toggle('canoe', on); hull.visible = on; for (const o of raftParts) o.visible = !on; me.position.set(0, on ? .1 : .5, on ? .42 : 1.45); me.legs.position.y = on ? .13 : -.04; $('airl').textContent = on ? 'Canoe' : 'Raft air'; $('tilt').hidden = true; if (on) for (const m of mates) { m.out = m.lost = true; m.g.visible = false; } },
    pose(menu, e) { solo.visible = menu; if (menu) solo.arm.pose(...paddle(solo, 1, 0, 0, false), e, SH); },
    eye(v) { v.set(0, (cam.aspect < 1 ? 1.2 : 1.02) - (holding() ? .14 : 0), .62); },
    body() { return C.fly ? null : { x: G.x, s: G.s, yaw: G.yaw, vx: G.vx, vs: G.vs, vy: G.vy, l: 2.2, w: .45 }; },
    summary() { return `${C.clean} perfect ${C.clean === 1 ? 'dive' : 'dives'} in ${C.falls} ${C.falls === 1 ? 'landing' : 'landings'}. Longest fall ${C.best.toFixed(1)} m.`; } };
})();
