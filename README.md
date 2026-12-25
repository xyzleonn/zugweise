<p align="center">
  <img src=".github/assets/banner.svg" alt="Zugweise – Minimalist chess trainer in the browser: local, free, no account" width="1200">
</p>

<p align="center">
  <a href="https://zugweise.pages.dev"><strong>Play chess now ↗</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-14161b?style=flat-square&amp;logo=typescript&amp;logoColor=7dd3fc" alt="TypeScript">
  <img src="https://img.shields.io/badge/React-14161b?style=flat-square&amp;logo=react&amp;logoColor=7dd3fc" alt="React">
  <img src="https://img.shields.io/badge/Vite-14161b?style=flat-square&amp;logo=vite&amp;logoColor=7dd3fc" alt="Vite">
  <img src="https://img.shields.io/badge/Stockfish%2018%20WASM-14161b?style=flat-square&amp;logo=webassembly&amp;logoColor=7dd3fc" alt="Stockfish 18 WASM">
  <img src="https://img.shields.io/badge/Cloudflare%20Pages-14161b?style=flat-square&amp;logo=cloudflarepages&amp;logoColor=7dd3fc" alt="Cloudflare Pages">
</p>

<p align="center">
  <img src=".github/assets/preview-main.png" alt="Game in progress with coach feedback on castling, danger radar on the knight, and material count" width="1440">
</p>

> **Note:** The Zugweise user interface is currently German-only.

## Features for Beginners

| Area | What you get |
| --- | --- |
| **Game** | Five difficulty levels ranging roughly from 400 to 1200 Elo; a spoiler-free coach with move ratings, on-demand hints, and the option to retry a move. |
| **Board assists** | Danger radar highlights your threatened pieces. Safe moves warn against hanging material. Opponent intent explains concrete threats. |
| **First visit** | If you don't know the rules yet, you start with movement rules; the game defaults to level 400 with all board assists enabled. |
| **Learn** | 43 exercises across twelve lessons, from piece movement to pins, skewers, discovered checks, pawn endgames, and checkmate patterns. |
| **After the game** | The game summary shows the result, move ratings, and the key takeaway. The mistake archive lets you drill errors from that game. |
| **Controls** | Drag, click, or use the keyboard: arrow keys select a square, Enter moves, and Escape clears the selection. |
| **Appearance** | Four Obsidian themes: Platinum, Amber, Jade, and Amethyst. |

<p align="center">
  <img src=".github/assets/preview-fazit.png" alt="Game summary after checkmate showing move ratings and a targeted learning tip" width="1440">
</p>

<details>
<summary>How the difficulty levels are calibrated</summary>

For opponent moves, Stockfish evaluates up to 48 candidate moves at depth 3. [`src/engine.ts`](src/engine.ts) weights rank `r` by `r^(-p)`. The coach analyzes at depth 10. Level 400 searches more shallowly and occasionally hangs a piece; it was tuned separately for beginners.

