// Flying water. Every droplet has a speed, a size and a share of real water. Gravity and air drag move it, it bounces off rocks
// and boats, and when it lands it gives its water and its push back to the river (Water.add), which makes the ripples.
// Droplets leave the river in four ways: a wave breaks, water runs over a ledge, a hull slaps the surface, or something splashes.
// The finest ones become mist, which hardly falls and drifts on the air. A few thousand stand in for millions, so each one is a clump.
const COARSE_SPRAY = matchMedia('(pointer:coarse)').matches, NP = COARSE_SPRAY ? 1400 : 3200, NM = NP * .12 | 0; // the first NM are mist
const sp = { p: new Float32Array(NP * 3), v: new Float32Array(NP * 3), a: new Float32Array(NP * 2), l: new Float32Array(NP), k: new Float32Array(NP), t: new Float32Array(NP), i: NM, m: 0 }, spG = new THREE.BufferGeometry();
spG.setAttribute('position', new THREE.BufferAttribute(sp.p, 3).setUsage(THREE.DynamicDrawUsage)); spG.setAttribute('a', new THREE.BufferAttribute(sp.a, 2).setUsage(THREE.DynamicDrawUsage)); // a = how solid it looks, size (below 0 for mist)
spG.setAttribute('vel', new THREE.BufferAttribute(sp.v, 3).setUsage(THREE.DynamicDrawUsage));
// each clump is drawn as a scatter of tiny drops, drawn out along the way it is flying
const spray = new THREE.Points(spG, shader(`attribute vec2 a;attribute vec3 vel;uniform vec3 ride;varying float al,soft,id;varying vec2 dir;varying float str;void main(){if(a.x<=0.){gl_Position=vec4(0.,0.,9.,1.);gl_PointSize=0.;return;}vec4 q=viewMatrix*vec4(position,1.);soft=step(a.y,0.);id=fract(float(gl_VertexID)*.618);al=a.x*smoothstep(.3,1.2,-q.z);gl_Position=projectionMatrix*q;
 vec2 m=(viewMatrix*vec4(vel-ride,0.)).xy;float sp=length(m);dir=sp>.01?m/sp:vec2(0.,1.);dir.y=-dir.y;str=1.+min(2.2,sp*.22);float px=abs(a.y)*mix(3.4,1.,soft)*700./max(-q.z,.3);al*=min(1.,px/3.);gl_PointSize=clamp(px,3.,mix(120.,130.,soft));}`,
  `uniform sampler2D nT;varying float al,soft,id;varying vec2 dir;varying float str;float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+id*61.)*43758.5);}
void main(){vec2 p=gl_PointCoord-.5;float r=length(p),k;if(soft>.5)k=smoothstep(.5,0.,r)*(.6+.8*texture2D(nT,p*.35+id).r);
 else{vec2 q=vec2(dot(p,vec2(dir.y,-dir.x)),dot(p,dir)/str)*9.;vec2 c=floor(q),f=q-c;k=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),g=c+o;float n=h1(g),z=.12+.34*fract(n*7.3);vec2 e=o+vec2(fract(n*13.1),fract(n*29.7))-f;float in_=1.-smoothstep(1.2,4.2,length(g*vec2(1.,str))+n*1.6);k=max(k,in_*smoothstep(z,z*.45,length(e)));}
  k=max(k,.2*smoothstep(.4,0.,r));}
 k*=al;if(k<.012)discard;gl_FragColor=vec4(vec3(.93,.97,.97)*(amb+sunC*.45),k);`, { transparent: true, depthWrite: false }));
spray.frustumCulled = false; spray.renderOrder = 6; scene.add(spray);
const wetHere = wetLens; // the camera on this device only; net.js replaces wetLens with one that friends in your raft see too

