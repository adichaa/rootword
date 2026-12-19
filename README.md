# Rootword

A daily guessing game played on an etymology tree. The answer is the English word at the bottom of the tree; each wrong guess or clue opens more of it.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The game page |
| `editor.html` | The level editor |
| `style.css` | Shared styles (tree boxes, colours, layout). Font: Nunito, bundled in `fonts/` (OFL licence) |
| `CHANGES.md` | Log of hand edits made in the level editor |
| `engine.js` | Shared logic: what is visible at each stage, tree rendering, lint checks |
| `game.js` | Game UI: guessing, clues, saved progress, share line |
| `editor.js` | Editor UI |
| `data/puzzles.js` | All puzzles and the play order (`window.ROOTWORD`) |
| `advice.js` | Hint-design advice from the guide (judgement calls, shown in the editor) |
| `tools/check.js` | Errors: `node tools/check.js [word]` (one word prints each stage) |
| `tools/advice.js` | Advice: `node tools/advice.js [word]`, or `--summary` for counts by kind |
| `tools/stats.js` | Table of stages, items per stage, when English parts and descriptions appear, median stages |
| `tools/data.js` | Loads `data/puzzles.js` for the other tools |
| `tools/save.js` | Helper for scripts that edit `data/puzzles.js` |

No build step. Open `index.html` or `editor.html` straight from disk, or run any static server (`npx serve .`).

## Dev and prod

`game.js` picks the mode from where the page runs:

- **Dev** (`localhost`, `127.0.0.1`, or a file opened from disk): every puzzle can be browsed with the arrows, the clue dots jump to any stage, plus “Reset all”, the editor link, and the editor's draft.
- **Prod** (anywhere else, i.e. the live site): only today's puzzle, by the player's local date. Day 1 is 2026-12-19 (`START` in `game.js`); Saturdays play from `saturday` and other days from `order`, each looping when it runs out (until `saturday` has puzzles, Saturdays use `order` too). Drafts are ignored.

## Deploying

`.github/workflows/deploy.yml` publishes to GitHub Pages on every push to `main`. It copies only `index.html`, `game.js`, `engine.js`, `style.css`, `fonts/` and `data/puzzles.js`; the editor, `before4.js`, `advice.js`, tools and notes are not published. One-time setup: repo Settings → Pages → Source: **GitHub Actions**.

Updating puzzles: edit in the editor (locally), export over `data/puzzles.js`, commit, push.

`data/puzzles.js` is served as-is, so answers are visible to anyone who reads the page source. That's accepted.

## Editing puzzles

1. Open `editor.html`. Pick a puzzle, pick a stage (Start, Clue 1…, Reveal) and click a box.
2. Toggle what that stage shows on the box: word, meaning, transliteration, description, join label. A ✓ means it is already shown from an earlier stage; clicking moves it to this one.
3. “Show the same on every box above” copies this stage's items on the box to all its older boxes.
4. Edit a box's fields, add older forms, reorder or delete boxes in the side panel. Renaming a box keeps its stage items pointing at it.
5. Changes autosave as a draft in the browser; the game plays the draft (it says so at the bottom).
6. **Save to puzzles.js** (Chrome/Edge, served from `localhost`) writes straight to `data/puzzles.js`: pick the file once, the editor remembers it (shift-click to pick another), and the draft is cleared after saving. In other browsers, **Export puzzles.js**, save it over `data/puzzles.js`, then **Discard draft**.

The yellow box (and `tools/check.js`) shows errors; the grey box below it (and `tools/advice.js`) shows advice from the guide. Errors flag items that match no box (or several), stages that add nothing, a transliteration shown without its word, anything that gives the answer away, an empty start and any puzzle without exactly 4 stages (the start + 3 clues), or 6 for a big Saturday puzzle (the start + 5 clues).

## Data format

```js
window.ROOTWORD = {
  order: ['dandelion', ...],     // play order for Sunday–Friday
  saturday: [...],               // play order for Saturdays: big puzzles (big: 1, start + 5 clues)
  oldOrder: [...],               // only used to migrate very old saved progress
  puzzles: [{
    answer: 'dandelion', def: 'a yellow-flowered weed', pos: 'noun', note: '...', q: 4,   // q: rough quality 1–5 (editor sorts by it); big: 1 for Saturday puzzles
    src: ['dandelion#English', 'dent-de-lion#Old_French'],   // Wiktionary pages (page#Language) linked after the game
    tree: { l: 'English', w: 'dandelion', g: 'a yellow-flowered weed', id: 'dandRoot', c: 'blown on to make a wish', p: [ /* parents */ ] },
    stages: [
      ['w:dent', 'w:dēns', 'w:de', 'w:leō', 'w:λέων', 't:λέων'],   // the start
      ['g:dēns', 'g:dent', 'g:leō'],                               // clue 1 adds these
      ['g:dentdelion'],                                            // clue 2
      ['c:dandRoot', 'w:lionF']                                    // clue 3
    ]
  }]
};
```

**Tree node:** `l` language · `w` word · `g` meaning · `p` parents (older forms) · `t` transliteration · `id` unique key · `r` label under the box (how the box below came from this one: `bor.`, `shortened`, `calque of`…; always shown) · `j` join label when a box has several parents (`compound`, `blend`…) · `c` description shown in place of “?” (`animal`) · `u` uncertain (shows “?”).

**Stages:** `stages[0]` is what shows at the start; each later array is what one clue adds. Items are `type:key`: `w` word, `g` meaning, `t` transliteration (needs its word shown too), `c` description (shows while the word is still hidden), `j` join label (otherwise `???`). The key names one box by its `id`, `t` or `w`; give a box an `id` when its word or transliteration appears twice.

Nothing is automatic: a stage shows exactly what its items and the earlier stages list, and nothing shown ever disappears. After the last stage, the reveal shows everything. The game adds one thing on top: guessing an English word in the tree opens that box for free.

## Saved progress

Progress is in `localStorage` under `rootword-v3`, keyed by answer, so reordering puzzles is safe. Never rename that key.

## Advice checks (advice.js)

Prompts to look again, not rules: a description earlier than the second-to-last clue; the same meaning shown on two stages; a word or meaning on an older box after a younger box below it is already fully known; a branch with nothing at the start; a word visible from the start that looks like the answer or an English part; no English part opening before the reveal; clue 1 giving much less than a later clue.
