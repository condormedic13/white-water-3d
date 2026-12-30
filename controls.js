// Settings, game controllers, touch steering and rumble. Keyboard and mouse basics are in game.js.
const Controls = (() => {
  const NAMES = { fwd: 'Paddle', back: 'Back-paddle', left: 'Turn left', right: 'Turn right', hold: 'Hold on' }, FIRST = { ...KEY };
  const label = c => ({ Space: 'Space', ArrowUp: '\u2191', ArrowDown: '\u2193', ArrowLeft: '\u2190', ArrowRight: '\u2192', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', Enter: 'Enter' })[c] || c.replace(/^(Key|Digit)/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
  const main = k => opts.keys[k] || { fwd: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', hold: 'Space' }[k];
  // chosen keys go on top of the usual ones; a key you give a new job loses its old one
  function bind() { for (const c in KEY) delete KEY[c]; Object.assign(KEY, FIRST); for (const k in opts.keys) if (NAMES[k]) { const was = Object.keys(FIRST).find(c => FIRST[c] === k); if (KEY[was] === k) delete KEY[was]; } for (const k in opts.keys) if (NAMES[k]) KEY[opts.keys[k]] = k; for (const k in keys) keys[k] = false;
    for (const e of document.querySelectorAll('[data-key]')) e.textContent = label(main(e.dataset.key)); }

  /* ---------- picture ---------- */
  const TIER = { high: 0, medium: 1, low: 3 };
  function gfx() { const t = TIER[opts.gfx]; tune.t = tune.n = 0; tune.wait = 1; tune.done = t !== undefined; tune.level = t === undefined ? 0 : Math.max(0, t - BASE); ratio = Math.max(Math.min(BEST, .6), BEST * LEVELS[tune.level]); size(); Post.level(tune.level + BASE); }

  /* ---------- the settings screen ---------- */
  let from = 'menu', wait = null;
  const F = { master: ['Overall volume', 0, 1], fx: ['River and splashes', 0, 1], music: ['Music', 0, 1], mouse: ['Look speed', .3, 2.5], shake: ['Camera shake', 0, 1.5] };
  $('setform').innerHTML = `<h3>Sound</h3>${['master', 'fx', 'music'].map(slide).join('')}${tick('voices', 'Crew shout to you')}<h3>Picture</h3><label class="set" for="o-gfx"><span>Quality</span><select id="o-gfx"><option value="auto">Automatic</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low, fastest</option></select></label>${slide('shake')}<h3>Controls</h3>${slide('mouse')}${tick('invert', 'Flip up and down when looking')}${tick('buzz', 'Vibrate on hits')}${tick('ghost', 'Race the ghost of your best run')}<div id="binds">${Object.keys(NAMES).map(k => `<div class="set"><span>${NAMES[k]}</span><button class="alt" data-bind="${k}"></button></div>`).join('')}</div><p id="setmsg" role="status"></p>`;
  function slide(k) { const [n, a, b] = F[k]; return `<label class="set" for="o-${k}"><span>${n}</span><input type="range" id="o-${k}" min="${a}" max="${b}" step="0.05"></label>`; }
  function tick(k, n) { return `<label class="set" for="o-${k}"><span>${n}</span><input type="checkbox" id="o-${k}"></label>`; }
  function paint() { for (const k in F) $('o-' + k).value = opts[k]; for (const k of ['voices', 'invert', 'buzz', 'ghost']) $('o-' + k).checked = opts[k]; $('o-gfx').value = opts.gfx; for (const b of document.querySelectorAll('[data-bind]')) { b.textContent = wait === b.dataset.bind ? 'Press a key' : label(main(b.dataset.bind)); b.setAttribute('aria-label', `${NAMES[b.dataset.bind]}: ${b.textContent}. Change`); } }
  $('setform').addEventListener('input', e => { const k = e.target.id?.slice(2); if (!(k in opts)) return; opts[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value; if (k === 'gfx') gfx(); Sound.volumes(); saveOpts(); });
  $('setform').addEventListener('change', e => { if (e.target.id === 'o-fx' || e.target.id === 'o-master') { audio(); burst(.5, 1200, .6); } });
  $('setform').addEventListener('click', e => { const k = e.target.dataset?.bind; if (!k) return; wait = wait === k ? null : k; paint(); });
  addEventListener('keydown', e => { if (!wait) return; e.preventDefault(); e.stopImmediatePropagation(); const k = wait; wait = null; if (e.code !== 'Escape') { if (['KeyP', 'KeyF', 'KeyM', 'Tab'].includes(e.code)) $('setmsg').textContent = `${label(e.code)} is already used by the game. Pick another.`; else { $('setmsg').textContent = ''; for (const o in opts.keys) if (opts.keys[o] === e.code) delete opts.keys[o]; opts.keys[k] = e.code; bind(); saveOpts(); } } paint(); }, true);
  function open() { from = mode === 'paused' ? 'paused' : 'menu'; wait = null; $('setmsg').textContent = ''; paint(); show('settings'); $('settings').scrollTop = 0; $('setback').focus({ preventScroll: true }); }
  function close() { wait = null; show(from); $('hud').hidden = true; document.querySelector(`#${from} [data-settings]`)?.focus(); }
  for (const b of document.querySelectorAll('[data-settings]')) b.onclick = open; $('setback').onclick = close;
  $('setreset').onclick = () => { Object.assign(opts, OPTS, { keys: {} }); bind(); gfx(); Sound.volumes(); saveOpts(); paint(); };
  addEventListener('keydown', e => { if (e.code === 'Escape' && !$('settings').hidden) { e.stopImmediatePropagation(); close(); } }, true);
  addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !/INPUT|SELECT/.test(e.target.tagName)) document.querySelector('[data-mute]').click(); });

  /* ---------- game controller ---------- */
  // left stick or d-pad steers, right trigger or stick forward paddles, left trigger backs up, A holds on, right stick looks, Start pauses
  const pk = {}, pb = {}; let rep = 0, padLook = false, pad = null;
  function set(k, v) { if (!!pk[k] !== v) { pk[k] = v; if (mode === 'run') keys[k] = v; } }
  const items = () => [...document.querySelectorAll('.screen:not([hidden]) :is(button,select,input)')].filter(b => !b.disabled && b.offsetParent);
  function move(dx, dy) { const l = items(), at = document.activeElement; if (!l.length) return; if (!l.includes(at)) { ($('start').offsetParent ? $('start') : l[0]).focus(); return; } if (dx && at.type === 'range') { at.value = +at.value + dx * (at.max - at.min) / 10; at.dispatchEvent(new Event('input', { bubbles: true })); return; }
    const c = at.getBoundingClientRect(), x = c.x + c.width / 2, y = c.y + c.height / 2; let b = null, m = 1e9; for (const o of l) if (o !== at) { const r = o.getBoundingClientRect(), u = r.x + r.width / 2 - x, v = r.y + r.height / 2 - y, a = u * dx + v * dy, side = Math.abs(u * dy) + Math.abs(v * dx); if (a > 4 && a + side * 2 < m) { m = a + side * 2; b = o; } } b?.focus(); b?.scrollIntoView({ block: 'nearest' }); }
  function poll(dt) { let p = null; try { p = [...navigator.getGamepads()].find(g => g && g.connected && g.mapping === 'standard'); } catch { } if (!p) { if (pad) { pad = null; for (const k in pk) set(k, false); keys.amt = 0; } return; }
    if (!pad) say('Controller connected'); pad = p; const B = i => p.buttons[i]?.value > .35, ax = i => { const v = p.axes[i] || 0; return Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84; }, x = ax(0), y = ax(1), press = i => { const v = B(i), n = v && !pb[i]; pb[i] = v; return n; };
    const go = press(0), bk = press(1), st = press(9);
    if (mode === 'run') { set('left', x < -.05 || B(14)); set('right', x > .05 || B(15)); set('fwd', B(7) || y < -.5 || B(12)); set('back', B(6) || y > .5 || B(13)); set('hold', B(0) || B(5)); if (x) { keys.amt = clamp(Math.abs(x) * 1.05, .15, 1); } else if (pk.left || pk.right) keys.amt = 1;
      const lx = ax(2), ly = ax(3); if (lx || ly || padLook) { look.tx = -lx * 1.9; look.ty = -ly * .7 * (opts.invert ? -1 : 1); padLook = !!(lx || ly); } if (st) pause(true); if (coach.on && bk) $('coachskip').click(); return; }
    rep -= dt; const dx = B(15) || x > .6 ? 1 : B(14) || x < -.6 ? -1 : 0, dy = dx ? 0 : B(13) || y > .6 ? 1 : B(12) || y < -.6 ? -1 : 0; if (!dx && !dy) rep = 0; else if (rep <= 0) { rep = .22; move(dx, dy); }
    if (go) { items().includes(document.activeElement) ? document.activeElement.click() : move(0, 1); } if (bk) { !$('settings').hidden ? close() : mode === 'paused' ? pause(false) : !$('friends').hidden && !$('fback').hidden && $('fback').click(); } if (st) { mode === 'paused' && $('settings').hidden ? pause(false) : mode === 'menu' && $('start').offsetParent && $('start').click(); } }

  /* ---------- touch ---------- */
  // each thumb area works as one pad: slide without lifting. Farther from the middle turns harder
  const touchy = (box, f) => { let id = null; const at = e => { for (const b of box.children) { const r = b.getBoundingClientRect(); b.classList.remove('on'); if (b.dataset.k) keys[b.dataset.k] = false; } if (e) f(e); }; box.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; box.setPointerCapture(id); at(e); }); box.addEventListener('pointermove', e => { if (e.pointerId === id) at(e); }); for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, e => { if (e.pointerId === id) { id = null; at(null); } }); box.addEventListener('contextmenu', e => e.preventDefault()); };
  const on = b => { keys[b.dataset.k] = true; b.classList.add('on'); }, [steer, work] = $('touch').children;
  touchy(steer, e => { const r = steer.getBoundingClientRect(), u = (e.clientX - r.x) / r.width * 2 - 1; on(steer.children[u < 0 ? 0 : 1]); keys.amt = clamp(.35 + Math.abs(u) * 1.1, .4, 1); });
  touchy(work, e => { let b = null, m = 1e9; for (const c of work.children) { const r = c.getBoundingClientRect(), d = Math.abs(e.clientX - r.x - r.width / 2); if (d < m) { m = d; b = c; } } on(b); });

  /* ---------- rumble ---------- */
  let was = 0, quiet = 0; function rumble(dt) { quiet -= dt; const s = G.shake || 0; if (s > was + .12 && quiet <= 0 && opts.buzz && mode === 'run') { quiet = .25; const v = Math.min(1, s); if (pad) pad.vibrationActuator?.playEffect?.('dual-rumble', { duration: 120 + 260 * v, strongMagnitude: v, weakMagnitude: v * .6 })?.catch?.(() => { }); else if (document.body.classList.contains('touching')) navigator.vibrate?.(20 + 70 * v | 0); } was = s; }
  bind(); if (opts.gfx !== 'auto') gfx();
  return { frame(dt) { poll(dt); rumble(dt); }, bind, open, move, main: k => label(main(k)), get pad() { return pad; } };
})();
