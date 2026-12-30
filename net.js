// Playing with friends. One player's browser hosts the room; the others connect to it directly (WebRTC, introduced by PeerJS).
// Same raft: the host runs the physics, guests send their paddling and get the result back.
// Separate rafts, or canoes: everyone runs their own boat and sends its position about 15 times a second.
const net = { on: false, crew: false, guest: false, racing: false, seat: null, t0: 0 };
(() => {
  const MAX = 4, PRE = 'whitewater3d-', ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ', HUES = ['#f0b81a', '#3aa0dd', '#de4a33', '#5bb040'];
  const num = (v, lo, hi) => Number.isFinite(v) ? clamp(v, lo, hi) : lo, clean = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 12) || 'Paddler', now = () => performance.now();
  let peer = null, host = null, conns = new Map(), room = null, myId = null, racers = [], ready = new Set(), readyT = 0, others = new Map(), snap = null, events = [], sendT = 0, count = -1, mute = false, tries = 0, heard = 0;
  const isHost = () => net.on && !host, NPC = mates.map(m => m.name);
  const bits = k => (k.left ? 1 : 0) | (k.right ? 2 : 0) | (k.fwd ? 4 : 0) | (k.back ? 8 : 0) | (k.hold ? 16 : 0);
  const msg = t => { $('fmsg').textContent = t || ''; };
  const toAll = (d, but) => { for (const [id, c] of conns) if (id !== but && c.open) c.send(d); }, toHost = d => { if (host?.open) host.send(d); };

  /* ---------- the room ---------- */
  const lib = () => self.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'; s.onload = ok; s.onerror = () => { s.remove(); no(); }; document.head.append(s); });
  const myName = () => { const n = clean($('fname').value); try { localStorage.setItem('rivers.name', n); } catch { } return n; };
  function busy(on) { for (const id of ['fmake', 'fgo']) $(id).disabled = on; }
  function shut(text) { const was = net.racing; const p = peer; peer = host = null; conns.clear(); try { p?.destroy(); } catch { } room = null; myId = null; racers = []; net.on = false; seats(); clearOthers(); net.on = net.crew = net.guest = net.racing = false; labels(); busy(false); paint(); msg(text);
    if (was && mode !== 'menu') { if (text) say(text, true); if (snap) net.lobby(); } snap = null; }
  async function make() { audio(); busy(true); msg('Making a room'); const name = myName(); try { await lib(); } catch { busy(false); return msg('Could not load the multiplayer part. Check your connection and try again.'); }
    const code = [...Array(5)].map(() => ABC[Math.random() * ABC.length | 0]).join(''), p = peer = new self.Peer(PRE + code, self.PEER_OPTS || {});
    p.on('open', () => { if (peer !== p || room) return; busy(false); net.on = true; myId = 'host'; room = { code, river: R.def.id, crew: !R.def.canoe, racing: false, players: [{ id: 'host', name, slot: 0 }] }; msg(''); paint(); });
    p.on('connection', c => { c.on('data', d => { try { fromGuest(c, d); } catch { } }); c.on('close', () => gone(c)); c.on('error', () => gone(c)); c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') gone(c); }); });
    p.on('disconnected', () => { if (peer === p) setTimeout(() => { if (peer === p && !p.destroyed && p.disconnected) p.reconnect(); }, 2000); });
    p.on('error', e => { if (peer !== p) return; if (e.type === 'unavailable-id' && !room && tries++ < 4) { peer = null; p.destroy(); make(); } else if (!room) shut('Could not make a room. Check your connection and try again.'); }); }
  async function join() { audio(); const code = $('fcode').value.toUpperCase().replace(/[^A-Z]/g, ''), name = myName(); if (code.length !== 5) return msg('Room codes have 5 letters.'); busy(true); msg('Joining ' + code); try { await lib(); } catch { busy(false); return msg('Could not load the multiplayer part. Check your connection and try again.'); }
    const p = peer = new self.Peer(self.PEER_OPTS || {}), late = setTimeout(() => { if (peer === p && !room) shut('Could not connect to that room. One of your networks may be blocking it.'); }, 20000);
    p.on('open', () => { if (peer !== p || host) return; const c = host = p.connect(PRE + code, { reliable: true, serialization: 'json' }); c.on('open', () => c.send({ t: 'hi', name })); c.on('data', d => { if (peer === p) try { fromHost(d); } catch { } });
      const lost = () => { if (peer === p) shut(room ? 'The room closed. The host left.' : 'Could not connect to that room.'); }; c.on('close', lost); c.on('error', lost); c.on('iceStateChanged', s => { if (s === 'failed') lost(); }); });
    p.on('error', e => { if (peer !== p || room) return; clearTimeout(late); shut(e.type === 'peer-unavailable' ? 'There is no room with that code.' : 'Could not connect. Check your connection and try again.'); }); }
  const tellRoom = () => { for (const [id, c] of conns) if (c.open) c.send({ t: 'room', room, you: id }); paint(); };
  function gone(c) { const id = c.peer; if (!room || conns.get(id) !== c) return; conns.delete(id); const p = room.players.find(p => p.id === id); room.players = room.players.filter(p => p.id !== id); ready.delete(id); racers = racers.filter(r => r.id !== id); drop(id); seats(); tellRoom(); if (p && net.racing) say(`${p.name} left`); if (readyT) allReady(); }

  function fromGuest(c, d) { if (!room || !d) return; const id = c.peer, me = conns.get(id) === c; c.heard = now();
    if (d.t === 'hi' && !me) { if (room.players.length >= MAX) { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); return; } conns.set(id, c); const slot = [1, 2, 3].find(i => !room.players.some(p => p.slot === i)); room.players.push({ id, name: clean(d.name), slot }); tellRoom(); return; }
    if (!me) return;
    if (d.t === 'ready') { ready.add(id); allReady(); }
    else if (d.t === 'in') { const r = racers.find(r => r.id === id); if (r) r.in = num(d.b, 0, 31) | 0; }
    else if (d.t === 'st' || d.t === 'done') { const m = { ...(d.t === 'st' ? state(d) : result(d)), t: d.t, id }; other(m); toAll(m, id); } }
  function fromHost(d) { heard = now(); if (!d) return;
    if (d.t === 'full') shut('That room is full. Rooms hold 4 players.');
    else if (d.t === 'room') { const first = !room; room = d.room; myId = d.you; net.on = true; busy(false); if (first) msg(''); const here = new Set(room.players.map(p => p.id)); racers = racers.filter(r => here.has(r.id)); for (const id of [...others.keys()]) if (!here.has(id)) drop(id); seats(); paint(); if (net.crew && net.racing && !room.racing) { say('The host stopped the run', true); net.lobby(); } }
    else if (d.t === 'load') load(d);
    else if (d.t === 'go') go();
    else if (d.t === 'st' || d.t === 'done') { if (d.id !== myId) other(d); }
    else if (d.t === 'snap') take(d);
    else if (d.t === 'end') { take(d.snap); if (net.racing) finish(!!d.ok); } }

  /* ---------- starting a run ---------- */
  function startRun() { if (!isHost()) return; room.racing = true; ready = new Set(); const d = { t: 'load', river: room.river, crew: room.crew, players: room.players }; tellRoom(); toAll(d); readyT = setTimeout(goAll, 25000); load(d); }
  function load(d) { net.crew = !!d.crew; net.guest = net.crew && !!host; net.racing = false; snap = null; events = []; clearOthers(); racers = d.players.map(p => ({ ...p, in: 0 })); const r = rivers.find(r => r.def.id === d.river) || R; show('friends'); mode = 'menu'; unlock(); paint(); msg('Getting the river ready');
    const then = () => { msg('Waiting for everyone'); if (host) toHost({ t: 'ready' }); else { ready.add('host'); allReady(); } }; if (R === r) { reset(); then(); } else choose(r, then); }
  function allReady() { if (readyT && racers.every(r => ready.has(r.id))) goAll(); }
  function goAll() { clearTimeout(readyT); readyT = 0; if (!room) return; toAll({ t: 'go' }); go(); }
  function go() { net.racing = true; net.t0 = now() + 3400; count = -1; msg(''); labels(); seats(); begin(); $('say').style.opacity = 0; sayT = 0;
    if (!net.crew) { const me = racers.find(r => r.id === myId), k = me ? me.slot : 0; G.s = k < 2 ? 14 : 8; G.x = R.cx(G.s) + (k % 2 ? 1.8 : -1.8); G.y = R.elev(G.s); G.ty = undefined; canoe.on ? canoe.tint(HUES[k]) : raft.children[0].material.color.set(HUES[k]); for (const r of racers) if (r.id !== myId) others.set(r.id, rival(r)); } }
  net.lobby = () => { const was = net.racing; net.racing = net.guest = net.crew = false; snap = null; clearOthers(); for (const m of mates) m.name = NPC[mates.indexOf(m)]; net.seat = null; helm.visible = false; mates.forEach(m => m.g.body.visible = true); raft.children[0].material.color.set('#e4e0d2'); canoe.tint(); labels(); mode = 'menu'; unlock(); reset(); show('friends'); if (was && isHost()) { room.racing = false; tellRoom(); } paint(); };
  // who sits where in a shared raft; empty seats keep their usual crew
  function seats() { net.seat = null; mates.forEach((m, i) => { const r = net.on && net.crew && racers.find(r => r.slot === i + 1); m.who = r || null; m.in = 0; m.name = r ? r.name : NPC[i]; m.g.body.visible = true; if (r && r.id === myId) { net.seat = m; m.g.body.visible = false; } m.el.lastChild.textContent = m.name + (m.out ? ' out' : ''); }); helm.visible = !!net.seat; }
  function labels() { const o = net.on && net.racing; $('restart').hidden = o; $('again').textContent = o ? 'Back to the room' : 'Run it again'; for (const b of document.querySelectorAll('[data-menu]')) { b.textContent = o ? 'Leave the river' : 'Change river'; b.hidden = o && !!b.closest('#end'); } $('pausedp').textContent = o ? `Your friends are still going, and so is your ${canoe.on ? 'kayak' : 'raft'}.` : 'The river will wait.'; $('board').innerHTML = ''; $('place').textContent = ''; }

  /* ---------- same raft ---------- */
  net.inputs = () => net.crew && net.racing ? racers.filter(r => !(r.slot ? mates[r.slot - 1].out : G.swim)).map(r => r.id === myId ? (mode === 'run' ? bits(keys) : 0) : r.in) : [bits(keys)];
  net.stateOf = (m, side) => { const r = m ? m.who : racers.find(r => !r.slot); if (!net.crew || !r) return null; const b = r.id === myId ? bits(keys) : r.in; return b & 16 ? 2 : b & 4 ? 1 : b & 8 ? -1 : (b & 3) % 3 ? (side ? ((b & 1 ? 1 : -1) === side ? 1 : -1) : 1) : 0; };
  const COPY = ['air', 'score', 'time', 'act', 'dir', 'turn', 'side', 'flip', 'flipSide', 'cap', 'right', 'up', 'cleared', 'swims', 'hold', 'fwd', 'vx', 'vs', 'bags'], EASE = ['x', 's', 'y', 'yaw', 'pitch', 'roll', 'stroke'], r3 = v => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v;
  function shot() { const g = {}; for (const k of [...COPY, ...EASE]) g[k] = r3(G[k]); const e = events; events = []; return { t: 'snap', T: r3(time), g, m: mates.map(m => m.out ? [r3(m.x || 0), r3(m.s || 0), r3(m.t), m.lost ? 1 : 0] : 0), f: mates.map(m => r3(m.spent ? -m.stam - .001 : m.stam)), w: G.swim ? [r3(G.swim.x), r3(G.swim.s)] : 0, b: bagObjs.map(b => b.done ? 1 : 0), i: racers.map(r => [r.id, r.id === myId ? bits(keys) : r.in]), e }; }
  // when a message was really sent, on this computer's clock: arrival times wobble, the sender's clock does not
  function sentAt(o, T) { const t = now(); if (typeof T !== 'number' || !isFinite(T)) return t; const gap = t - T * 1000; if (o.gap === undefined || Math.abs(gap - o.gap) > 400) o.gap = gap; else o.gap += (gap - o.gap) * (gap < o.gap ? .3 : .05); return Math.min(t, T * 1000 + o.gap); }
  const link = {}, rate = (a, b, dt) => dt > .01 && dt < .5 ? clamp((b - a) / dt, -4, 4) : 0;
  function take(d) { if (!net.guest || !net.racing || !d) return; const first = !snap, was = snap; snap = d; snap.heard = now(); snap.at = sentAt(link, d.T); snap.r = {}; for (const k of ['y', 'yaw', 'pitch', 'roll']) snap.r[k] = was ? rate(was.g[k], d.g[k], d.T - was.T) : 0; for (const k of COPY) if (d.g[k] !== undefined) G[k] = d.g[k]; if (first) { for (const k of EASE) G[k] = d.g[k]; time = d.T; }
    mates.forEach((m, i) => { const f = num(d.f?.[i] ?? 1, -1.1, 1); m.stam = Math.abs(f); m.spent = f < 0; });
    G.hostSwim = d.w ? { x: d.w[0], s: d.w[1] } : null;
    mates.forEach((m, i) => { const o = d.m[i]; if (o) { if (!m.out) { overboard(m); m.x = o[0]; m.s = o[1]; } m.tx = o; m.t = o[2]; if (o[3] && !m.lost) lose(m); } else if (m.out) board(m); }); bagObjs.forEach((b, i) => { b.done = !!d.b[i]; b.o.visible = !b.done; });
    for (const [id, b] of d.i) { const r = racers.find(r => r.id === id); if (r) r.in = b; }
    mute = true; const F = { say, sign, splash, wetLens, burst, tone }; for (const [k, a] of d.e.slice(0, 80)) if (Object.hasOwn(F, k)) F[k](...a); mute = false; }
  // the host notes what was said, splashed and heard, so guests get it too
  const rec = (k, f) => (...a) => { if (net.crew && net.racing && !net.guest && !mute && events.length < 80) events.push([k, a.map(r3)]); return f(...a); };
  say = rec('say', say); sign = rec('sign', sign); splash = rec('splash', splash); wetLens = rec('wetLens', wetLens); burst = rec('burst', burst); tone = rec('tone', tone);
  net.quietly = f => { const m = mute; mute = true; f(); mute = m; };
  net.follow = dt => { time += dt; if (!snap) return; const age = Math.min(.5, (now() - snap.at) / 1000), g = snap.g, k = 1 - Math.exp(-dt * 13), off = snap.T + age - time; time += Math.abs(off) > 1 ? off : off * Math.min(1, dt * 4);
    G.x += G.vx * dt; G.s += G.vs * dt; const want = { ...g, x: g.x + g.vx * age, s: g.s + g.vs * age, stroke: g.stroke + (g.act ? age / .82 : 0) }; for (const q in snap.r) want[q] += snap.r[q] * Math.min(age, .12); for (const q of EASE) G[q] += (want[q] - G[q]) * k;
    for (const m of mates) if (m.out && m.tx) { m.x += (m.tx[0] - m.x) * k; m.s += (m.tx[1] - m.s) * k; }
    if (G.flip > 0) G.flip = Math.max(0, G.flip - dt); $('dunk').style.opacity = G.flip < 1.85 && G.flip > .7 ? 1 : 0; G.shake = Math.max(G.shake, G.flip ? .5 : 0);
    if (now() - snap.heard > 2500 && mode === 'run') { say('Waiting for the host', true); } };

  net.helm = () => { if (!net.seat) { if (helm.parent !== raft) raft.add(helm); return; } const w = G.hostSwim; if (w) { if (helm.parent !== scene) scene.add(helm); helm.position.set(w.x, R.height(w.x, w.s, time) - .42, -w.s); helm.rotation.set(-.25, Math.sin(time) * .4, 0); } else if (helm.parent !== raft) { raft.add(helm); helm.position.copy(helm.home); helm.rotation.set(0, 0, 0); } };

  /* ---------- separate rafts and canoes ---------- */
  const state = d => ({ T: num(d.T, 0, 1e10), x: num(d.x, -1e4, 1e4), s: num(d.s, 0, 1e5), vx: num(d.vx, -20, 20), vs: num(d.vs, -20, 20), w: num(d.w, -1e3, 1e3), y: num(d.y, -1e4, 1e4), vy: num(d.vy, -60, 60), p: num(d.p, -2, 2), f: num(d.f, 0, 2) | 0, c: num(d.c, 0, 1), q: d.q < 0 ? -1 : 1, b: num(d.b, 0, 31) | 0, o: num(d.o, 0, 15) | 0, sw: Array.isArray(d.sw) ? [num(d.sw[0], -1e4, 1e4), num(d.sw[1], 0, 1e5)] : 0 }), result = d => ({ ok: !!d.ok, time: num(d.time, 0, 1e5), s: num(d.s, 0, 1e5), score: num(d.score, 0, 1e7) });
  const bodies = new Map(), hulls = [], BAKED = mat('#ffffff', { vertexColors: true }), BOTH = mat('#ffffff', { vertexColors: true, side: 2, roughness: .5 });
  const bake = (list, tint) => merge(list.map(m => { m.updateMatrix(); return [m.geometry.clone().applyMatrix4(m.matrix), tint?.(m) || (m.geometry.attributes.color ? null : m.material.color)]; }));
  const clone = (src, key, sleeve, skin) => { if (!bodies.has(key)) { const lid = src.lids.clone(); lid.position.add(src.lids.parent.position); lid.rotation.x = 0; bodies.set(key, bake([...src.body.children.filter(c => c.isMesh), lid])); } const g = new THREE.Group(); g.body = new THREE.Mesh(bodies.get(key), BAKED); g.arm = rig(sleeve, .05, skin); g.add(g.body, g.arm); return g; };
  function rival(r) { const g = new THREE.Group(); g.rotation.order = 'YXZ'; const cn = canoe.on, parts = (cn ? canoe.hull : raft).children.filter(c => c.isMesh), key = (cn ? 4 : 0) + r.slot, main = parts[0].material, lid = parts.find(c => c.material.colorWrite === false);
    hulls[key] ||= bake(parts.filter(c => c !== lid), m => m.material === main && col(HUES[r.slot])); g.add(new THREE.Mesh(hulls[key], cn ? BOTH : BAKED)); if (lid) g.add(lid.clone());
    const crew = cn ? [] : mates.map((m, i) => { const c = clone(m.g, i, ['#b3222e', '#b3222e', '#e9a21d', '#2b3f9c'][i], WHO[NPC[i]].skin); c.position.copy(m.g.home); c.side = m.side; g.add(c); return c; }), h = cn ? clone(canoe.solo, 'solo', '#26305c') : clone(helm, 'helm', '#e9a21d'); h.home = (cn ? canoe.solo.position : helm.home).clone(); h.position.copy(h.home); h.side = 0; g.add(h);
    const tag = nameTag(r.name, HUES[r.slot]);
    const s = r.slot < 2 ? 14 : 8; g.visible = tag.visible = false; scene.add(g, tag); const dot = $('dot')?.cloneNode(); if (dot) { dot.id = ''; dot.setAttribute('fill', HUES[r.slot]); $('dot').before(dot); }
    return { ...r, g, tag, cn, crew: [...crew, h], dot, x: R.cx(s) + (r.slot % 2 ? 1.8 : -1.8), s, yaw: 0, y: R.elev(s), pitch: 0, roll: 0, cap: 0, stroke: 0, d: null, at: 0, done: null }; }
  function drop(id) { const o = others.get(id); if (!o) return; scene.remove(o.g, o.tag); o.tag.material.map.dispose(); o.tag.material.dispose(); o.dot?.remove(); others.delete(id); }
  function clearOthers() { for (const id of [...others.keys()]) drop(id); }
  function other(d) { const o = others.get(d.id); if (!o) return; if (d.t === 'done') { o.done = d; if (playing()) say(d.ok ? `${o.name} reached the take-out` : `${o.name} wrecked`); board2(); } else { const w = o.d; d.wr = w && d.T && w.T ? rate(w.w, d.w, d.T - w.T) : 0; o.d = d; o.at = sentAt(o, d.T || undefined); } }
  net.draw = dt => { for (const o of others.values()) { const d = o.d, age = d ? Math.min(.4, (now() - o.at) / 1000) : 0, k = 1 - Math.exp(-dt * 9);
      if (d) { const tx = d.x + d.vx * age, ts = d.s + d.vs * age; o.x += d.vx * dt; o.s += d.vs * dt; if (Math.abs(ts - o.s) > 14) { o.x = tx; o.s = ts; o.yaw = d.w; } o.x += (tx - o.x) * k; o.s += (ts - o.s) * k; o.yaw += (d.w + d.wr * Math.min(age, .15) - o.yaw) * k; }
      o.dot?.setAttribute('cy', o.s); o.dot?.setAttribute('cx', R.cx(o.s) * 3); const near = Math.abs(o.s - G.s) < 230; o.g.visible = near; o.tag.visible = near && mode !== 'menu'; if (!near) continue;
      const hx = -Math.sin(o.yaw), hs = Math.cos(o.yaw), H = (f, r) => R.height(o.x + hx * f + hs * r, o.s + hs * f - hx * r, time), a = H(1.7, 0), b = H(-1.7, 0), c = H(0, .85), e = H(0, -.85), k2 = 1 - Math.exp(-dt * 12);
      if (o.cn && d?.f) { const f = 1 - Math.exp(-dt * 20); g = d.f === 1 ? 9.8 : 0; o.y += (d.vy - g * age) * dt; o.y += (d.y + d.vy * age - g / 2 * age * age - o.y) * f; o.pitch += (d.p - o.pitch) * f; if (o.was !== d.f && Math.abs(o.s - G.s) < 90 && o.was) splash(o.x, R.height(o.x, o.s, time) + .3, o.s, 90, 5, .2, 2.4); o.was = d.f; } // over a waterfall: follow the fall and the plunge they sent
      else { o.y += ((a + b + c + e) / 4 - o.y) * k2; o.pitch += (Math.atan2(a - b, 3.4) - o.pitch) * k2; if (o.was) { o.was = 0; if (Math.abs(o.s - G.s) < 90) splash(o.x, o.y + .3, o.s, 70, 4, .16, 2.2); } } o.roll += (Math.atan2(c - e, 1.7) - o.roll) * k2; o.cap += ((d ? d.c : 0) - o.cap) * k2; const over = o.cap * Math.PI * (d ? d.q : 1);
      o.g.position.set(o.x, o.y + .4 * o.cap, -o.s); o.g.rotation.set(o.pitch, o.yaw, o.roll + over); o.tag.position.set(o.x, Math.max(o.y, d?.f === 2 ? R.height(o.x, o.s, time) : -1e9) + (o.cn ? 2 : 2.5), -o.s); const h = o.crew.at(-1); if (d?.sw) { o.g.updateMatrixWorld(); o.g.worldToLocal(h.position.set(d.sw[0], R.height(d.sw[0], d.sw[1], time) - .42, -d.sw[1])); } else h.position.copy(h.home); const bb = d ? d.b : 0; if (bb & 15) o.stroke += dt / .82;
      if (Math.abs(o.s - G.s) < 90) o.crew.forEach((g, i) => { g.visible = o.cn || i > 3 || !(d && d.o >> i & 1); const t = bb & 1 ? 1 : bb & 2 ? -1 : 0, st = bb & 16 ? 2 : bb & 4 ? 1 : bb & 8 ? -1 : t ? (g.side && g.side !== t ? -1 : 1) : 0, sd = g.side || t || 1; o.cn ? g.arm.oar(...twin(t || (Math.floor(o.stroke) % 2 ? -1 : 1), o.stroke % 1, st, false, !!t), 1 - Math.exp(-dt * 13), SH) : g.arm.pose(...paddle(g, sd, o.stroke % 1, st, false), 1 - Math.exp(-dt * 13), SH); g.body.rotation.x += ((st === 2 ? -.75 : st ? -.18 - .16 * Math.cos(o.stroke % 1 * 6.28) : -.06) - g.body.rotation.x) * k2; g.arm.rotation.x = g.body.rotation.x * .5; }); } };
  net.bodies = list => { for (const o of others.values()) if (o.d && !o.d.f) list.push({ x: o.x, s: o.s, yaw: o.yaw, vx: o.d.vx, vs: o.d.vs, vy: 0, y: o.y, pitch: o.pitch, id: o.id ?? o.slot ?? 'o', l: o.cn ? 2.2 : 2, w: o.cn ? .45 : 1.05 }); };
  // boats shoulder each other aside
  net.bump = () => { if (net.crew || !net.racing) return; const hx = -Math.sin(G.yaw), hs = Math.cos(G.yaw), cn = canoe.on, at = cn ? [1.5, .5, -.5, -1.5] : [1, -1], wide = cn ? .85 : 2.05; for (const o of others.values()) { if (!o.d || cn && (canoe.fly || canoe.dive || Math.abs(o.y - G.y) > 1) || o.done || now() - o.at > 1500 || Math.abs(o.s - G.s) > 6) continue; const ox = -Math.sin(o.yaw), os = Math.cos(o.yaw);
      for (const a of at) for (const b of at) { const dx = G.x + hx * a - o.x - ox * b, ds = G.s + hs * a - o.s - os * b, l = Math.hypot(dx, ds) || .01, ov = wide - l; if (ov > 0) { const nx = dx / l, ns = ds / l; G.x += nx * ov * .12; G.s += ns * ov * .12; const v = (G.vx - o.d.vx) * nx + (G.vs - o.d.vs) * ns; if (v < 0) { G.vx -= nx * v * .6; G.vs -= ns * v * .6; if (v < -.9 && G.bump <= 0) { G.bump = .6; tone(80, .2, .3, 'sine'); splash((G.x + o.x) / 2, G.y + .3, (G.s + o.s) / 2, 24, 3, .12); } } } } } };
  const nth = n => n + (['', 'st', 'nd', 'rd'][n] || 'th'), rows = () => { const mine = { name: racers.find(r => r.id === myId)?.name || 'You', me: true, s: G.s, done: net.mine, slot: racers.find(r => r.id === myId)?.slot || 0 }; return [mine, ...others.values()].sort((a, b) => { const A = a.done?.ok ? 2 : a.done ? 0 : 1, B = b.done?.ok ? 2 : b.done ? 0 : 1; return B - A || (A === 2 ? a.done.time - b.done.time : b.s - a.s); }); };
  function board2() { if (mode !== 'end' || net.crew || !net.racing) return; $('board').replaceChildren(...rows().map(r => { const li = document.createElement('li'), n = document.createElement('b'), t = document.createElement('span'); n.textContent = r.name + (r.me ? ' (you)' : ''); n.style.borderColor = HUES[r.slot]; t.textContent = r.done ? (r.done.ok ? `${mmss(r.done.time)}, ${r.done.score.toLocaleString()} points` : `Wrecked at ${Math.round(r.done.s)} m`) : `On the river, ${Math.round(r.s)} m`; li.append(n, t); return li; })); }

  /* ---------- every frame ---------- */
  net.waiting = () => { if (!net.racing) return false; const left = net.t0 - now(), c = Math.ceil(left / 1000); if (left > 0) { if (c !== count && c <= 3) { count = c; mute = true; sign(String(c), net.crew ? 'Same raft. Paddle together' : canoe.on ? 'Kayaks' : 'Separate rafts'); tone(440, .15); mute = false; } return true; } if (count !== 0) { count = 0; mute = true; sign('Go', ''); signT = 1; tone(880, .4); mute = false; } return false; };
  net.tick = () => { if (!net.on || !net.racing) return; const t = now(); if (!net.crew && playing()) G.time = Math.max(0, (t - net.t0) / 1000); if (t - sendT < (net.crew && !net.guest ? 45 : 65)) return; sendT = t;
    if (net.guest) toHost({ t: 'in', b: mode === 'run' ? bits(keys) : 0 });
    else if (net.crew) toAll(shot());
    else { const d = { t: 'st', T: r3(t / 1000), x: r3(G.x), s: r3(G.s), vx: r3(G.vx), vs: r3(G.vs), w: r3(G.yaw), y: r3(G.y), vy: r3(G.vy), p: r3(G.pitch), f: canoe.fly ? 1 : canoe.dive ? 2 : 0, c: r3(G.cap), q: G.flipSide || 1, b: mode === 'run' ? bits(keys) : 0, o: mates.reduce((a, m, i) => a | (m.out ? 1 << i : 0), 0), sw: G.swim ? [r3(G.swim.x), r3(G.swim.s)] : 0 }; host ? toHost(d) : toAll({ ...d, id: 'host' }); $('place').textContent = others.size ? `${nth(rows().findIndex(r => r.me) + 1)} of ${others.size + 1}` : ''; } };
  setInterval(board2, 1000);
  // a player who goes silent for 20 seconds has gone
  setInterval(() => { if (!room) return; if (host) { toHost({ t: 'hey' }); if (now() - heard > 20000) shut('Lost the connection to the host.'); } else { toAll({ t: 'hey' }); for (const c of [...conns.values()]) if (now() - (c.heard || 0) > 20000) { gone(c); c.close(); } } }, 4000);
  net.finished = ok => { if (!net.racing) return; if (net.crew) { if (!net.guest) toAll({ t: 'end', ok, snap: shot() }); return; } net.mine = { ok, time: G.time, s: G.s, score: net.total || 0 }; const d = { t: 'done', ...net.mine }; host ? toHost(d) : toAll({ ...d, id: 'host' }); board2(); };
  net.reset = () => { net.mine = null; };

  /* ---------- the friends screen ---------- */
  function paint() { $('fjoin').hidden = !!room; $('froom').hidden = !room; $('fback').hidden = !!room; if (!room) return; const h = isHost(); $('fshow').textContent = room.code;
    $('fwho').replaceChildren(...room.players.map(p => { const li = document.createElement('li'); li.textContent = p.name + (p.id === myId ? ' (you)' : '') + (p.slot ? '' : ', host'); li.style.borderColor = HUES[p.slot]; return li; }));
    const cn = isCanoe(room.river); if (listed !== cn) list(listed = cn); $('fsame').setAttribute('aria-checked', room.crew); $('fsep').setAttribute('aria-checked', !room.crew && !cn); $('fcanoe').setAttribute('aria-checked', cn); for (const id of ['fsame', 'fsep', 'fcanoe', 'friver']) $(id).disabled = !h; $('friver').value = room.river; $('fhow').textContent = room.crew ? 'Everyone paddles one raft. It turns best when you paddle together, and holding on works when at least half of you hold.' : cn ? 'Everyone gets their own kayak on a river full of waterfalls. You see each other go over the edge, and the first to the take-out wins.' : 'Everyone gets a raft on the same river, and you can see each other. First to the take-out wins.';
    $('fstart').hidden = !h; $('fstart').disabled = room.players.length < 2; $('fstart').textContent = room.players.length < 2 ? 'Waiting for a friend' : 'Push off'; if (!h && !net.racing) msg(room.racing ? 'They are on the river. You are in the next run.' : 'Waiting for the host to push off.'); else if (h && !readyT) msg(''); }
  let listed = null; const isCanoe = id => !!rivers.find(r => r.def.id === id)?.def.canoe, pick = (crew, cn) => { if (!isHost()) return; if (isCanoe(room.river) !== cn) room.river = cn ? 'fern' : 'willow'; room.crew = crew; tellRoom(); };
  const list = cn => $('friver').replaceChildren(...rivers.filter(r => !!r.def.canoe === cn).map(r => { const o = document.createElement('option'); o.value = r.def.id; o.textContent = `${r.def.name} (${r.def.grade.split(',')[0].replace('Falls', 'falls')})`; return o; }));
  $('friver').onchange = e => { if (isHost()) { room.river = e.target.value; tellRoom(); } }; $('fsame').onclick = () => pick(true, false); $('fsep').onclick = () => pick(false, false); $('fcanoe').onclick = () => pick(false, true);
  $('fmake').onclick = () => { tries = 0; make(); }; $('fgo').onclick = join; $('fcode').onkeydown = e => { if (e.key === 'Enter') join(); }; $('fstart').onclick = () => { audio(); $('fstart').disabled = true; startRun(); }; $('fleave').onclick = () => shut('');
  $('friends-open').onclick = () => { show('friends'); paint(); }; $('fback').onclick = () => show('menu');
  $('fcopy').onclick = async () => { const u = location.href.split(/[?#]/)[0] + '?room=' + room.code; try { await navigator.clipboard.writeText(u); $('fcopy').textContent = 'Link copied'; } catch { msg(u); } setTimeout(() => $('fcopy').textContent = 'Copy invite link', 2500); };
  try { $('fname').value = localStorage.getItem('rivers.name') || ''; } catch { }
  addEventListener('pagehide', () => { try { peer?.destroy(); } catch { } });
  if (/claude/.test(location.hostname)) $('friends-open').hidden = true; // that page may not open outside connections
  const asked = new URLSearchParams(location.search).get('room'); if (asked) { $('fcode').value = asked.toUpperCase().slice(0, 5); history.replaceState(null, '', location.pathname); show('friends'); msg('Type your name, then press Join.'); }
})();

/* ---------- start the game ---------- */
let first = 'willow'; try { first = localStorage.getItem('rivers.last') || first; } catch { }
R = rivers.find(r => r.def.id === first) || rivers[0]; size(); cards(); build(R); reset(); chart(); cards(); $('start').disabled = false; $('start').textContent = 'Push off';
requestAnimationFrame(t => { last = t; frame(t); });
self.game = { G, keys, mates, rivers, step, draw, hud, choose, begin, get R() { return R; }, get mode() { return mode; } };
