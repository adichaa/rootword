// Rootword game. Data comes from data/puzzles.js (window.ROOTWORD); the engine from engine.js (window.RW).
(function () {
  const { walk, prep, visible, N, view, treeHTML, narrow, esc } = RW;
  let D = window.ROOTWORD;
  // Dev mode runs locally (localhost, 127.0.0.1, or a file opened from disk): browse every puzzle with
  // the arrows, jump to any clue, reset, the editor link, and the editor's draft. Anywhere else (the
  // live site) is prod: only today's puzzle, by the player's local date.
  const PROTOTYPE = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\]|)$/.test(location.hostname);
  // Playtesting: the level editor saves a draft in this browser; if there is one, play that instead.
  const DRAFT = 'rootword-editor-draft';
  let usingDraft = false;
  if (PROTOTYPE) try { const d = JSON.parse(localStorage.getItem(DRAFT)); if (d && d.puzzles) { D = d; usingDraft = true; } } catch (e) {}
  const PUZZLES = D.puzzles.map(P => visible(prep(P))), ORDER = D.order, SAT = D.saturday || [], OLD_ORDER = D.oldOrder || [];
  const BY = Object.fromEntries(PUZZLES.map(P => [P.answer, P]));

  const START = new Date(2026, 11, 19);
  const dayOf = d => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - START) / 864e5);
  const realToday = Math.max(0, dayOf(new Date()));
  // day number → its date, yyyy-mm-dd (local time)
  const dateOf = n => { const d = new Date(START.getFullYear(), START.getMonth(), START.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  // prod: day N plays order[N % length], so the rotation loops once it runs out
  // Saturdays play the big puzzles (D.saturday); other days play D.order. Each list loops on its own.
  // Until the Saturday list has puzzles, Saturdays play from D.order too.
  const isSat = n => SAT.length && new Date(START.getFullYear(), START.getMonth(), START.getDate() + n).getDay() === 6;
  // dev only: new puzzles waiting to be played (D.queue), away from the dates so nothing shows their names.
  // qi = place in the queue, or -1 for the dated puzzles; #new in the address opens it.
  const QUEUE = PROTOTYPE ? (D.queue || []).filter(a => BY[a] && !ORDER.includes(a) && !SAT.includes(a)) : [];
  const unplayed = () => QUEUE.filter(a => !(saved[a] && saved[a].done));
  const openQueue = () => Math.max(0, QUEUE.findIndex(a => !(saved[a] && saved[a].done)));
  let qi = -1;
  const answerFor = n => { let k = 0; for (let i = 0; i < n; i++) if (isSat(i) === isSat(n)) k++; return isSat(n) ? SAT[k % SAT.length] : ORDER[k % ORDER.length]; };
  // dev: browse far enough to see every puzzle in both lists
  let lastDay = 0; if (PROTOTYPE) { const seen = new Set(); while (seen.size < ORDER.length + SAT.length && lastDay < 5000) seen.add(answerFor(lastDay++)); lastDay--; }
  const today = PROTOTYPE ? Math.max(realToday, lastDay) : realToday;
  let day = PROTOTYPE ? Math.min(realToday, lastDay) : realToday, S, fit = true, justFree = [];
  if (!PROTOTYPE) for (const id of ['prev', 'next']) document.getElementById(id).style.display = 'none';
  const KEY = 'rootword-v3';
  const SITE = 'https://linusluu.com/rootword/';
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  // progress used to be keyed by day number; re-key it by answer so the order can change
  for (const k of Object.keys(saved)) if (/^\d+$/.test(k)) { const a = OLD_ORDER[k % OLD_ORDER.length]; if (a && !saved[a]) saved[a] = saved[k]; delete saved[k]; }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {} };
  store();
  if (QUEUE.length && location.hash === '#new') qi = openQueue();
  const pz = () => BY[qi >= 0 ? QUEUE[qi] : answerFor(day)];
  const title = () => qi >= 0 ? `new ${qi + 1} of ${QUEUE.length}` : dateOf(day);
  const $ = id => document.getElementById(id);
  const load = () => { stopReplay(); R = 0; const a = pz().answer; S = saved[a] || { level: 1, tries: [], done: 0, won: 0, log: [] }; S.log = S.log || []; saved[a] = S; };

  // Replay: once a puzzle is done, step back through the stages. R is the stage being looked at (1 = the
  // start); 0 = the finished tree.
  // dev only: the user's own 1–5 rating, kept in this browser until the level editor saves it to the file.
  const MYKEY = 'rootword-ratings';
  let mine = {}; if (PROTOTYPE) try { mine = JSON.parse(localStorage.getItem(MYKEY)) || {}; } catch (e) {}
  const myRating = a => a in mine ? mine[a] : (D.ratings || {})[a] || 0;
  // ...and free-text feedback on the puzzle, kept the same way. Read afresh each time, as the editor can change it too.
  const FBKEY = 'rootword-feedback';
  const feedback = () => { try { return JSON.parse(localStorage.getItem(FBKEY)) || {}; } catch (e) { return {}; } };
  function renderMine() {
    const a = pz().answer, f = feedback(), text = a in f ? f[a] : (D.feedback || {})[a] || '';
    $('myfeed').style.display = 'block';
    if ($('myfeed').value !== text) $('myfeed').value = text;
    const r = myRating(pz().answer);
    $('myrate').style.display = 'flex';
    $('myrate').innerHTML = 'your rating ' + [1, 2, 3, 4, 5].map(i => `<button type="button" data-n="${i}" aria-pressed="${i === r}">${i}</button>`).join('');
  }
  if (PROTOTYPE) $('myfeed').addEventListener('input', () => {
    const f = feedback(); f[pz().answer] = $('myfeed').value;
    try { localStorage.setItem(FBKEY, JSON.stringify(f)); } catch (err) {}
  });
  if (PROTOTYPE) $('myrate').addEventListener('click', e => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    const a = pz().answer; mine[a] = myRating(a) === +b.dataset.n ? 0 : +b.dataset.n;   // the same number again clears it
    try { localStorage.setItem(MYKEY, JSON.stringify(mine)); } catch (err) {} renderMine();
  });

  let R = 0, timer = 0;
  function stopReplay() { clearInterval(timer); timer = 0; }
  // What happened at each stage, from the log (x wrong guess, c clue, p found a part, y solved):
  // { said: [...], free: parts opened there }
  function history(n) {
    const at = Array.from({ length: n + 2 }, () => ({ said: [], free: [] })); let k = 1, t = 0, f = 0;
    for (const e of S.log) {
      const h = at[Math.min(k, n)];
      if (e === 'x') { h.said.push('you guessed “' + (S.tries[t++] || '?') + '”'); k++; }
      else if (e === 'p') { h.said.push('you found “' + (S.tries[t++] || '+?').slice(1) + '”'); h.free.push((S.free || [])[f++]); }
      else if (e === 'c') { h.said.push(k >= n ? 'you asked for the answer' : 'you took a clue'); k++; }
      else if (e === 'y') h.said.push('you got it!');
    }
    return at;
  }
  function renderReplay(n, at) {
    $('replay').style.display = S.done ? 'flex' : 'none'; if (!S.done) return;
    const cur = R || n + 1;
    $('steps').innerHTML = Array.from({ length: n + 1 }, (_, i) => `<button type="button" data-r="${i + 1}"${cur === i + 1 ? ' aria-current="step"' : ''}>${i === n ? 'Answer' : i ? 'Clue ' + i : 'Start'}</button>`).join('');
    $('play').textContent = timer ? 'Stop' : 'Replay';
    const last = at.reduce((m, h, i) => h.said.length ? i : m, 0);
    $('said').textContent = cur > n ? '' : at[cur].said.join(', then ') || (last && cur > last ? 'you didn’t need this one' : '');
  }
  function goTo(r) { const n = N(pz()); if (r < 1 || r > n + 1) return; R = r > n ? 0 : r; render(); }
  $('steps').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) { stopReplay(); goTo(+b.dataset.r); $('steps').querySelector('[aria-current]').focus({ preventScroll: true }); } });
  $('play').addEventListener('click', () => {
    if (timer) { stopReplay(); render(); return; }
    timer = setInterval(() => { if (R === N(pz())) stopReplay(); goTo(R + 1); }, 2000);
    goTo(1);
    if ($('wrap').getBoundingClientRect().bottom > innerHeight) $('replay').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  addEventListener('keydown', e => {
    if (!S.done || $('howto').open || e.target.id === 'myfeed' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault(); stopReplay(); goTo((R || N(pz()) + 1) + (e.key === 'ArrowRight' ? 1 : -1));
  });

  function render() {
    const P = pz(), n = N(P);
    if (!S.done) { stopReplay(); R = 0; }
    const L = R || (S.done ? n + 1 : Math.min(S.level, n)), at = history(n);
    // keep the finished tree's height while replaying, so the page doesn't jump
    $('wrap').style.minHeight = R ? ($('wrap').style.minHeight || $('wrap').offsetHeight + 'px') : '';
    $('tree').innerHTML = R ? treeHTML(P, R, { free: at.slice(0, R + 1).flatMap(h => h.free), justFree: at[R].free }) : treeHTML(P, L, { done: S.done, free: S.free, justFree });
    renderReplay(n, at);
    if (PROTOTYPE) renderMine();
    $('pno').textContent = title();
    $('prev').disabled = qi >= 0 ? !qi : day <= 0; $('next').disabled = qi >= 0 ? qi >= QUEUE.length - 1 : day >= today;
    if (QUEUE.length) { $('newq').style.display = ''; $('newq').textContent = qi >= 0 ? 'back to daily puzzles' : `new puzzles (${unplayed().length} to play)`; }
    $('pips').innerHTML = Array.from({ length: n }, (_, i) => `<span class="pip${i < L ? ' on' : ''}" data-i="${i + 1}"></span>`).join('');
    if (PROTOTYPE) $('pips').querySelectorAll('.pip').forEach(p => { p.style.cursor = 'pointer'; p.title = 'Go to clue ' + p.dataset.i; p.onclick = () => { S.level = +p.dataset.i; S.done = 0; S.won = 0; store(); render(); }; });
    $('stage').textContent = S.done ? '' : L + '/' + n;
    $('tries').innerHTML = S.tries.map(t => t[0] === '+' ? `<span class="part">${esc(t.slice(1))}</span>` : `<s>${esc(t)}</s>`).join('');
    $('form').style.display = S.done ? 'none' : 'flex';
    $('more').textContent = L >= n ? 'Reveal' : 'Clue';
    $('end').style.display = S.done ? 'flex' : 'none';
    if (S.done) {
      // set like a dictionary entry: headword · part of speech · definition
      const dot = ' <span class="dot">·</span> ';
      $('endw').innerHTML = `<b>${esc(P.answer)}</b>` + (P.pos ? dot + `<i>${esc(P.pos)}</i>` : '') + (P.def ? dot + esc(P.def) : '');
      $('ends').textContent = (S.won ? Math.min(S.level, n) : 'X') + '/' + n;
      // sources: Wiktionary pages, "page#Language" (falls back to the English entry)
      const wk = s => { const [page, lang] = s.split('#'), name = page.replace(/^Reconstruction:[^/]+\//, '*');
        return `<a href="https://en.wiktionary.org/wiki/${encodeURIComponent(page.replace(/ /g, '_'))}#${encodeURIComponent(lang)}">${lang && lang !== 'English' ? esc(lang.replace(/_/g, ' ')) + ' ' : ''}${esc(name)}</a>`; };
      $('wik').innerHTML = 'Wiktionary: ' + (P.src || [P.answer + '#English']).map(wk).join(', ');
      $('note').textContent = P.note || '';
      $('share').textContent = 'Copy result';
      const lv = Math.min(S.level, n);
      $('cheer').textContent = !S.won ? 'Better luck next time!'
        : lv === 1 ? 'You got the rootword in one!'
        : (['', '', 'Brilliant!', 'Nicely done!', 'Got it!'][lv] || 'Phew, got it!');
      $('end').className = S.won ? (lv === 1 ? 'win ace' : 'win') : '';
    }
    size();
  }
  let lastNarrow = narrow();
  addEventListener('resize', () => { if (narrow() !== lastNarrow) { lastNarrow = narrow(); render(); } else size(); });
  function size() {
    const t = $('tree'); t.style.zoom = 1;
    const w = $('wrap').clientWidth, full = t.scrollWidth;
    t.style.zoom = fit ? Math.max(narrow() ? .5 : .62, Math.min(1, w / full)) : 1;
    $('zoom').textContent = full > w ? (fit ? '100%' : 'Fit') : '';
  }
  // fanfare for guessing it before any clue
  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cols = ['#ffd75e', '#8fa8d6', '#86c29c', '#e3a199', '#b39ce0', '#e0b56f', '#e49cc0'];
    for (let i = 0; i < 90; i++) {
      const c = document.createElement('span'); c.className = 'confetti';
      c.style.left = Math.random() * 100 + 'vw'; c.style.background = cols[i % cols.length];
      c.style.animationDelay = Math.random() * .4 + 's';
      c.style.setProperty('--t', 1.8 + Math.random() * 1.4 + 's');
      c.style.setProperty('--dx', (Math.random() - .5) * 200 + 'px');
      c.style.setProperty('--r', (Math.random() - .5) * 1440 + 'deg');
      document.body.appendChild(c); setTimeout(() => c.remove(), 4000);
    }
  }
  const clean = RW.norm;   // guesses ignore case, accents, spaces and punctuation
  // the guess c names box x: its word, or another spelling listed in x.alt ("pajamas, pjs")
  // or, if `loose`, one of those with a regular ending added or dropped (plural, -ed, -ing…)
  const names = (c, x, loose) => !!c && [x.w, ...(x.alt || '').split(',')].some(w => loose ? !/^\s*-|-\s*$/.test(w) && RW.sameWord(clean(w), c) : clean(w) === c);
  function advance() { justFree = []; if (S.level >= N(pz())) { S.done = 1; S.won = 0; } else S.level++; store(); render(); if (S.done) scrollTo({ top: 0, behavior: 'smooth' }); }
  $('form').addEventListener('submit', e => {
    e.preventDefault(); const g = $('guess').value.trim(); if (!g || S.done) return;
    const P = pz(), c = clean(g); $('guess').value = '';
    // exact matches first, so “flicks” opens the box flicks rather than flick
    const english = []; walk(P.tree, x => { if (x !== P.tree && x.l === RW.E) english.push(x); });
    let parts = english.filter(x => names(c, x));
    const won = c === clean(P.answer) || names(c, P.tree) || (!parts.length && names(c, P.tree, true));
    if (!parts.length) parts = english.filter(x => names(c, x, true));
    if (won) { S.log.push('y'); S.done = 1; S.won = 1; justFree = []; store(); render(); if (S.level === 1) confetti(); scrollTo({ top: 0, behavior: 'smooth' }); return; }
    // a guess that names one of the English parts opens it for free
    if (parts.length) {
      const L = S.level; if (parts.every(x => view(x, L, P, S.free || []).word)) { justFree = []; render(); return; }
      S.log.push('p'); S.free = [...(S.free || []), parts[0].w]; S.tries.push('+' + g); justFree = [parts[0].w]; store(); render(); return;
    }
    justFree = []; S.tries.push(g); S.log.push('x'); advance();
  });
  $('more').addEventListener('click', () => { S.log.push('c'); advance(); });
  if (PROTOTYPE) {
    $('reset').style.display = ''; $('reset').addEventListener('click', () => { saved = {}; justFree = []; store(); load(); render(); });
    $('editlink').style.display = '';
    $('newq').addEventListener('click', () => { justFree = []; qi = qi >= 0 ? -1 : openQueue(); window.history.replaceState(null, '', qi >= 0 ? '#new' : location.pathname); load(); render(); scrollTo(0, 0); });
  }
  if (usingDraft) { $('draft').style.display = ''; $('dropdraft').onclick = () => { localStorage.removeItem(DRAFT); location.reload(); }; }
  $('help').addEventListener('click', () => $('howto').showModal());
  $('howto').addEventListener('click', e => { if (e.target === $('howto')) $('howto').close(); });
  $('prev').addEventListener('click', () => { justFree = []; if (qi > 0) { qi--; load(); render(); } else if (qi < 0 && day > 0) { day--; load(); render(); } });
  $('next').addEventListener('click', () => { justFree = []; if (qi >= 0) { if (qi < QUEUE.length - 1) { qi++; load(); render(); } } else if (day < today) { day++; load(); render(); } });
  $('zoom').addEventListener('click', () => { fit = !fit; size(); });
  $('share').addEventListener('click', async () => {
    const n = N(pz()), sq = S.log.map(e => ({ x: '⬛', c: '⬛', y: '🟩' })[e] || '').join('');   // one black per clue used, green for solved; finding a part costs nothing, so no square
    const txt = ['Rootword', title(), (S.won ? Math.min(S.level, n) : 'X') + '/' + n, sq, SITE].join('\n');
    // The Clipboard API needs a secure page (https or localhost) and may be blocked in embedded views,
    // so fall back to the older copy command, then to showing the text to copy by hand.
    let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch (err) {
      const t = document.createElement('textarea'); t.value = txt; t.setAttribute('readonly', '');
      t.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(t); t.select();
      try { ok = document.execCommand('copy'); } catch (e) {} t.remove();
    }
    if (ok) { $('share').textContent = 'Copied!'; setTimeout(() => { $('share').textContent = 'Copy result'; }, 2000); }
    else prompt('Copy your result:', txt);
  });
  new ResizeObserver(size).observe($('wrap'));
  load(); render();
})();