For levels 600–1200, the first 64 MiB of the compressed [January 2025 Lichess archive](https://database.lichess.org/standard/lichess_db_standard_rated_2025-01.pgn.zst) (CC0) were sampled for 400 rated Blitz and Rapid games each with at least 24 plies and ratings within ±100 points. Four Black moves between move 4 and 40 were drawn per game (Python, seed 18); two moves without evaluable candidates were dropped. The exponent matches average model loss to human loss on the same positions. The conversion is `W(cp) = 100 / (1 + exp(-0.00368208 × cp))`, with ±3000 cp for mate.

| Level | Positions | Avg. Rating | Human Loss (pp) | Model (pp) | p |
| --- | ---: | ---: | ---: | ---: | ---: |
| 600 | 1600 | 634 | 5.59 | 5.60 | 1.250 |
| 800 | 1600 | 819 | 4.37 | 4.37 | 1.406 |
| 1000 | 1599 | 1011 | 4.37 | 4.37 | 1.534 |
| 1200 | 1599 | 1211 | 4.24 | 4.24 | 1.629 |

These figures describe the sample and are not measured head-to-head Elo ratings.

</details>

## Thinking Mode, Analysis, and Tactics

- **Thinking mode** (*Denkmodus*) asks you to identify which of your pieces directly attacks the opponent's last-moved piece. Defended pieces count too. While you think, board assists and move input pause. The question can be skipped.
- **Move history → Analyze** (*Zugverlauf → Analysieren*) opens a separate view of the current or just-finished game. Pick any position, jump before critical moves, play for either side, or follow a move from the Stockfish line. The evaluation is from White's perspective. “Return to main line” (*Zur Hauptlinie*) discards the branch without altering the game.
- **Endgames & Tactics → Custom** (*Endspiele & Taktik → Eigene*) gathers puzzles from blunders, inaccuracies, and manually saved analysis positions. Identical positions are deduplicated. You practice without the mistake text shown, and review intervals in the mistake archive remain unaffected.
- **Endgames & Tactics → Random** (*Endspiele & Taktik → Zufall*) generates back-rank mates, knight forks, and queen mates for both colors from 188 possible positions. The five fixed exercises remain under *Grundlagen* (Basics).

## Today (*Heute*)

- Eight exercises per local calendar day. Due archive positions and drills matching your most frequent open motif take priority. Beginners on level 400 start with movement rules. The plan is saved once started and can be resumed after a break.
- The overview tracks completed learning tasks, tactic drills, and mastered mistakes. The daily score counts first-try solutions without extra hints.
- Optional auto-adjustment inspects your last 20 rated moves. With at least 17 “Strong” or “Okay” moves and at most one mistake, one assist is removed in the order: Safe moves, Opponent intent, Danger radar. Once no assists remain, the level increases. With five or more mistakes, the level drops—or at level 400, an assist returns.
- Adjustments only take effect when starting a new game, resetting the 20-move window. Manually changing assists or difficulty disables auto-adjustment.

## Hints and Spaced Repetition

- During games and move puzzles, four hints guide you from a prompting question to the solution arrow. Star exercises keep their direct movement instructions.
- The mistake archive labels the motif based on the recommended move. For alternatives, Stockfish compares both moves from the same position at depth 10. Differences up to 20 centipawns count as equal; for forced mates, the length of the mating line also matters.
- After a failed attempt, a position reappears after up to three other solved archive items, and no later than 24 hours. A hint-assisted solve repeats after one day. Unaided solves of due items return after 3, 7, and then every 30 days. After three such successes, the position is considered mastered.
- Early reviews do not advance the interval level. Already-solved entries from earlier versions keep their checkmark and remain ready for review.

## Architecture & Privacy

- **100% client-side:** React, TypeScript, and Vite for the UI, chess.js for rules, and Chessground for the board. No backend, no account, no in-app tracking.
- **Local engine:** Stockfish 18 Lite Single runs as WASM in a Web Worker. Worker and WASM share a content hash in their filenames and can be cached long-term.
- **Local state:** Games, settings, mistake archive, and learning progress stay in `localStorage` within your browser profile.

## Local Development & Deployment

With **Node.js 24** (`.nvmrc`):

```sh
npm install
npm run dev
npm run build
npm run preview
```

Tests (rules and browser flows against the production build, including the headers from `public/_headers`):

```sh
npx playwright-core install chromium-headless-shell  # one-time
npm test
```

Run the browser tests against the live deployment with `ZUGWEISE_URL=https://zugweise.pages.dev/ node tests/run.mjs`.

`npm run build` outputs the static build to `dist`. Vite copies the worker and WASM from `node_modules/stockfish` and tags both with the same content hash. [`public/_headers`](public/_headers) sets caching rules, the WASM MIME type, and the Content-Security-Policy. [`public/404.html`](public/404.html) serves the custom error page for unknown paths.

**Cloudflare Pages** builds on every push to `main` from `xyzleonn/zugweise`:

| Setting | Value |
| --- | --- |
| Framework preset | Vite |
| Build command | `npm run build` |
| Output directory | `dist` (see [`wrangler.jsonc`](wrangler.jsonc)) |
| Root directory | Repository root |

## Licenses & Credits

- [Stockfish.js](https://github.com/nmrugg/stockfish.js) and [Chessground](https://github.com/lichess-org/chessground) are licensed under GPLv3. The Stockfish license text is also included in the [live build](https://zugweise.pages.dev/engine/Copying.txt).
- The [piece SVGs](src/pieceArt.ts) are created in-project. The [Inter](https://rsms.me/inter/) font is licensed under the SIL Open Font License.
