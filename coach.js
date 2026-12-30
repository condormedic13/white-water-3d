// The first-time lesson: a short practice river where each step waits until you have done it. Skippable, and in the menu afterwards.
const coach = (() => {
  const SCHOOL = makeRiver({ id: 'school', name: 'Practice Pool', grade: 'Class I', length: 1500, par: 600, seed: 31, shape: 'valley', bends: [16, 110, 5, 48], sway: 1, gate: 4, trees: 1.6, gold: .5, ridge: .1, snow: 0, fog: .0036,
    drops: [...Array(20)].map((_, i) => [84 + i * 46, 1]), bags: [],
    look: { deep: '#1d5f58', shallow: '#5fb096', over: .3, rock: ['#6b675c', '#8b8573', '#a89f88'], soil: '#a08d58', grass: '#6f8a35', sky: '#3f8fd6', haze: '#dbe6dc', sun: [1.2, 1.08, .86], amb: [.42, .5, .6] },
    reaches: [[9999, 34, 2.9, .1, .003, 14, 12, 0]] });
  const wasd = k => Controls.main(k);
  const touch = () => document.body.classList.contains('touching'), key = (k, t) => touch() ? t : k, out = () => mates.filter(m => m.out);
  // each step: title, what to do, setup, and how far along it is from 0 to 1
  const STEPS = [
    { t: 'Paddle', d: () => `Hold ${key(wasd('fwd'), 'Paddle')} to paddle forward.`, p: dt => S.n += keys.fwd ? dt / 2.5 : 0 },
    { t: 'Turn', d: () => S.a < 1 ? `Hold ${key(wasd('left'), '\u25c0')} to turn left.` : `Now hold ${key(wasd('right'), '\u25b6')} to turn right.`, p: dt => { if (S.a < 1) S.a += keys.left ? dt / 1.1 : 0; else S.b += keys.right ? dt / 1.1 : 0; return (Math.min(1, S.a) + S.b) / 2; } },
    { t: 'Look around', d: () => key('Move the mouse to look around.', 'Drag your finger over the river to look around.'), p: () => { S.n += Math.abs(look.tx - S.a) * .5; S.a = look.tx; return S.n; } },
    { t: 'Rest your crew', d: () => 'The bars under their names show your crew is tired, so they pull less. Stop paddling to let them rest.', on: () => mates.forEach((m, i) => m.stam = .12 + i * .04), p: dt => S.n = G.act ? 0 : S.n + dt / 3 },
    { t: 'Hold on', d: () => S.miss ? `Not held that time. Another drop is coming: hold ${key(wasd('hold'), 'Hold on')} as you go over.` : `A drop is ahead, marked red on the map. Point the nose downstream and hold ${key(wasd('hold'), 'Hold on')} as you go over.`,
      p: () => { if (G.lip) { S.lip = G.lip; S.held ||= G.hold; } else if (S.lip) { if (S.held) return 1; S.lip = null; S.miss = true; } const q = R.drops.find(q => q.s > G.s); if (!q) return 1; return S.lip ? .9 : Math.max(0, .85 - Math.max(0, q.s - G.s) / 50); } },
    { t: 'If you flip', d: () => G.up ? 'It is up. Climb in!' : G.swim && Math.hypot(G.swim.x - G.x, G.swim.s - G.s) < 3 ? (touch() ? 'Keep pressing Hold on to turn the raft over.' : `Hold ${wasd('hold')} to turn the raft over.`) : `Big waves can flip you. Hold ${key(wasd('fwd'), 'Paddle')} to swim to the raft.`,
      on: () => { capsize(1); for (const m of mates) m.lazy = false; }, p: () => { S.n = Math.max(S.n, G.flip ? .1 : G.cap ? .35 + .4 * G.right : G.swim ? .8 : 1); return S.n; } },
    { t: 'Save your crew', d: () => `Steer to anyone in the water. On a real river they have 30 seconds, then they drown. You never do.`, on: () => { if (!out().length) toss(mates[1]); }, p: dt => { S.b += dt; if (S.b > 25) out().forEach(board); return 1 - out().length / 4 - (out().length ? .01 : 0); } },
  ];
  let i = 0, S = {}, wait = 0, back = null, taught = false; try { taught = localStorage.getItem('rivers.taught') === '1'; } catch { }
  const learned = () => { taught = true; try { localStorage.setItem('rivers.taught', '1'); } catch { } };
  const enter = n => { i = n; S = { n: 0, a: 0, b: 0 }; if (STEPS[n].t === 'Look around') S.a = look.tx; wait = 0; STEPS[n].on?.(); $('coachn').textContent = `${n + 1} of ${STEPS.length}`; $('coacht').textContent = STEPS[n].t; $('coach').classList.remove('ok'); };
  const close = () => { api.on = false; document.body.classList.remove('lesson'); $('coach').hidden = true; };
  const api = { on: false, get taught() { return taught; },
    start() { audio(); if (!api.on) back = R; $('start').disabled = true; $('start').textContent = 'Loading river'; mode = 'menu';
      setTimeout(() => { if (R !== SCHOOL) { build(SCHOOL); reset(); chart(); } $('start').disabled = false; $('start').textContent = 'Push off'; api.on = true; document.body.classList.add('lesson'); $('coach').hidden = false; $('coachskip').textContent = key('Skip lesson (Enter)', 'Skip lesson'); begin(); $('say').style.opacity = 0; sayT = 0; enter(0); }, 40); },
    tick(dt) { if (!api.on || mode !== 'run') return; for (const m of mates) if (m.out) m.t = Math.min(m.t, 12); G.air = 100;
      if (wait) { if ((wait -= dt) <= 0) i + 1 < STEPS.length ? enter(i + 1) : api.done(); return; }
      const p = clamp(STEPS[i].p(dt), 0, 1), d = STEPS[i].d(); if ($('coachd').textContent !== d) $('coachd').textContent = d; $('coachp').style.transform = `scaleX(${p})`;
      if (p >= 1) { wait = 1.1; $('coach').classList.add('ok'); $('coachd').textContent = 'Nice work'; tone(523, .16); tone(784, .3, .14, 'triangle', .09); } },
    done() { learned(); close(); mode = 'end'; unlock(); $('readygo').textContent = `Push off on ${back.def.name}`; show('ready'); $('readygo').focus(); },
    leave(then) { learned(); close(); mode = 'menu'; unlock(); show('menu'); choose(back, then); } };
  $('coachskip').onclick = () => api.done(); $('readygo').onclick = () => { audio(); choose(back, begin); }; $('readymenu').onclick = () => api.leave();
  $('learn').onclick = () => api.start();
  addEventListener('keydown', e => { if (e.code === 'Enter' && api.on && mode === 'run' && !e.repeat) { e.preventDefault(); api.done(); } });
  return api;
})();