const Spray = (() => {
  const rnd = () => Math.random(), mid = () => Math.random() - .5; let odd = 0, hits = 0, wait = 0, live = 0;
  function drop(x, y, s, vx, vy, vs, size, litres) { let i = sp.i + 1; if (i >= NP) i = NM; sp.i = i; sp.p[i * 3] = x; sp.p[i * 3 + 1] = y; sp.p[i * 3 + 2] = -s; sp.v[i * 3] = vx; sp.v[i * 3 + 1] = vy; sp.v[i * 3 + 2] = -vs; sp.a[i * 2] = .82; sp.a[i * 2 + 1] = size; sp.l[i] = litres; sp.t[i] = 0;
    sp.k[i] = .0045 / Math.max(.03, size) * (.7 + rnd()); } // drag: small drops are slowed far more than big ones
  function mist(x, y, s, vx, vy, vs, size, a = .22) { const i = sp.m = (sp.m + 1) % NM; sp.p[i * 3] = x; sp.p[i * 3 + 1] = y; sp.p[i * 3 + 2] = -s; sp.v[i * 3] = vx; sp.v[i * 3 + 1] = vy; sp.v[i * 3 + 2] = -vs; sp.a[i * 2] = a; sp.a[i * 2 + 1] = -size; sp.l[i] = 0; sp.t[i] = 0; sp.k[i] = a; }

  // 1. waves that break: the crest is thrown up as high as the step in the water allows, and tumbles down the front
  const c = {}; let owe = 0;
  function crests(dt) { owe += dt * (COARSE_SPRAY ? 1500 : 3400); for (; owe >= 1; owe--) { if (!Water.probe(G.s - 14, G.s + 58, c)) continue; const near = Math.abs(c.s - G.s) < 26; if (rnd() > (c.b - .8) * .5) continue; const steep = Math.hypot(c.gx, c.gs), H = Math.min(1.6, steep * 1.1 + .08), up = Math.sqrt(19.6 * H), roll = Math.sqrt(9.8 * H) * .45 / Math.max(.2, steep);
      const n = near ? 2 : 1; for (let k = 0; k < n; k++) { const l = .4 + rnd() * .8; drop(c.x, c.y + .04, c.s, c.u * .9 - c.gx * roll + mid() * up * .4, Math.max(0, Math.min(2, c.up)) + up * (.22 + .6 * rnd() * rnd()), c.v * .9 - c.gs * roll + mid() * up * .4, .03 + .05 * rnd() * (.6 + H), l); Water.add(c.x, c.s, -l); }
      if (rnd() < .05 * H) mist(c.x, c.y + .3, c.s, c.u * .5, .4, c.v * .5, .5 + H * .5, .1); } }

  // 2. water running over a ledge: from here on it is a sheet of falling clumps, not part of the surface any more
  let fell = 0;
  function falls(dt) { for (const q of R.drops) { const d = q.s - G.s; if (q.h < .9 || d < -70 || d > 75) continue; const T = Math.sqrt(2 * q.h / 9.8), rate = Math.min(90 + q.h * 45, NP * .42 / T) * (COARSE_SPRAY ? .7 : 1); fell += rate * dt; for (; fell >= 1; fell--) { const s = q.s + .2 + rnd() * Math.min(.5, q.len * .15), w = Math.min(R.width(s), R.width(q.s + q.len)) * .92, x = R.cx(s) + mid() * w, y = Water.level(x, s); if (y === null) continue; const f = R.flow(x, s), j = 1 + mid() * .3, l = 1 + rnd() * 2;
        drop(x, y + .05, s, f[0] + mid() * .5, .2 + rnd() * .5, Math.max(1, f[1]) * j, .06 + rnd() * (.1 + Math.min(.22, q.h * .014)), l); Water.add(x, s, -l); } } }

  // 3. hulls: where a boat's edge meets the water faster than the water can get out of the way
  const was = new Map(), PT = [[1, 0], [.82, .8], [.82, -.8], [-.95, 0]];
  function hulls(list, dt) { for (const b of list) { if (b.y === undefined) continue; const hx = -Math.sin(b.yaw), hs = Math.cos(b.yaw), sp_ = Math.sin(b.pitch || 0); PT.forEach(([f, r], n) => { const x = b.x + hx * f * b.l + hs * r * b.w, s = b.s + hs * f * b.l - hx * r * b.w, y = b.y + sp_ * f * b.l, lev = Water.level(x, s), key = (b.id || '') + n, old = was.get(key); if (lev === null) { was.delete(key); return; } const im = lev - y; was.set(key, im); if (old === undefined) return;
        const slap = Math.min(7, (im - old) / dt), fl = R.flow(x, s), run = Math.max(0, (b.vx - fl[0]) * hx * f + (b.vs - fl[1]) * hs * f - 1.3), hard = im > -.12 ? Math.max(0, slap - .75) + run * .5 : 0; if (hard <= 0) return;
        let m = hard * hard * 48 * dt * (b.w > .8 ? 1.5 : 1); m = Math.min(15, Math.floor(m) + (rnd() < m % 1 ? 1 : 0)); for (let k = 0; k < m; k++) { const l = .2 + rnd() * .5, up = (.8 + 1.05 * hard) * (.35 + .75 * rnd()), out = (.4 + .45 * hard) * rnd(), side = r || Math.sign(mid()); drop(x + mid() * .5, lev + .06, s + mid() * .5, lerp(fl[0], b.vx, .6) + hs * side * out + hx * out * .5, Math.min(6.5, up), lerp(fl[1], b.vs, .6) - hx * side * out + hs * out * .5, .025 + .06 * rnd(), l); Water.add(x, s, -l); }
        if (m > 9) mist(x, lev + .3, s, b.vx * .7, .9, b.vs * .7, .9, .07); }); } }

  // everything in the air, one step further
  function move(dt) { odd ^= 1; live = 0; const P = sp.p, Q = sp.v, A = sp.a, fly = Math.exp(-dt * .5), cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, hx = -Math.sin(G.yaw), hs = Math.cos(G.yaw), wide = canoe.on ? .35 : .95, long = canoe.on ? 1.9 : 2.1, deck = G.y + (canoe.on ? .3 : .48);
    for (let i = 0; i < NM; i++) if (A[i * 2] > 0) { const k = i * 3; live++; sp.t[i] += dt; Q[k] *= fly; Q[k + 1] += (-.35 - Q[k + 1]) * dt * .9; Q[k + 2] *= fly; P[k] += Q[k] * dt; P[k + 1] += Q[k + 1] * dt; P[k + 2] += Q[k + 2] * dt; A[i * 2 + 1] -= dt * .55; A[i * 2] = sp.k[i] * Math.min(1, sp.t[i] * 5) * (1 - sp.t[i] / 3.2); if (sp.t[i] <= 0) A[i * 2] = .001; }
    let kids = 60; for (let i = NM; i < NP; i++) { if (A[i * 2] <= 0) continue; live++; const k = i * 3, v = Math.sqrt(Q[k] ** 2 + Q[k + 1] ** 2 + Q[k + 2] ** 2), f = 1 / (1 + sp.k[i] * v * dt); Q[k] *= f; Q[k + 1] = Q[k + 1] * f - 9.8 * dt; Q[k + 2] *= f; P[k] += Q[k] * dt; P[k + 1] += Q[k + 1] * dt; P[k + 2] += Q[k + 2] * dt; sp.t[i] += dt;
      if ((i & 1) !== odd) continue; const x = P[k], y = P[k + 1], s = -P[k + 2], dx = x - G.x, ds = s - G.s;
      if (dx * dx + ds * ds < 25) { // near your boat: into your face, or off the deck
        const ex = x - cx, ey = y - cy, ez = P[k + 2] - cz; if (ex * ex + ey * ey + ez * ez < .8) { hits += Math.min(2, A[i * 2 + 1] * 14); A[i * 2] = 0; continue; }
        const l = dx * hx + ds * hs, w = dx * hs - ds * hx; if (Math.abs(l) < long && Math.abs(w) < wide && y < deck && y > deck - .6 && Q[k + 1] < 0) { if (sp.l[i] < 0) { A[i * 2] = 0; continue; } P[k + 1] = deck; Q[k] = G.vx + (hs * w * 1.2 + mid()) * .8; Q[k + 1] *= -.22; Q[k + 2] = -(G.vs + (-hx * w * 1.2 + mid()) * .8); A[i * 2 + 1] *= .6; sp.l[i] = -1; continue; } }
      let lev = Water.level(x, s); if (lev === null) { if (sp.t[i] > .15 && (y < R.elev(s) + .1 || sp.t[i] > 9)) A[i * 2] = 0; continue; }
      if (y < lev + 1.6) for (const r of R.near(s)) { const rx = x - r.x, rs = s - r.s, d = Math.hypot(rx, rs) || .01; if (d < r.r * .85 && y < lev + r.h * (1 - (d / r.r) ** 2) && sp.l[i] >= 0) { const vn = (Q[k] * rx - Q[k + 2] * rs) / d; if (vn < 0) { Q[k] -= 1.35 * vn * rx / d; Q[k + 2] += 1.35 * vn * rs / d; Q[k + 1] = Math.abs(Q[k + 1]) * .3 + .5; } break; } }
      if (y > lev || sp.t[i] < .05) continue; const hit = -Q[k + 1]; if (sp.l[i] > 0) Water.add(x, s, sp.l[i], Q[k], -Q[k + 2]); A[i * 2] = 0;
      if (hit > 4.2 && kids > 0) { const E = Math.min(1, hit / 16), n = rnd() < .35 + E * .5 ? 1 : 0, z0 = A[i * 2 + 1]; for (let q = 0; q < n; q++, kids--) drop(x, lev + .05, s, Q[k] * .3 + mid() * hit * .3, hit * (.14 + .22 * rnd()), -Q[k + 2] * .3 + mid() * hit * .3, Math.max(.03, z0 * .55), 0); // it lands hard: the pool splashes back
        if (rnd() < .05 + E * .14) mist(x, lev + .4, s, Q[k] * .2 + mid() * 2 * E, .6 + E * 2.2 * rnd(), -Q[k + 2] * .25 + mid() * 2 * E, .7 + E * 1.7, .13 + E * .09); } }
    spG.attributes.position.needsUpdate = spG.attributes.a.needsUpdate = spG.attributes.vel.needsUpdate = true; U.ride.value.set(G.vx * .8, 0, -G.vs * .8);
    if ((wait -= dt) <= 0) { wait = .22; if (hits > .8 && mode !== 'menu') wetHere(Math.min(.6, .08 + hits * .035)); hits = 0; } }

  return { drop, mist, get live() { return live; }, step(dt, bodies) { if (mode !== 'menu' || (odd & 1)) crests(mode === 'menu' ? dt * .6 : dt); falls(dt); hulls(bodies, dt); move(dt); }, clear() { sp.a.fill(0); was.clear(); hits = 0; } };
})();

// a splash made by something the simulation does not know about: a paddle, a person, a hard landing. Water jumps out, a dent stays behind
function splash(x, y, s, n, v, size = .1, spread = .6) { const r = .7 + Math.min(1.3, n * .02), dent = n > 4 ? Math.min(.3, n * v * .001) : 0, m = Math.min(n, 420), l = dent * 1570 * r * r / m; if (dent) Water.poke(x, s, -dent, Math.min(.8, n * .02), r);
  for (let k = 0; k < m; k++) { const q = Math.random(); Spray.drop(x + (Math.random() - .5) * spread, y, s + (Math.random() - .5) * spread, (Math.random() - .5) * v + G.vx * .3, v * (.25 + .95 * q), (Math.random() - .5) * v + G.vs * .55, size * (.25 + .5 * Math.random()), l); if (n > 14 && k % 16 === 0) Spray.mist(x + (Math.random() - .5) * spread, y + .2, s, (Math.random() - .5) * v * .6, v * .3 * q, G.vs * .5 + (Math.random() - .5) * v * .6, size * 5 + .3, .16); } }
