// Rootword engine: shared by the game (game.js), the level editor (editor.js)
// and the command-line checker (tools/check.js). No DOM access at load time.
//
// A puzzle is { answer, def, note?, tree, stages }.
// A tree node is { l: language, w: word, g: meaning, p: [parents], t?, id?, r?, j?, c?, u?, h?, alt? }.
// stages[0] is what shows at the start, stages[1] what clue 1 adds, and so on. Each item is
// "type:key" — w word, g meaning, t transliteration, c description, j join label — and the key
// names one box by its id, transliteration or word. Nothing is hidden or revealed implicitly:
// a stage shows exactly the items listed in it and the stages before it. After the last stage
// comes the reveal, where everything shows.
(function (root) {
  const E = 'English';
  const TYPES = { w: 'word', g: 'meaning', t: 'translit.', c: 'description', j: 'join label' };
  const norm = s => (s || '').toLowerCase().replace(/æ/g, 'ae').normalize('NFD').replace(/[^a-z]/g, '');
  const lev = (a, b) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  };
  // Regular English endings of a word: plural, -ed, -ing (letters only, from norm).
  function forms(w) {
    const out = [w + 's'], e = w.endsWith('e'), cy = /[^aeiou]y$/.test(w), stem = e ? w.slice(0, -1) : cy ? w.slice(0, -1) + 'i' : w;
    if (/(s|x|z|ch|sh|o)$/.test(w)) out.push(w + 'es');
    if (cy) out.push(stem + 'es');
    out.push(stem + 'ed', (e ? stem : w) + 'ing');
    if (/[^aeiou][aeiou][bdgklmnprt]$/.test(w)) for (const end of ['ed', 'ing']) out.push(w + w.slice(-1) + end);
    if (w.endsWith('man')) out.push(w.slice(0, -3) + 'men');
    if (/.{4}us$/.test(w)) out.push(w.slice(0, -2) + 'i');
    return out;
  }
  // The same word apart from a regular ending, either way round (slogans ~ slogan, pant ~ pants).
  const sameWord = (a, b) => a === b || (Math.min(a.length, b.length) >= 3 && (forms(a).includes(b) || forms(b).includes(a)));
  function walk(t, f, parent = null) { f(t, parent); (t.p || []).forEach(c => walk(c, f, t)); }
  const nodes = P => { const a = []; walk(P.tree, x => a.push(x)); return a; };
  const has = (k, x) => k === x.w || k === x.t || k === x.id;
  const find = (P, k) => nodes(P).filter(x => has(k, x));
  const split = z => { const i = z.indexOf(':'); return [z.slice(0, i), z.slice(i + 1)]; };

  // Fill in defaults and reset caches. Call again after editing a puzzle.
  function prep(P) {
    walk(P.tree, x => { x.p = x.p || []; });
    P.stages = P.stages && P.stages.length ? P.stages : [[]];
    P._memo = new Map();
    return P;
  }
  // Boxes marked h are left out of the game's tree: the older box above joins straight on to the one
  // below, keeping both line labels. A box where branches meet can't be left out (they would have
  // nowhere to join), so h does nothing there. Returns P itself when nothing is hidden.
  function visible(P) {
    if (!nodes(P).some(x => x.h && x !== P.tree)) return P;
    const kept = new Set();
    const copy = (x, at) => {
      const p = x.p.map((c, i) => copy(c, at + '.' + i)).filter(Boolean);
      if (x.h && x !== P.tree && p.length < 2) {
        if (!p.length) return null;
        const r = [...new Set([p[0].r, x.r].filter(Boolean))].join(', ');
        if (r) p[0].r = r;
        if (x.u) p[0].u = 1;
        return p[0];
      }
      kept.add(x);
      return { ...x, p, at };                             // at: its path in the full tree, for the editor
    };
    const tree = copy(P.tree, '0');
    const stages = P.stages.map(s => s.filter(z => { const m = find(P, split(z)[1]); return !m.length || m.some(x => kept.has(x)); }));
    return prep({ ...P, tree, stages });
  }
  const N = P => P.stages.length;                     // stages before the reveal; stage 1 is the start

  // The set of "type:key" items showing at stage k (1-based), as a Set of node+type strings.
  function shown(P, k) {
    const m = P._memo || (P._memo = new Map());
    if (!m.has(k)) {
      const out = new Map();                             // node -> Set of types
      for (const z of P.stages.slice(0, k).flat()) {
        const [t, key] = split(z);
        for (const x of find(P, key)) { if (!out.has(x)) out.set(x, new Set()); out.get(x).add(t); }
      }
      m.set(k, out);
    }
    return m.get(k);
  }
  // What a player sees on box x at stage k. k > N is the reveal. `free` = words opened by guessing English parts.
  function view(x, k, P, free = []) {
    if (k > N(P)) return { word: true, gloss: !!x.g, tr: !!x.t && x.t !== x.w, cat: false, join: true };
    const s = shown(P, k).get(x) || new Set(), word = s.has('w') || free.some(f => has(f, x));
    return { word, gloss: s.has('g') && !!x.g, tr: word && s.has('t') && !!x.t && x.t !== x.w, cat: !word && s.has('c') && !!x.c, join: s.has('j') };
  }

  const fam = l => /English/.test(l) ? 'en' : /Germanic|Norse|Danish|Swedish|Norwegian|Dutch|German|Saxon|Frankish/.test(l) ? 'gem'
    : /Latin|Italic|French|Norman|Portuguese|Spanish|Italian|Catalan|Venetian/.test(l) ? 'ita' : /Greek|Hellenic/.test(l) ? 'grk'
    : /Indo-Iranian|Iranian|Persian|Sanskrit|Marathi|Punjabi|Urdu|Hindi|Hindustani|Bactrian|Indo-Aryan|Avestan/.test(l) ? 'iir'
    : /Indo-European/.test(l) ? 'pie' : /Japanese/.test(l) ? 'jp' : 'oth';
  const ABBR = { 'Proto-Indo-European': 'PIE', 'Proto-Germanic': 'Proto-Germ.', 'Proto-Polynesian': 'Proto-Polyn.', 'Proto-Celtic': 'Proto-Celt.', 'Middle English': 'Mid. English', 'Old English': 'Old Eng.', 'Ancient Greek': 'Greek', 'Medieval Latin': 'Med. Latin', 'Vulgar Latin': 'Vulg. Latin', 'Classical Persian': 'Persian', 'Scottish Gaelic': 'Sc. Gaelic', 'Anglo-Norman': 'Anglo-Norm.', 'Middle Chinese': 'Mid. Chinese', 'Low German': 'Low Ger.', 'Old Persian': 'Old Pers.', 'Middle High German': 'MHG', 'Old High German': 'OHG', 'Proto-Sino-Tibetan': 'Proto-Sino-Tib.', 'Proto-Iranian': 'Proto-Iran.' };
  const narrow = () => typeof innerWidth !== 'undefined' && innerWidth < 600;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // HTML for a whole tree at stage L.
  //   o.done: game over (show everything, no highlights)
  //   o.free / o.justFree: words opened by guessing English parts (all / just now)
  //   o.paths: add data-path to each box (the editor uses this to pick boxes); o.selected: selected path
  function treeHTML(P, L, o = {}) {
    const n = N(P), done = !!o.done || L > n, fresh = !done && L > 1, free = o.free || [];
    let rootNode = P.tree;
    const box = (x, path) => {
      path = x.at || path;
      const v = done ? view(x, n + 1, P) : view(x, L, P, free), pv = fresh ? view(x, L - 1, P, free) : {};
      const nW = (fresh && v.word && !pv.word) || (!done && (o.justFree || []).some(f => has(f, x))), nG = fresh && v.gloss && !pv.gloss;
      const lang = `<span class="l">${esc(narrow() ? (ABBR[x.l] || x.l) : x.l)}</span>`;
      const g = v.gloss ? `<span class="g${nG ? ' nw' : ''}">${esc(x.g)}</span>` : '';
      const attr = (o.paths ? ` data-path="${path}"` : '') + (o.selected === path ? ' data-sel="1"' : '');
      const cls = `n f-${fam(x.l)}${x === rootNode ? ' root' : ''}${nW || nG ? ' nw' : ''}`;
      if (!v.word) {
        const nc = v.cat && fresh && !pv.cat;
        return `<div class="${cls}${nc ? ' nw' : ''} h"${attr}>${lang}<span class="w${v.cat ? ' cat' : ''}${nc ? ' nwt' : ''}">${v.cat ? '[' + esc(x.c) + ']' : '?'}</span>${g}</div>`;
      }
      const trNew = fresh && v.tr && !pv.tr;
      const tr = v.tr ? ` <span class="t${trNew ? ' nwt' : ''}">${esc(x.t)}</span>` : '';
      return `<div class="${cls}${trNew && !nW && !nG ? ' nw' : ''}"${attr}>${lang}<span class="w${nW ? ' nwt' : ''}">${esc(x.w)}</span>${tr}${g}</div>`;
    };
    const branch = (x, path) => {
      let h = '';
      if (x.p.length) {
        h += `<div class="ps">${x.p.map((c, i) => branch(c, path + '.' + i)).join('')}</div>`;
        if (x.j && x.p.length > 1) {
          const on = done || view(x, L, P).join, nw = fresh && on && !view(x, L - 1, P).join;
          h += `<div class="v lab"><i${nw ? ' class="nwt"' : ''}>${on ? esc(x.j) : '???'}</i></div>`;
        } else h += '<div class="v"></div>';
      }
      h += box(x, path);
      if ((x.r || x.u) && x !== rootNode) h += `<div class="v lab"><i>${esc(x.r || '')}${x.u ? `<small>${x.r ? ' ' : ''}(uncertain)</small>` : ''}</i></div>`;
      return `<div class="br">${h}</div>`;
    };
    return branch(P.tree, '0');
  }

  // Problems with a puzzle, as human-readable strings.
  function lint(P) {
    const V = visible(P);
    if (V !== P) {
      const seen = new Set(nodes(V).map(x => x.at)), out = [];
      const go = (x, at) => { if (x.h && seen.has(at)) out.push(`“${x.w}” can’t be hidden while two or more branches meet at it`); x.p.forEach((c, i) => go(c, at + '.' + i)); };
      go(P.tree, '0');
      return [...out, ...lint({ ...V, tree: JSON.parse(JSON.stringify(V.tree, (k, v) => k === 'h' || k === 'at' ? undefined : v)) })];
    }
    const out = [], all = nodes(P), A = norm(P.answer);
    P.stages.forEach((s, i) => {
      const where = i ? `Clue ${i}` : 'Start';
      for (const z of s) {
        const [t, k] = split(z), m = all.filter(x => has(k, x));
        if (!TYPES[t]) out.push(`${where}: unknown item “${z}”`);
        else if (!m.length) out.push(`${where}: “${k}” doesn’t match any box`);
        else if (m.length > 1) out.push(`${where}: “${k}” matches ${m.length} boxes (give one an id)`);
        else {
          const x = m[0], text = norm(t === 'w' ? x.w : t === 'g' ? x.g : t === 't' ? x.t : '');
          if (x === P.tree && t === 'w') out.push(`${where}: shows the answer box’s word`);
          else if (text.length >= 2 && (text.includes(A) || (!i && t !== 'g' && text.length >= 4 && lev(text, A) <= 2))) out.push(`${where}: “${t === 'g' ? x.g : t === 't' ? x.t : x.w}” gives away the answer`);
          if (t === 't' && !P.stages.slice(0, i + 1).flat().includes('w:' + k)) out.push(`${where}: translit. of “${x.w}” shows nothing until its word is shown`);
        }
      }
      if (i && !s.length) out.push(`${where} is empty`);
    });
    for (let k = 2; k <= N(P); k++) {
      const a = shown(P, k - 1), b = shown(P, k);
      let added = false; for (const [x, ts] of b) for (const t of ts) if (!(a.get(x) || new Set()).has(t)) added = true;
      if (!added) out.push(`Clue ${k - 1} reveals nothing new`);
    }
    if (!P.stages[0].length) out.push('Nothing is visible at the start');
    // weekday puzzles: the start + 3 clues; Saturday "big" puzzles (big: 1): the start + 5 clues
    const want = P.big ? 6 : 4;
    if (N(P) !== want) out.push(`${N(P)} stages: ${P.big ? 'a big (Saturday) puzzle has 6 (the start + 5 clues)' : 'every weekday puzzle has 4 (the start + 3 clues)'}`);
    return out;
  }

  const RW = { E, TYPES, norm, lev, forms, sameWord, walk, nodes, has, find, split, prep, visible, N, shown, view, lint, fam, esc, narrow, ABBR, treeHTML };
  if (typeof module !== 'undefined') module.exports = RW; else root.RW = RW;
})(typeof window !== 'undefined' ? window : globalThis);
