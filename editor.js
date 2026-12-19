// Rootword level editor. Edits a copy of window.ROOTWORD, autosaves it as a draft in this browser
// (the game plays the draft too), and saves (Chrome/Edge) or exports a new data/puzzles.js.
(function () {
  const { walk, prep, has, N, view, lint, esc, treeHTML, split, TYPES } = RW;
  const DRAFT = 'rootword-editor-draft';
  const $ = id => document.getElementById(id);
  const clone = o => JSON.parse(JSON.stringify(o, (k, v) => k === '_memo' ? undefined : v));

  // BASE: the data/puzzles.js a draft started from, so Save can tell if the file changed since.
  const BASEKEY = DRAFT + '-base', fileJSON = R => JSON.stringify(clone(R));
  const parseFile = t => { try { return fileJSON(JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1))); } catch (e) { return null; } };
  let baseline = fileJSON(window.ROOTWORD);   // what data/puzzles.js holds, as far as this page knows
  let D, dirty = false;
  try { D = JSON.parse(localStorage.getItem(DRAFT)); dirty = !!D; } catch (e) {}
  if (!D || !D.puzzles) { D = clone(window.ROOTWORD); dirty = false; }
  if (D.puzzles.some(p => !p.stages)) { D = clone(window.ROOTWORD); dirty = false; }   // draft from an older format
  D.saturday = D.saturday || [];
  D.puzzles.forEach(prep);
  // Each puzzle's rotation: Saturday "big" puzzles have their own list.
  const listOf = p => p.big ? D.saturday : D.order;

  let cur = D.order[0] || D.puzzles[0].answer, L = 1, sel = '0';
  const P = () => D.puzzles.find(p => p.answer === cur);
  const nodeAt = path => path.split('.').slice(1).reduce((x, i) => x && x.p[+i], P().tree);
  const parentOf = path => { const a = path.split('.'); return a.length > 1 ? nodeAt(a.slice(0, -1).join('.')) : null; };
  const nodes = () => { const a = []; walk(P().tree, x => a.push(x)); return a; };
  const S = () => P().stages;

  function save() {
    const p = P(); p._memo = new Map();
    try {
      if (!localStorage.getItem(DRAFT)) localStorage.setItem(BASEKEY, baseline);
      localStorage.setItem(DRAFT, JSON.stringify(clone(D)));
    } catch (e) {}
    dirty = true; render();
  }
  const retree = () => { prep(P()); save(); };

  // A key that names exactly this box; adds an id when word/transliteration are ambiguous.
  function keyFor(x) {
    const all = nodes(), uniq = k => k && all.filter(y => has(k, y)).length === 1;
    if (uniq(x.id)) return x.id;
    if (uniq(x.t)) return x.t;
    if (uniq(x.w)) return x.w;
    let base = (x.w || 'box').replace(/[^\p{L}\p{N}]+/gu, '') || 'box', id = base, i = 2;
    while (all.some(y => has(id, y))) id = base + i++;
    x.id = id; return id;
  }
  const itemsFor = (s, x, t) => s.filter(z => { const [ty, k] = split(z); return ty === t && has(k, x); });
  const label = TYPES;
  const earliest = (x, t) => { const i = S().findIndex(s => itemsFor(s, x, t).length); return i; };   // -1 = never

  // Show (or stop showing) item type t on box x from stage index i.
  function toggle(i, x, t) {
    const s = S()[i], found = itemsFor(s, x, t);
    if (found.length) found.forEach(z => s.splice(s.indexOf(z), 1));
    else { S().forEach(st => itemsFor(st, x, t).forEach(z => st.splice(st.indexOf(z), 1))); s.push(t + ':' + keyFor(x)); }
    save();
  }
  // Copy what this stage shows on box x to every older box above it (where not already shown).
  function spreadUp(i, x) {
    const s = S()[i], types = Object.keys(TYPES).filter(t => itemsFor(s, x, t).length);
    walk(x, y => { if (y === x) return; for (const t of types) { const has_ = t === 'w' || (t === 'g' && y.g) || (t === 't' && y.t) || (t === 'c' && y.c) || (t === 'j' && y.j && y.p.length > 1); const e = earliest(y, t); if (has_ && (e < 0 || e > i)) { if (e > i) itemsFor(S()[e], y, t).forEach(z => S()[e].splice(S()[e].indexOf(z), 1)); s.push(t + ':' + keyFor(y)); } } });
    save();
  }

  // ---------- rendering ----------
  function render() {
    const p = P(), n = N(p);
    if (L > n + 1) L = n + 1;
    if (!nodeAt(sel)) sel = '0';
    // header
    const rot = new Set([...D.order, ...D.saturday]);
    $('pick').innerHTML = `<optgroup label="Rotation (Sun–Fri)">` + D.order.map((a, i) => `<option value="${esc(a)}">${i + 1}. ${esc(a)}</option>`).join('') + '</optgroup>'
      + `<optgroup label="Saturday rotation (big)">` + D.saturday.map((a, i) => `<option value="${esc(a)}">${i + 1}. ${esc(a)}</option>`).join('') + '</optgroup>'
      + `<optgroup label="Not in rotation (by rating)">${D.puzzles.filter(q => !rot.has(q.answer)).sort((a, b) => (b.q || 0) - (a.q || 0)).map(q => `<option value="${esc(q.answer)}">${q.q ? '★' + q.q + ' ' : ''}${q.big ? '[big] ' : ''}${esc(q.answer)}</option>`).join('')}</optgroup>`;
    $('pick').value = cur;
    $('savedNote').textContent = dirty ? 'Draft saved in this browser — export to keep it' : 'No changes';
    $('mAnswer').value = p.answer; $('mDef').value = p.def || ''; $('mPos2').value = p.pos || ''; $('mNote').value = p.note || ''; $('mQ').value = p.q || '';
    $('mBig').checked = !!p.big; $('mRot').checked = rot.has(p.answer); $('mPos').value = rot.has(p.answer) ? listOf(p).indexOf(p.answer) + 1 : ''; $('mPos').disabled = !rot.has(p.answer);
    // stage tabs
    const tabs = [...S().map((_, i) => i ? 'Clue ' + i : 'Start'), 'Reveal'];
    $('tabs').innerHTML = tabs.map((t, i) => `<button class="tab${i + 1 === L ? ' on' : ''}" data-l="${i + 1}">${t}</button>`).join('');
    $('tabInfo').textContent = L > n ? 'The reveal: everything shows.' : (L === 1 ? 'What players see before any clue.' : `After clue ${L - 1}. Yellow = new on this clue.`) + ' Click a box to choose what this stage shows on it.';
    // tree
    $('etree').innerHTML = treeHTML(p, L, { paths: true, selected: sel });
    // warnings
    const w = lint(p);
    $('warn').innerHTML = w.length ? '<b>Check:</b> ' + w.map(esc).join(' · ') : '';
    const adv = ADVICE.advice(p);
    $('adv').innerHTML = adv.length ? '<b>Worth a look</b> (from the guide; judgement calls):<ul>' + adv.map(a => '<li>' + esc(a) + '</li>').join('') + '</ul>' : '';
    // clue list
    const all = nodes();
    $('clues').innerHTML = S().map((s, i) => `<div class="clue${L === i + 1 ? ' cur' : ''}"><b data-l="${i + 1}">${i ? 'Clue ' + i : 'Start'}</b><div class="chips">${s.map((z, j) => {
      const [ty, k] = split(z), m = all.filter(x => has(k, x)), x = m[0];
      const txt = `${label[ty] || ty}: ${x ? (ty === 'c' ? '[' + x.c + ']' : x === p.tree ? 'the answer' : (x.w || k)) : k}`;
      return `<span class="chip${m.length === 1 ? '' : ' bad'}"><span data-k="${esc(k)}" data-l="${i + 1}">${esc(txt)}</span><button data-mv="${i},${j},-1" title="Move to the stage before">‹</button><button data-mv="${i},${j},1" title="${i === S().length - 1 ? 'Move to the reveal' : 'Move to the stage after'}">›</button><button data-del="${i},${j}" title="Remove">×</button></span>`;
    }).join('') || '<span class="note">empty</span>'}</div><button class="tiny" data-ins="${i}" title="Insert an empty clue after this stage">+ after</button>${i ? `<button class="tiny" data-rm="${i}" title="Delete this clue">delete</button>` : ''}</div>`).join('')
      + (() => { const rest = []; for (const x of all) for (const t of kindsOf(x, p)) if (earliest(x, t) < 0) rest.push([t, x]);
          return `<div class="clue${L > n ? ' cur' : ''}"><b data-l="${n + 1}">Reveal</b><div class="chips">${rest.map(([t, x]) => `<span class="chip"><span>${esc(label[t] + ': ' + (t === 'c' ? '[' + x.c + ']' : x === p.tree ? 'the answer' : x.w))}</span><button data-rev="${t},${all.indexOf(x)}" title="Move to the last clue">‹</button></span>`).join('') || '<span class="note">nothing — everything shows before the reveal</span>'}</div></div>`; })();
    renderSide();
  }

  const kindsOf = (x, p) => Object.keys(TYPES).filter(t => (t === 'w' && x !== p.tree) || (t === 'g' && x.g && x !== p.tree) || (t === 't' && x.t && x.t !== x.w) || (t === 'c' && x.c) || (t === 'j' && x.j && x.p.length > 1));
  const stageName = i => i < 0 ? 'only at the reveal' : i ? 'clue ' + i : 'start';

  function renderSide() {
    const p = P(), x = nodeAt(sel), n = N(p), isRoot = x === p.tree, par = parentOf(sel);
    const f = (k, lab, ph = '') => `<label>${lab}</label><input data-f="${k}" value="${esc(x[k] || '')}" placeholder="${ph}">`;
    let h = `<h2>Box</h2><div class="fld">
      ${f('l', 'Language')}${f('w', 'Word')}${f('g', 'Meaning')}${f('t', 'Translit.', 'romanised form')}${f('id', 'Id', 'unique key (optional)')}
      ${isRoot ? '' : f('r', 'Label below', 'e.g. bor., shortened')}${x.p.length > 1 ? f('j', 'Join label', 'e.g. compound') : ''}${f('c', 'Description', 'e.g. animal')}
      <label>Uncertain</label><span><input type="checkbox" data-u ${x.u ? 'checked' : ''}> mark with “?”</span></div>
      <div class="note">Label below = how the box underneath came from this one. It always shows.</div>
      <div class="row"><button class="btn" data-act="addp">+ Older form above</button>${isRoot ? '' : '<button class="btn" data-act="left">◀</button><button class="btn" data-act="right">▶</button><button class="btn" data-act="del">Delete box</button>'}</div>`;
    const kinds = kindsOf(x, p);
    h += `<h2>Shown on this box</h2><div class="note">${kinds.map(t => `${TYPES[t]}: ${stageName(earliest(x, t))}`).join(' · ') || 'nothing to show before the reveal'}</div>`;
    if (L <= n) {
      const i = L - 1;
      const b = t => { const e = earliest(x, t), on = e === i, before = e >= 0 && e < i; return `<button class="btn${on ? ' on' : ''}" data-tog="${t}" title="${before ? 'Already shown from ' + stageName(e) + '; click to show it from here instead' : ''}">${TYPES[t]}${before ? ' ✓' : ''}</button>`; };
      h += `<div class="note">${i ? 'Clue ' + i : 'The start'} shows:</div><div class="row">${kinds.map(b).join('')}</div>
        <div class="note">Yellow = added at this stage. ✓ = already shown earlier.</div>
        ${(() => { const mine = kinds.filter(t => earliest(x, t) === i); if (!mine.length) return '';
          const mv = (t, d, lab) => { const j = i + d, ok = j >= 0 && j <= n; return `<button class="tiny" data-move="${t}" data-d="${d}" ${ok ? '' : 'disabled'} title="${ok ? 'Move to ' + (j === n ? 'the reveal' : j ? 'clue ' + j : 'the start') : ''}">${lab}</button>`; };
          return '<div class="note" style="margin-top:8px">Move to another stage:</div>' + mine.map(t => `<div class="row" style="align-items:center">${mv(t, -1, '‹ earlier')}<span style="min-width:84px;text-align:center">${TYPES[t]}</span>${mv(t, 1, 'later ›')}</div>`).join('')
            + (mine.length > 1 ? `<div class="row" style="align-items:center">${mv('*', -1, '‹ earlier')}<span style="min-width:84px;text-align:center"><b>all of these</b></span>${mv('*', 1, 'later ›')}</div>` : ''); })()}
        ${x.p.length ? '<div class="row"><button class="btn" data-act="spread">Show the same on every box above</button></div>' : ''}`;
    } else {
      const mine = kinds.filter(t => earliest(x, t) < 0);
      h += mine.length ? '<div class="note">Only at the reveal — move into the last clue:</div>' + mine.map(t => `<div class="row" style="align-items:center"><button class="tiny" data-move="${t}" data-d="-1">‹ earlier</button><span style="min-width:84px;text-align:center">${TYPES[t]}</span></div>`).join('')
        + (mine.length > 1 ? `<div class="row" style="align-items:center"><button class="tiny" data-move="*" data-d="-1">‹ earlier</button><span style="min-width:84px;text-align:center"><b>all of these</b></span></div>` : '')
        : '<div class="note">Everything on this box shows before the reveal.</div>';
    }
    $('side').innerHTML = h;
  }

  // ---------- events ----------
  $('etree').addEventListener('click', e => { const b = e.target.closest('[data-path]'); if (b) { sel = b.dataset.path; render(); } });
  $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) { L = +b.dataset.l; render(); } });
  $('clues').addEventListener('click', e => {
    const t = e.target, s = S();
    if (t.dataset.l && t.dataset.k !== undefined) { const m = nodes().find(x => has(t.dataset.k, x)); L = +t.dataset.l; if (m) selectNode(m); render(); return; }
    if (t.dataset.l) { L = +t.dataset.l; render(); return; }
    if (t.dataset.mv) { const [i, j, d] = t.dataset.mv.split(',').map(Number), to = i + d; if (to < 0) return; const z = s[i].splice(j, 1)[0]; if (to < s.length) s[to].push(z); save(); return; }
    if (t.dataset.rev) { const [ty, k] = t.dataset.rev.split(','); s[s.length - 1].push(ty + ':' + keyFor(nodes()[+k])); save(); return; }
    if (t.dataset.del) { const [i, j] = t.dataset.del.split(',').map(Number); s[i].splice(j, 1); save(); return; }
    if (t.dataset.ins) { s.splice(+t.dataset.ins + 1, 0, []); save(); return; }
    if (t.dataset.rm) { const i = +t.dataset.rm; if (s[i].length && !confirm('Delete clue ' + i + ' and its ' + s[i].length + ' items?')) return; s.splice(i, 1); save(); }
  });
  function selectNode(m) { let found = null; const go = (x, path) => { if (x === m) found = path; x.p.forEach((c, i) => go(c, path + '.' + i)); }; go(P().tree, '0'); if (found) sel = found; }
  $('addClue').onclick = () => { S().push([]); L = S().length; save(); };
  $('side').addEventListener('change', e => {
    const t = e.target, x = nodeAt(sel);
    if (t.dataset.f) {
      const k = t.dataset.f, v = t.value.trim(), before = x[k];
      // items that named this box by the value being changed are re-pointed at it
      const mine = before ? S().map(st => st.map((z, j) => has(split(z)[1], x) && split(z)[1] === before ? j : -1).filter(j => j >= 0)) : S().map(() => []);
      if (v) x[k] = v; else delete x[k]; if (k === 'l' && !v) x.l = 'English';
      if (['w', 't', 'id'].includes(k)) mine.forEach((js, i) => js.forEach(j => { S()[i][j] = split(S()[i][j])[0] + ':' + keyFor(x); }));
      retree();
    }
    else if (t.hasAttribute('data-u')) { if (t.checked) x.u = 1; else delete x.u; save(); }
  });
  $('side').addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return; const x = nodeAt(sel), par = parentOf(sel);
    if (t.dataset.tog) toggle(L - 1, x, t.dataset.tog);
    else if (t.dataset.act === 'spread') spreadUp(L - 1, x);
    else if (t.dataset.move) {
      const n = S().length, i = L - 1, j = i + +t.dataset.d, p = P(); if (j < 0 || j > n) return;
      const types = t.dataset.move === '*' ? kindsOf(x, p) : [t.dataset.move];
      if (i >= n) { for (const ty of types) if (earliest(x, ty) < 0) S()[n - 1].push(ty + ':' + keyFor(x)); }   // out of the reveal
      else for (const ty of types) itemsFor(S()[i], x, ty).forEach(z => { S()[i].splice(S()[i].indexOf(z), 1); if (j < n) S()[j].push(z); });
      L = j + 1; save();
    }
    else if (t.dataset.act === 'addp') { x.p.push({ l: 'Latin', w: 'new', g: '', p: [] }); sel = sel + '.' + (x.p.length - 1); retree(); }
    else if (t.dataset.act === 'del' && par) { if (!confirm('Delete “' + x.w + '” and everything above it?')) return; par.p.splice(par.p.indexOf(x), 1); sel = sel.split('.').slice(0, -1).join('.'); retree(); }
    else if ((t.dataset.act === 'left' || t.dataset.act === 'right') && par) { const i = par.p.indexOf(x), j = i + (t.dataset.act === 'left' ? -1 : 1); if (j < 0 || j >= par.p.length) return; [par.p[i], par.p[j]] = [par.p[j], par.p[i]]; sel = sel.split('.').slice(0, -1).concat(j).join('.'); retree(); }
  });
  $('pick').onchange = () => { cur = $('pick').value; L = 1; sel = '0'; render(); };
  const step = d => { const list = [...D.order, ...D.saturday, ...D.puzzles.map(q => q.answer).filter(a => !D.order.includes(a) && !D.saturday.includes(a))], i = list.indexOf(cur); cur = list[(i + d + list.length) % list.length]; L = 1; sel = '0'; render(); };
  $('prevP').onclick = () => step(-1); $('nextP').onclick = () => step(1);
  $('find').onchange = () => { const q = RW.norm($('find').value); if (!q) return; const m = D.puzzles.find(p => RW.norm(p.answer).includes(q)); if (m) { cur = m.answer; L = 1; sel = '0'; render(); } };
  $('mAnswer').onchange = () => { const v = $('mAnswer').value.trim(); if (!v || D.puzzles.some(q => q.answer === v)) { render(); return; } const p = P(), i = listOf(p).indexOf(p.answer); if (i >= 0) listOf(p)[i] = v; p.answer = v; p.tree.w = v; cur = v; retree(); };
  $('mDef').onchange = () => { P().def = $('mDef').value; P().tree.g = $('mDef').value; save(); };
  $('mPos2').onchange = () => { const v = $('mPos2').value.trim(); if (v) P().pos = v; else delete P().pos; save(); };
  $('mQ').onchange = () => { const v = Math.round(+$('mQ').value); if (v >= 1 && v <= 5) P().q = v; else delete P().q; save(); };
  $('mNote').onchange = () => { const v = $('mNote').value.trim(); if (v) P().note = v; else delete P().note; save(); };
  $('mRot').onchange = () => { const a = cur, O = listOf(P()), i = O.indexOf(a); if (i >= 0) O.splice(i, 1); else O.unshift(a); save(); };
  $('mPos').onchange = () => { const a = cur, O = listOf(P()), i = O.indexOf(a); if (i < 0) return; const to = Math.max(0, Math.min(O.length - 1, (+$('mPos').value || 1) - 1)); O.splice(i, 1); O.splice(to, 0, a); save(); };
  // Big (Saturday) puzzles: the start + 5 clues, played from the Saturday list. Moves the puzzle between lists.
  $('mBig').onchange = () => { const p = P(), O = listOf(p), i = O.indexOf(p.answer); if (i >= 0) O.splice(i, 1); if ($('mBig').checked) p.big = 1; else delete p.big; if (i >= 0) listOf(p).push(p.answer); save(); };
  $('newP').onclick = () => {
    const a = prompt('Answer for the new puzzle:'); if (!a || D.puzzles.some(q => q.answer === a)) return;
    D.puzzles.push(prep({ answer: a, def: '', tree: { l: 'English', w: a, g: '', p: [{ l: 'Latin', w: 'source', g: 'meaning', p: [] }] }, stages: [['w:source'], ['g:source']] }));
    D.order.unshift(a); cur = a; L = 1; sel = '0'; save();
  };
  $('discard').onclick = () => { if (!confirm('Throw away all editor changes and go back to data/puzzles.js?')) return; localStorage.removeItem(DRAFT); localStorage.removeItem(BASEKEY); location.reload(); };
  function fileText() {
    const d = clone(D), j = v => JSON.stringify(v);
    return '// Generated by the level editor (editor.html → Export). One puzzle per line.\nwindow.ROOTWORD = {\n  "order": ' + j(d.order) + ',\n  "saturday": ' + j(d.saturday || []) + ',\n  "oldOrder": ' + j(d.oldOrder || []) + ',\n  "puzzles": [\n' + d.puzzles.map(p => '    ' + j(p)).join(',\n') + '\n  ]\n};\n';
  }
  // TEMPORARY (see data/before4.js): copy only the puzzles that differ from the pre-4-stage file.
  function changedText() {
    const B = window.ROOTWORD_BEFORE_4; if (!B) return null;
    const norm = p => { const q = clone(p); prep(q); return JSON.stringify(clone({ a: q.answer, d: q.def, n: q.note || '', t: q.tree, s: q.stages })); };
    const before = new Map(B.puzzles.map(p => [p.answer, norm(p)]));
    const ch = D.puzzles.filter(p => before.get(p.answer) !== norm(p)), j = v => JSON.stringify(clone(v));
    const ord = j(D.order) !== j(B.order);
    return { n: ch.length, text: '// Rootword: only the puzzles changed in this draft (' + ch.length + ')' + (ord ? ', plus the new order' : '') + '.\n' + (ord ? 'order: ' + j(D.order) + '\n' : '') + ch.map(p => j(p)).join('\n') + '\n' };
  }
  $('export').onclick = () => {
    const blob = new Blob([fileText()], { type: 'text/javascript' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'puzzles.js'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    // Some views (like an embedded preview) block downloads, so also show the text to copy.
    let m = $('exportBox');
    if (!m) {
      m = document.createElement('div'); m.id = 'exportBox';
      m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;z-index:50';
      m.innerHTML = '<div style="background:var(--bg);padding:16px;border-radius:10px;width:min(720px,92vw)"><b>Export</b><p class="note" style="margin:6px 0">If no file downloaded, copy this text and save it as <code>data/puzzles.js</code> (or paste it to Claude).</p><textarea readonly style="width:100%;height:50vh;font:12px ui-monospace,monospace"></textarea><div class="row" style="margin-top:8px;gap:8px;display:flex"><button class="btn pri" id="exCopy">Copy</button><button class="btn" id="exChanged">Show only my changes</button><button class="btn" id="exClose">Close</button><span class="note" id="exMsg"></span></div></div>';
      document.body.appendChild(m);
      m.querySelector('#exClose').onclick = () => m.remove();
      m.querySelector('#exChanged').onclick = () => { const c = changedText(); if (!c) return; m.querySelector('textarea').value = c.text; m.querySelector('#exMsg').textContent = c.n + ' changed puzzle(s). Copy and paste this to Claude.'; };
      m.querySelector('#exCopy').onclick = async () => { const t = m.querySelector('textarea'); t.select(); let ok = false; try { await navigator.clipboard.writeText(t.value); ok = true; } catch (e) { try { ok = document.execCommand('copy'); } catch (e2) {} } m.querySelector('#exMsg').textContent = ok ? 'Copied.' : 'Select all and copy by hand (Ctrl/Cmd+A, Ctrl/Cmd+C).'; };
    }
    m.querySelector('textarea').value = fileText();
  };
  // Save straight to data/puzzles.js (File System Access API: Chrome/Edge, on localhost). The file
  // handle is kept in IndexedDB so the file is picked once; shift-click to pick a different one.
  const idb = (mode, f) => new Promise((ok, no) => {
    const r = indexedDB.open('rootword-editor', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => no(r.error);
    r.onsuccess = () => { const t = r.result.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); };
  });
  if (window.showOpenFilePicker) $('saveFile').hidden = false;
  $('saveFile').onclick = async e => {
    try {
      let h = e.shiftKey ? null : await idb('readonly', s => s.get('file')).catch(() => null);
      if (!h) {
        alert('Pick the data/puzzles.js file in your Rootword folder. The editor will remember it.');
        [h] = await showOpenFilePicker({ types: [{ description: 'JavaScript', accept: { 'text/javascript': ['.js'] } }] });
      }
      if ((await h.requestPermission({ mode: 'readwrite' })) !== 'granted') return;
      const old = await (await h.getFile()).text();
      if (!old.includes('window.ROOTWORD') && !confirm(h.name + " doesn't look like a Rootword puzzles file. Overwrite it anyway?")) return;
      // Warn if the file on disk changed since this draft started (e.g. edited by a script or by Claude).
      const disk = parseFile(old), base = localStorage.getItem(BASEKEY) || baseline;
      if (disk && disk !== base && !confirm(h.name + ' has changed on disk since this draft started, so saving would undo those changes.\n\nCancel, then Discard draft (or reload) to pick up the new file and redo your edits there. OK overwrites anyway.')) return;
      const w = await h.createWritable(); await w.write(fileText()); await w.close();
      await idb('readwrite', s => s.put(h, 'file')).catch(() => {});
      // the file now holds the draft, so the draft is no longer needed
      localStorage.removeItem(DRAFT); localStorage.removeItem(BASEKEY); baseline = parseFile(fileText()); dirty = false; render();
      $('savedNote').textContent = 'Saved to ' + h.name + ' at ' + new Date().toLocaleTimeString();
    } catch (err) {
      if (err.name !== 'AbortError') alert('Could not save: ' + err.message + '\nUse Export instead.');
    }
  };
  addEventListener('keydown', e => {
    if (e.target.matches('input,select,textarea')) return;
    if (e.key === 'ArrowRight') { L = Math.min(N(P()) + 1, L + 1); render(); }
    if (e.key === 'ArrowLeft') { L = Math.max(1, L - 1); render(); }
  });
  render();
})();
