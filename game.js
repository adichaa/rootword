// Rootword game. Data comes from data/puzzles.js (window.ROOTWORD); the engine from engine.js (window.RW).
(function () {
  const { walk, prep, N, view, treeHTML, narrow, esc } = RW;
  let D = window.ROOTWORD;
  // Dev mode runs locally (localhost, 127.0.0.1, or a file opened from disk): browse every puzzle with
  // the arrows, jump to any clue, reset, the editor link, and the editor's draft. Anywhere else (the
  // live site) is prod: only today's puzzle, by the player's local date.
  const PROTOTYPE = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\]|)$/.test(location.hostname);
  // Playtesting: the level editor saves a draft in this browser; if there is one, play that instead.
  const DRAFT = 'rootword-editor-draft';
  let usingDraft = false;
  if (PROTOTYPE) try { const d = JSON.parse(localStorage.getItem(DRAFT)); if (d && d.puzzles) { D = d; usingDraft = true; } } catch (e) {}
  const PUZZLES = D.puzzles.map(prep), ORDER = D.order, SAT = D.saturday || [], OLD_ORDER = D.oldOrder || [];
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
  const pz = () => BY[answerFor(day)];
  const $ = id => document.getElementById(id);
  const load = () => { const a = pz().answer; S = saved[a] || { level: 1, tries: [], done: 0, won: 0, log: [] }; S.log = S.log || []; saved[a] = S; };

  function render() {
    const P = pz(), n = N(P), L = S.done ? n + 1 : Math.min(S.level, n);
    $('tree').innerHTML = treeHTML(P, L, { done: S.done, free: S.free, justFree });
    $('pno').textContent = dateOf(day);
    $('prev').disabled = day <= 0; $('next').disabled = day >= today;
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
  const clean = s => s.toLowerCase().replace(/[^a-z]/g, '');
  function advance() { justFree = []; if (S.level >= N(pz())) { S.done = 1; S.won = 0; } else S.level++; store(); render(); if (S.done) scrollTo({ top: 0, behavior: 'smooth' }); }
  $('form').addEventListener('submit', e => {
    e.preventDefault(); const g = $('guess').value.trim(); if (!g || S.done) return;
    const P = pz(), c = clean(g); $('guess').value = '';
    if (c === clean(P.answer)) { S.log.push('y'); S.done = 1; S.won = 1; justFree = []; store(); render(); if (S.level === 1) confetti(); scrollTo({ top: 0, behavior: 'smooth' }); return; }
    // a guess that names one of the English parts opens it for free
    const parts = []; walk(P.tree, x => { if (x !== P.tree && x.l === RW.E && clean(x.w) === c) parts.push(x); });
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
  }
  if (usingDraft) { $('draft').style.display = ''; $('dropdraft').onclick = () => { localStorage.removeItem(DRAFT); location.reload(); }; }
  $('help').addEventListener('click', () => $('howto').showModal());
  $('howto').addEventListener('click', e => { if (e.target === $('howto')) $('howto').close(); });
  $('prev').addEventListener('click', () => { justFree = []; if (day > 0) { day--; load(); render(); } });
  $('next').addEventListener('click', () => { justFree = []; if (day < today) { day++; load(); render(); } });
  $('zoom').addEventListener('click', () => { fit = !fit; size(); });
  $('share').addEventListener('click', async () => {
    const n = N(pz()), sq = S.log.map(e => ({ x: '⬛', c: '⬛', p: '⬛', y: '🟩' })[e]).join('');   // solved is green; everything else black
    const txt = ['Rootword', dateOf(day), (S.won ? Math.min(S.level, n) : 'X') + '/' + n, sq, SITE].join('\n');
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
