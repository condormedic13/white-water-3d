// Kayak mode (called canoe in the code): one person, a kayak and waterfalls. You leave the lip and fall freely; how you land depends on how far the nose is tilted down.
// Then the kayak goes under, deeper after a taller fall, and comes up bow first with a small hop.
const canoe = (() => {
  // the boat: a closed whitewater kayak with a cockpit and a spray skirt
  const hull = new THREE.Group(); { const L = 2.25, n = 44, m = 14, half = z => .33 * (1 - Math.abs(z / L) ** 2.3) + .012, mid = z => .1 + .27 * Math.abs(z / L) ** 2.5, tall = z => .2 * Math.sqrt(1 - Math.abs(z / L) ** 5) + .012;
    const at = (z, a) => { const c = Math.cos(a), s = Math.sin(a); return V(Math.sign(c) * Math.abs(c) ** .75 * half(z), mid(z) + Math.sign(s) * Math.abs(s) ** .85 * tall(z), z); };
    const skin = (from, to) => { const P = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const u = i / n * 2 - 1, p = at(Math.sin(u * Math.PI / 2) * L, lerp(from, to, j / m)); P.push(p.x, p.y, p.z); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + 1, c = a + m + 1, d = c + 1; I.push(a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
    const pale = mat('#f1ead8', { roughness: .35, side: 2 }), black = mat('#1f2528', { roughness: .8, side: 2 }), cord = mat('#f0dc1e', { roughness: .6 }), add = (g, m) => { const o = new THREE.Mesh(g, m); hull.add(o); return o; }, line = (pts, r, m) => add(tube(pts, r, 40), m);
    add(skin(0, Math.PI), new THREE.MeshPhysicalMaterial({ color: '#d63a26', roughness: .5, clearcoat: .5, clearcoatRoughness: .1, envMapIntensity: .55, side: 2 })); add(skin(Math.PI, Math.PI * 2), pale);
    for (const a of [0, Math.PI]) line([...Array(21)].map((_, i) => at((i / 10 - 1) * L * .995, a)), .011, black); // the seam
    for (const a of [1.2, Math.PI - 1.2]) line([...Array(12)].map((_, i) => at(-L * .93 + i * .165, a).add(V(0, .002, 0))), .01, pale); // racing stripes
    const X = (z0, z1) => { for (const q of [-1, 1]) line([...Array(9)].map((_, i) => at(lerp(z0, z1, i / 8), Math.PI / 2 + q * (i / 4 - 1) * .8).add(V(0, .006, 0))), .007, cord); }; X(-.95, -.55); X(1.25, 1.6); // deck cords
    for (const q of [-1, 1]) line([at(q * 2.02, Math.PI / 2), at(q * 2.1, Math.PI / 2).add(V(0, .06, 0)), at(q * 2.18, Math.PI / 2)], .012, black); // grab loops
    // cockpit rim, and the skirt that keeps the water out
    const oval = g => g.scale(.255, 1, .42).translate(0, 0, .52); add(oval(turned([[.96, .2], [.98, .335]], 40)), black); add(oval(turned([[1.0, .325], [1.07, .335], [1.0, .35]], 40)), black); add(oval(turned([[1.01, .348], [.9, .368], [.72, .375], [.001, .385]], 40)), mat('#2c3439', { roughness: .9, side: 2 }));
    add(turned([[.215, .372], [.19, .4], [.178, .47], [.001, .472]], 28).translate(0, 0, .6), black); shadowy(hull); }
  const solo = person('#2f6fd0', '#e08a1e', '#26305c', 0, 'solo'); solo.position.set(0, .24, .6); hull.add(solo);
  const raftParts = raft.children.filter(o => o !== me && o !== helm && !mates.some(m => m.g === o)); hull.visible = false; raft.add(hull);

  // under the water: murk in layers around the camera, the surface seen from below, and bubbles
  const under = new THREE.Group(); under.visible = false; scene.add(under);
  const seaV = `varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`, light = `vec3 murkCol(vec3 v){float u=v.y*.5+.5;vec3 c=mix(deep*.35,mix(deep,shallow,.45)*.85,smoothstep(.1,.75,u))+shallow*.4*pow(max(v.y,0.),2.);return c*(amb+sunC*.45);}`;
  const roof = new THREE.Mesh(new THREE.CircleGeometry(13, 40).rotateX(-Math.PI / 2), shader(seaV, `varying vec3 w;${light}void main(){vec2 p=w.xz;float a=abs(ns(p*1.1+vec2(t*.6,t*.4))+ns(p*1.9-vec2(t*.5,-t*.7))-1.),b=abs(ns(p*2.7+t*.9)+ns(p*3.6-t*.8)-1.);float web=pow(1.-min(1.,a*1.5),4.)*.75+pow(1.-min(1.,b*1.5),4.)*.4;vec3 v=normalize(w-cameraPosition);vec3 c=murkCol(v)+(shallow*.55+.3)*(amb*.7+sunC*.6)*web+haze*.35*smoothstep(.55,.95,v.y);gl_FragColor=vec4(c,1.);`, { side: 2, depthWrite: false, transparent: true })); roof.renderOrder = 10; under.add(roof);
  [[12, 1], [7.5, .55], [5, .4], [3.4, .28], [2.2, .16]].forEach(([r, al], i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), shader(seaV, `varying vec3 w;${light}void main(){vec3 v=normalize(w-cameraPosition);float up=smoothstep(.0,.9,v.y),ang=atan(v.x,v.z),ray=pow(max(0.,ns(vec2(ang*5.+t*.12,t*.25))*ns(vec2(ang*11.-t*.2,3.))),1.5)*up;vec3 c=murkCol(v)+shallow*ray*.5*sunC;gl_FragColor=vec4(c,${i ? al.toFixed(2) : `1.-.85*smoothstep(.25,.7,v.y)`});`, { side: 1, depthWrite: false, transparent: true })); m.renderOrder = 11 + i; under.add(m); });
  const NB = 170, bp = new Float32Array(NB * 3), ba = new Float32Array(NB * 2), bubG = new THREE.BufferGeometry(); bubG.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bubG.setAttribute('a', new THREE.BufferAttribute(ba, 2));
  const bub = new THREE.Points(bubG, shader(`attribute vec2 a;varying float al;void main(){vec4 q=viewMatrix*vec4(position,1.);al=clamp(a.x*2.,0.,1.)*smoothstep(.25,.7,-q.z)*exp(q.z*.16);gl_Position=projectionMatrix*q;gl_PointSize=min(a.y*620./max(-q.z,.3),46.);}`, `varying float al;void main(){vec2 p=gl_PointCoord-.5;float r=length(p)*2.;if(r>1.)discard;float rim=smoothstep(.55,.92,r)*(1.-smoothstep(.92,1.,r)),hi=smoothstep(.3,.0,length(p-vec2(-.17,-.17))*2.);gl_FragColor=vec4((shallow*.4+.6)*(amb+sunC*.4),al*(.12+.6*rim+.75*hi));`, { transparent: true, depthWrite: false })); bub.frustumCulled = false; bub.renderOrder = 20; under.add(bub); let bi = 0;
  const bubble = (n, spread) => { while (n--) { const i = bi = (bi + 1) % NB, f = Math.random() * 4.6 - 2.3; bp.set([G.x - Math.sin(G.yaw) * f + (Math.random() - .5) * spread, G.y - .2 + Math.random() * .7, -(G.s + Math.cos(G.yaw) * f) + (Math.random() - .5) * spread], i * 3); ba[i * 2] = .6 + Math.random() * 1.3; ba[i * 2 + 1] = .008 + .04 * Math.random() ** 3; } };
  function sea(dt) { // runs after the camera is placed
    const top = on && mode !== 'menu' ? R.height(cam.position.x, -cam.position.z, time) : -1e9, is = cam.position.y < top - .04; if (is !== !!C.wet) { C.wet = is; if (!is) { wetLens(1.3); drips.forEach(d => d.life += .4); } } under.visible = is; if (!is) return;
    for (const m of under.children) if (m !== bub) m.position.copy(cam.position); roof.position.y = Math.max(cam.position.y + .12, top); if (Math.random() < dt * 40) bubble(1, 1.1);
    for (let i = 0; i < NB; i++) if (ba[i * 2] > 0) { ba[i * 2] -= dt * .6; const k = i * 3, up = .9 + ba[i * 2 + 1] * 38; bp[k] += Math.sin(time * 5 + i) * .25 * dt; bp[k + 1] += up * dt; bp[k + 2] += (Math.cos(time * 4 + i) * .25 - G.vs) * dt; if (bp[k + 1] > top) ba[i * 2] = 0; } bubG.attributes.position.needsUpdate = bubG.attributes.a.needsUpdate = true; }

  let on = false, C = {}; const touch = () => document.body.classList.contains('touching');
  const ideal = h => .32 + .5 * clamp((h - 2) / 14, 0, 1); // the best nose-down angle: steeper for a longer fall
  const hurt = n => { if (G.cap) return; const had = G.air; G.air = Math.max(0, G.air - n); if (had && !G.air) { say('The kayak is swamped! It is slow and tips easily', true); sayT = 4; } };
  function tip(side) { if (G.cap) return; G.cap = .001; G.right = 0; G.up = false; G.flipSide = side || 1; G.swims++; C.under = 0; wetLens(1); burst(.7, 700, .8); say(touch() ? 'Upside down! Press Hold on to roll up' : 'Upside down! Hold Space to roll up', true); sayT = 6; }
  function land(fall, v, cross, hold) { const h = C.h || fall, err = Math.abs(-G.pitch - ideal(h)) + Math.max(0, cross - .4) * 1.2 - (hold ? .1 : 0), big = Math.min(1, fall / 14), deg = Math.round(-G.pitch * 57.3), hx = -Math.sin(G.yaw), hs = Math.cos(G.yaw);
    for (let k = 0; k < 3; k++) splash(G.x + hx * (k - 1), G.y + .3, G.s + hs * (k - 1), 40 + fall * 9 | 0, 3 + fall * .35, .14 + big * .12, 1.8); G.shake = Math.min(1.4, .3 + big); wetLens(.5 + big * 1.2); burst(Math.min(1, .4 + big), 900, .7 + big); tone(48, .5, .45, 'sine');
    G.vs *= .75; G.vx *= .7; C.dive = { u: 0, d: clamp(.75 + fall * .2, 1.2, 5) + Math.max(0, fall - 25) * .05, T: clamp(.95 + fall * .085, 1.1, 3) + Math.max(0, fall - 25) * .016, y: 0 }; C.deepest = Math.max(C.deepest, C.dive.d); bubble(NB, 2); C.falls++; C.best = Math.max(C.best, fall);
    const m = fall.toFixed(fall < 10 ? 1 : 0) + ' m';
    if (err < .22) { const p = Math.round(fall * 60) + 100; G.score += p; C.clean++; say(`Perfect dive, ${m} +${p}`); tone(659, .15); tone(880, .15, .15, 'triangle', .09); tone(1175, .35, .15, 'triangle', .18); }
    else if (err < .48) { const p = Math.round(fall * 30) + 50; G.score += p; say(`Good landing, ${m} +${p}`); tone(523, .15); tone(784, .3, .15, 'triangle', .1); }
    else { const flat = -G.pitch < ideal(h); hurt((err < .8 ? 5 : 10) + fall * (err < .8 ? .8 : 1.5)); if (err >= .8 || Math.random() < (hold ? .2 : .45) + (G.air ? 0 : .3)) tip(Math.sin(G.yaw) > 0 ? 1 : -1); else { say(cross > .75 ? `Sideways landing, ${m}` : flat ? `Too flat, ${m}. Tilt further down` : `Too steep, ${m}. Ease off sooner`, true); sayT = 3.5; } } }

  function step(dt) {
    G.time += dt; time += dt; Water.run(R, dt, G.s); G.wet = true; const [fx, fv, spin] = afloat(1.5, .35), fyaw = Math.atan2(-fx, fv), hx = -Math.sin(G.yaw), hs = Math.cos(G.yaw), rx = hs, rs = -hx, run = mode === 'run' && !G.cap, hold = G.hold = run && !!keys.hold;
    const push = run && !hold ? (keys.fwd ? 1 : 0) - (keys.back ? .7 : 0) : 0, turn = run && !hold ? (keys.left ? 1 : 0) - (keys.right ? 1 : 0) : 0, flying = C.fly, dv = C.dive;
    G.act = !flying && !!(push || turn); G.fwd = push > 0; G.dir = push < 0 ? -1 : 1; G.turn = turn;
    const was = G.stroke; if (G.act) G.stroke += dt / .72; G.side = turn || (Math.floor(G.stroke) % 2 ? -1 : 1); const pull = .975 + .6 * Math.sin(G.stroke % 1 * 2 * Math.PI); if (G.act && Math.floor(was) !== Math.floor(G.stroke)) { burst(.13, 1700, .25); splash(G.x + rx * G.side * .9 + hx * .6, G.y + .1, G.s + rs * G.side * .9 + hs * .6, 6, 1.8, .05); }
    if (!flying) { const th = 2.5 * pull * (push || (turn ? .25 : 0)) * (G.air ? 1 : .65) * (dv ? .35 : 1); G.vx += (hx * th + (fx - G.vx) * .8) * dt; G.vs += (hs * th + (fv - G.vs) * .8) * dt; }
    G.om += (turn * (flying ? .7 : 3.1 * (pull * .5 + .5)) - G.om * (flying ? .6 : 2) - (flying ? 0 : .5 * Math.sin(G.yaw - fyaw)) + (flying ? 0 : spin * 1.2)) * dt;
    G.yaw += G.om * dt; G.x += G.vx * dt; G.s = Math.max(4, G.s + G.vs * dt); G.bump -= dt;

    // rocks and banks
    G.free = Math.max(0, G.free - dt); if (Math.abs(G.s - G.pinS) > 1.5 || G.time - G.touch > 1) { G.pinS = G.s; G.pinT = G.time; } else if (G.time - G.pinT > 4) { G.free = 1.6; G.pinT = G.time; say('Slid off the rock'); }
    const cross = Math.abs(Math.sin(G.yaw - fyaw)), hit = (o, nx, ns, over, soft) => { G.x += nx * over; G.s += ns * over; const vn = G.vx * nx + G.vs * ns; if (vn >= 0) return; const j = -vn * (soft ? 1.05 : 1.25); G.vx += nx * j; G.vs += ns * j; G.om -= clamp(o * (nx * rx + ns * rs) * j * .3, -1.4, 1.4); const v = -vn;
      if (v > 1.2 && G.bump <= 0) { G.bump = .5; hurt(Math.min(18, (v - 1) * (soft ? 2 : 4))); splash(G.x - nx, G.y + .3, G.s - ns, 10 + v * 6 | 0, 2 + v * .7, .09); tone(110, .16, .35, 'square'); burst(.4, 700, .3); G.shake = Math.min(1.2, G.shake + v * .15); if (!soft && v > 2.8 && Math.random() < (hold ? .1 : .3)) tip(nx * rx + ns * rs > 0 ? 1 : -1); } };
    if (!flying) for (const o of [1.8, .6, -.6, -1.8]) { const px = G.x + hx * o, ps = G.s + hs * o; for (const r of R.near(ps)) { const dx = px - r.x, ds = ps - r.s, d = Math.hypot(dx, ds) || .01, over = r.r + .45 - d; if (over > 0 && !G.free) { G.touch = G.time; hit(o, dx / d, ds / d, over); } } }
    for (const o of [1.6, -1.6]) { const px = G.x + hx * o, ps = G.s + hs * o, u = px - R.cx(ps), lim = R.width(ps) / 2 - .5; if (Math.abs(u) > lim) { const q = -Math.sign(u), k = R.cdx(ps), m = Math.hypot(1, k); hit(o, q / m, -q * k / m, Math.abs(u) - lim, true); } }

    // the water under the boat, or the air
    const H = (f, r) => R.height(G.x + hx * f + rx * r, G.s + hs * f + rs * r, time), a = H(1.6, 0), b = H(-1.6, 0), mid = H(0, 0), c = H(0, .45), d = H(0, -.45), ty = (a + b + 2 * mid) / 4, slope = (ty - (G.ty ?? ty)) / dt; G.ty = ty; if (!flying && !dv) slide(a - b, c - d, 3.2, .9, hx, hs, dt);
    G.vy -= 9.8 * dt; const deep = ty - G.y; if (dv) { // under water: down fast, then up faster and faster until it pops out. Paddling forward gets you up sooner
      dv.u = Math.min(1, dv.u + dt / dv.T * (push > 0 && dv.u > .28 ? 1.45 : 1)); const k = dv.u < .28 ? Math.sin(dv.u / .28 * Math.PI / 2) : 1 - ((dv.u - .28) / .72) ** 2, y = dv.d * k; G.vy = 0; G.y += (ty - y - G.y) * Math.min(1, dt * 14);
      if (!dv.bow && dv.u > .5 && y < Math.sin(G.pitch) * 2.3) { dv.bow = true; splash(G.x + hx * 2, ty + .3, G.s + hs * 2, 60, 4.5, .15, 1.3); burst(.5, 1500, .5); }
      if (dv.u >= 1) { C.dive = null; C.hop = 1; G.vy = 2.4 + Math.min(5, dv.d) * .24; splash(G.x + hx, G.y + .4, G.s + hs, 70, 4, .16, 2.2); splash(G.x - hx, G.y + .3, G.s - hs, 40, 3, .14, 1.8); burst(.6, 1300, .7); G.shake = Math.min(1, G.shake + .25); } }
    else if (deep > -.05) G.vy += (Math.min(deep, 1.4) * 62 + 9.8 - (G.vy - clamp(slope, -5, 5)) * (deep > .4 ? 4.5 : 8)) * dt; G.y += G.vy * dt; if (!C.dive && !dv && G.y < ty - 1.7) { G.y = ty - 1.7; G.vy = Math.max(0, G.vy); }
    const next = R.drops.find(q => G.s < q.s + q.len + 14 && G.s > q.s - 1), gap = G.y - ty;
    if (!C.fly && !C.dive && !C.hop && gap > .8) { C.fly = true; C.y0 = G.y; C.h = next ? next.h : gap; G.vp *= .4; C.spin = (Math.random() < .5 ? -1 : 1) * (.7 + Math.random() * .6); }
    if (C.fly) { // the lip knocks the nose off line, so it has to be steered back
      C.y0 = Math.max(C.y0, G.y); const lean = mode === 'run' ? (keys.back ? 1 : 0) - (keys.fwd ? 1 : 0) : 0; G.vp += (lean * 4.6 - G.vp * 2.4 + C.spin) * dt; G.pitch = clamp(G.pitch + G.vp * dt, -1.55, .9); G.vr += (-G.roll * 6 - G.vr * 3) * dt; G.roll += G.vr * dt;
      if (gap < .12) { C.fly = false; const fall = C.y0 - G.y, v = -G.vy; if (fall > 1.8) land(fall, v, cross, hold); G.vy = -Math.min(v, 8.5); } }
    else { const want = dv ? (dv.u < .22 ? G.pitch * .85 : smooth(.3, .7, dv.u) * lerp(.36, .66, Math.min(1, (dv.d - 1.2) / 3.8))) : C.hop ? lerp(-.04, .5, Math.max(0, C.hop - .35) / .65) : clamp(Math.atan2(a - b, 3.2), -.55, .6), wr = clamp(Math.atan2(c - d, .9), -.5, .5); G.vp += ((want - G.pitch) * 34 - G.vp * 8) * dt; G.pitch += G.vp * dt; G.vr += ((wr * .8 + turn * -.06 - G.roll) * 40 - G.vr * 7) * dt; G.roll += G.vr * dt; }

    if (C.hop) { const was = C.hop; C.hop = Math.max(0, C.hop - dt / 1.1); if (was > .45 && C.hop <= .45) { splash(G.x + hx * 1.8, G.y + .2, G.s + hs * 1.8, 40, 2.6, .12, 1.3); burst(.35, 900, .4); } }
    // waves, spray and mist
    const A = R.amp(G.x, G.s); G.rough -= dt; if (!C.fly && !dv && A > .4 && cross > .6 && G.rough <= 0) { G.rough = 1.6; if (Math.random() < A * (hold ? .15 : .55) + (G.air ? 0 : .2)) tip(1); else say('Sideways to the waves! Turn or hold on', true); }
    if (A > .25 && !C.fly && !dv && Math.random() < A * dt * 5) { splash(G.x + hx * 2.2, G.y + .2, G.s + hs * 2.2, 5 + A * 20 | 0, 1.4 + A * 2.6, .09); if (Math.random() < .5) wetLens(A * .4); }
    for (const q of R.drops) if (Math.abs(G.s - q.s) < 70 && Math.random() < dt * 85) { const e = q.s + q.len + Math.random() * 3.5, w = R.width(e) * (Math.random() - .5) * .95, keep = G.vs, k = Math.min(1, q.h / 14); G.vs = 0; splash(R.cx(e) + w, R.elev(e) + .2 + Math.random() * k * 2, e, 2, 1.8 + k * 4, .25 + k * .4); G.vs = keep; }

    // upside down: hold to roll. The river rolls you up in the end if you do not
    if (G.cap) { C.under += dt; if (!G.up) { G.cap = Math.min(1, G.cap + dt / .45); const go = mode === 'run' && keys.hold; G.right = clamp(G.right + (go ? 1 / .9 : C.under > 7 ? 1 : -.8) * dt, 0, 1); if (G.right >= 1 && G.cap >= 1) { G.up = true; burst(.6, 1100, .6); splash(G.x, G.y + .4, G.s, 50, 3.5, .14, 1.6); wetLens(1); say('Rolled back up'); tone(440, .15); tone(660, .25, .16, 'triangle', .1); } } else { G.cap = Math.max(0, G.cap - dt / .5); if (!G.cap) { G.right = 0; G.up = false; } } }
    if (C.dive && Math.random() < dt * 30) bubble(1, 1.4);

    for (const k of bagObjs) if (!k.done && Math.hypot(G.x - k.x, G.s - k.s) < 2.1 && !C.fly) { k.done = true; k.o.visible = false; G.bags++; G.score += 50; G.air = Math.min(100, G.air + 25); say('Repair kit. Kayak +25'); tone(300, .12, .2, 'sine'); tone(450, .2, .2, 'sine', .1); }
    const done = R.rapids[G.cleared]; if (done && G.s > done.to) { G.cleared++; G.score += 100; }
    R.rapids.forEach((r, i) => { if (i > G.rapid && G.s > r.from - 20) { G.rapid = i; sign(r.name, r.cls); } });
    for (const q of R.drops) if (G.s > q.s - 30 && G.s < q.s - 2 && G.call !== q) { G.call = q; say(`${q.h} metre waterfall! Go over straight`, true); sayT = 3; }
    if (G.s > R.FINISH && playing()) finish(true);
  }

  // the tilt gauge: line up the kayak with the green wedge while you fall
  // the red warning: one second, just before the big fall
  function risk() { const q = R.def.warn && R.drops.at(-1); if (on && q && mode === 'run' && !C.warned && G.s > q.s - 12 && G.s < q.s + 2) C.warned = G.time; $('risk').hidden = !(on && mode === 'run' && C.warned && G.time - C.warned < 1); }
  function gauge() { risk(); const el = $('tilt'), up = on && C.fly && C.h > 1.8 && mode === 'run'; el.hidden = !up; if (!up) return; const i = ideal(C.h), p = (a, r) => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
    if (C.drawn !== C.h) { C.drawn = C.h; $('tiltz').setAttribute('d', `M0 0L${p(i - .22, 58)}A58 58 0 0 1 ${p(i + .22, 58)}Z`); $('tiltk').textContent = touch() ? 'Paddle: nose down. Back: nose up' : 'W: nose down. S: nose up'; }
    $('tiltb').setAttribute('transform', `rotate(${(-G.pitch * 57.3).toFixed(1)})`); $('tiltb').setAttribute('fill', Math.abs(-G.pitch - i) < .22 ? '#8fe0c4' : '#ffc81f'); }

  return { hull, solo, get on() { return on; }, tint(c) { hull.children[0].material.color.set(c || '#d63a26'); }, get fly() { return !!C.fly; }, get dive() { return !!C.dive || C.hop > 0; }, step, gauge, sea, get stats() { return C; },
    // called by reset(): put the right boat on the water
    setup() { on = !!R.def.canoe; C = { fly: false, dive: null, hop: 0, deepest: 0, falls: 0, clean: 0, best: 0, under: 0 }; G.ty = undefined; G.call = null; document.body.classList.toggle('canoe', on); $('risk').hidden = true; hull.visible = on; for (const o of raftParts) o.visible = !on; me.position.set(0, on ? .1 : .5, on ? .42 : 1.45); me.legs.visible = !on; $('airl').textContent = on ? 'Kayak' : 'Raft air'; $('tilt').hidden = true; if (on) for (const m of mates) { m.out = m.lost = true; m.g.visible = false; } },
    pose(menu, e) { solo.visible = menu; if (menu) solo.arm.oar(...twin(1, 0, 0, false), e, SH); },
    eye(v) { v.set(0, (cam.aspect < 1 ? 1.2 : 1.02) - duck * .14, .62); },
    body() { return C.fly || C.dive && C.dive.u > .12 ? null : { x: G.x, s: G.s, yaw: G.yaw, vx: G.vx, vs: G.vs, vy: G.vy, l: 2.2, w: .45 }; },
    summary() { return `${C.clean} perfect ${C.clean === 1 ? 'dive' : 'dives'} in ${C.falls} ${C.falls === 1 ? 'landing' : 'landings'}. Longest fall ${C.best.toFixed(1)} m${C.deepest ? `, deepest plunge ${C.deepest.toFixed(1)} m` : ''}.`; } };
})();
