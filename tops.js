// The online leaderboard: the list in the menu, and posting a score after a run. The server is api/scores.js. Nothing is sent until the player presses Post.
const Tops = (() => {
  const seen = {}; let run = null, open = 0, on = false;
  const who = () => { let w = load('rivers.who', ''); if (!/^[a-z0-9]{32}$/.test(w)) keep('rivers.who', w = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('')); return w; };
  async function ask(url, body) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000);
    try { const r = await fetch(url, { signal: stop.signal, ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) }), d = await r.json(); if (!r.ok) throw new Error(d.error || ''); return d; }
    catch (e) { throw new Error(/^[A-Z].*\.$/.test(e.message) ? e.message : 'Can’t reach the leaderboard. Check your connection and try again.'); } finally { clearTimeout(t); } }
  function fill(el, list) { el.replaceChildren(...list.map((e, i) => { const li = document.createElement('li'), put = (t, c) => { const s = document.createElement(c || 'span'); s.textContent = t; li.append(s); }; if (e.you) li.className = 'you'; put(i + 1); put(e.you ? `${e.name} (you)` : e.name, 'b'); put(mmss(e.time)); put(e.score.toLocaleString()); return li; })); }
  const mark = (id, list) => { const m = load('rivers.posted', {})[id]; return m ? list.map(e => e.name === m.n && e.score === m.s ? { ...e, you: true } : e) : list; };
  async function look(id) { const my = ++open, c = seen[id]; $('topsriver').value = id; $('topsmsg').textContent = 'Loading scores'; $('topslist').replaceChildren();
    try { const l = c && Date.now() - c.at < 30000 ? c.l : (await ask('api/scores?river=' + id)).scores; if (my !== open) return; seen[id] = { l, at: c && c.l === l ? c.at : Date.now() }; $('topsmsg').textContent = l.length ? '' : 'No scores yet. Be the first to post one.'; fill($('topslist'), mark(id, l)); }
    catch (e) { if (my === open) $('topsmsg').textContent = e.message; } }
  $('topsriver').innerHTML = [['Raft rivers', 0], ['Kayak rivers', 1]].map(([n, c]) => `<optgroup label="${n}">${rivers.filter(r => !!r.def.canoe === !!c).map(r => `<option value="${r.def.id}">${r.def.name}</option>`).join('')}</optgroup>`).join('');
  $('topsriver').onchange = e => look(e.target.value);
  $('tops-open').onclick = () => { show('tops'); $('hud').hidden = true; $('tops').scrollTop = 0; look(R.def.id); $('topsback').focus({ preventScroll: true }); };
  $('topsback').onclick = () => { show('menu'); $('hud').hidden = true; $('tops-open').focus(); };
  addEventListener('keydown', e => { if (e.code === 'Escape' && !$('tops').hidden) $('topsback').click(); });
  $('post').onsubmit = async e => { e.preventDefault(); if (!run || $('postgo').disabled) return; const mine = run, name = $('postname').value.trim(); if (!name) { $('postmsg').textContent = 'Type a name first.'; $('postname').focus(); return; }
    try { localStorage.setItem('rivers.name', name); } catch { } $('postgo').disabled = true; $('postgo').textContent = 'Posting';
    try { const d = await ask('api/scores', { ...mine, name, who: who() }); seen[mine.river] = { l: d.scores, at: Date.now() }; const m = d.scores.find(x => x.you); if (m) keep('rivers.posted', { ...load('rivers.posted', {}), [mine.river]: { n: m.name, s: m.score } }); if (run !== mine) return;
      $('postrow').hidden = true; $('postmsg').textContent = d.kept ? `Your earlier score is higher, so it stays at number ${d.rank}.` : d.rank ? `You’re number ${d.rank} on ${R.def.name}.` : `Not in the top 20 yet. The score to beat is ${d.scores.at(-1).score.toLocaleString()}.`; fill($('postlist'), d.scores.slice(0, 5)); }
    catch (x) { if (run === mine) $('postmsg').textContent = x.message; }
    $('postgo').disabled = false; $('postgo').textContent = 'Post score'; };
  ask('api/scores').then(d => { on = d.on === true; $('tops-open').hidden = !on; }).catch(() => { }); // stays hidden where there is no leaderboard server
  return { finish(ok, score, time) { const can = ok && !coach.on && on && !(net.racing && net.crew) && score > 0; run = can ? { river: R.def.id, score, time: Math.round(time * 10) / 10 } : null; $('post').hidden = !can; $('postrow').hidden = false; $('postmsg').textContent = ''; $('postlist').replaceChildren(); try { $('postname').value = localStorage.getItem('rivers.name') || ''; } catch { } } };
})();
