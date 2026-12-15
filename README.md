<p align="center">
  <img src=".github/assets/banner.svg" alt="Zugweise – Minimalistischer Schach-Trainer im Browser: lokal, kostenlos, ohne Account" width="1200">
</p>

<p align="center">
  <a href="https://zugweise.pages.dev"><strong>Jetzt Schach spielen ↗</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-14161b?style=flat-square&amp;logo=typescript&amp;logoColor=7dd3fc" alt="TypeScript">
  <img src="https://img.shields.io/badge/React-14161b?style=flat-square&amp;logo=react&amp;logoColor=7dd3fc" alt="React">
  <img src="https://img.shields.io/badge/Vite-14161b?style=flat-square&amp;logo=vite&amp;logoColor=7dd3fc" alt="Vite">
  <img src="https://img.shields.io/badge/Stockfish%2018%20WASM-14161b?style=flat-square&amp;logo=webassembly&amp;logoColor=7dd3fc" alt="Stockfish 18 WASM">
  <img src="https://img.shields.io/badge/Cloudflare%20Pages-14161b?style=flat-square&amp;logo=cloudflarepages&amp;logoColor=7dd3fc" alt="Cloudflare Pages">
</p>

<p align="center">
  <img src=".github/assets/preview-main.png" alt="Laufende Partie mit Coach-Feedback zur Rochade, Gefahren-Radar am Springer und Materialanzeige" width="1440">
</p>

## Funktionen für Einsteiger

| Bereich | Was du bekommst |
| --- | --- |
| **Partie** | Fünf Spielstufen von 400 bis 1200 Elo als Orientierung; spoilerfreier Coach mit Zugbewertung, Hinweisen auf Wunsch und der Möglichkeit, einen Zug erneut zu versuchen. |
| **Brett-Hilfen** | Gefahren-Radar markiert bedrohte eigene Figuren. Sichere Züge warnen vor drohendem Materialverlust. Gegner-Absicht erklärt konkrete Drohungen. |
| **Erster Besuch** | Wer die Regeln noch nicht kennt, startet bei den Zugregeln; die Partie steht dann auf Stufe 400 mit allen Brett-Hilfen. |
| **Lernen** | 31 interaktive Aufgaben in acht Lektionen, von den Zugregeln über Schach, Matt, Patt und Sonderregeln bis zu Gabeln, sowie fünf Endspiel- und Taktik-Drills. |
| **Nach der Partie** | Das Partie-Fazit zeigt Ergebnis, Zugbewertungen und die wichtigste Erkenntnis. Im Fehlerarchiv kannst du gezielt Fehler aus dieser Partie üben. |
| **Bedienung** | Ziehen, Klicken oder Tastatur: Pfeiltasten wählen ein Feld, Enter zieht, Escape hebt die Auswahl auf. |
| **Aussehen** | Vier Obsidian-Themes: Platinum, Amber, Jade und Amethyst. |

<p align="center">
  <img src=".github/assets/preview-fazit.png" alt="Partie-Fazit nach einem Schachmatt mit Zugbewertungen und einem konkreten Lernhinweis" width="1440">
</p>

<details>
<summary>Wie die Spielstufen kalibriert sind</summary>

Stockfish bewertet für die Gegnerzüge bis zu 48 Kandidaten mit Tiefe 3. [`src/engine.ts`](src/engine.ts) gewichtet Rang `r` mit `r^(-p)`. Der Coach analysiert mit Tiefe 10. Die Stufe 400 sucht flacher und lässt gelegentlich einen freien Schlag zu; sie wurde separat für Einsteiger gestaltet.

Für die Stufen 600–1200 wurden aus den ersten 64 MiB des komprimierten [Lichess-Archivs Januar 2025](https://database.lichess.org/standard/lichess_db_standard_rated_2025-01.pgn.zst) (CC0) je 400 gewertete Blitz- und Rapid-Partien mit mindestens 24 Halbzügen und Rating innerhalb von ±100 Punkten ausgewertet. Pro Partie wurden vier schwarze Züge zwischen Zug 4 und 40 gezogen (Python, Seed 18); zwei Züge ohne auswertbare Kandidaten entfielen. Der Exponent gleicht den mittleren Modellverlust an den menschlichen Verlust auf denselben Stellungen an. Die Umrechnung lautet `W(cp) = 100 / (1 + exp(-0.00368208 × cp))`, mit ±3000 cp bei Matt.

| Stufe | Stellungen | Ø Rating | Verlust Mensch (pp) | Modell (pp) | p |
| --- | ---: | ---: | ---: | ---: | ---: |
| 600 | 1600 | 634 | 5,59 | 5,60 | 1,250 |
| 800 | 1600 | 819 | 4,37 | 4,37 | 1,406 |
| 1000 | 1599 | 1011 | 4,37 | 4,37 | 1,534 |
| 1200 | 1599 | 1211 | 4,24 | 4,24 | 1,629 |

Die Werte beschreiben die Stichprobe und sind keine gemessenen Elo-Ratings im direkten Wettkampf.

</details>

## Architektur & Privacy

- **100 % clientseitig:** React, TypeScript und Vite für die Oberfläche, chess.js für die Regeln und Chessground für das Brett. Kein Backend, kein Account, kein Tracking in der App.
- **Lokale Engine:** Stockfish 18 Lite Single läuft als WASM im Web Worker. Worker und WASM teilen sich einen Content-Hash im Dateinamen und können langfristig gecacht werden.
- **Lokaler Spielstand:** Partie, Einstellungen, Fehlerarchiv und Lernfortschritt bleiben im `localStorage` dieses Browserprofils.

## Lokale Entwicklung & Deployment

Mit **Node.js 24** (`.nvmrc`):

```sh
npm install
npm run dev
npm run build
npm run preview
```

Tests (Regeln und Browser-Abläufe gegen den Produktions-Build, inklusive der Header aus `public/_headers`):

```sh
npx playwright-core install chromium-headless-shell  # einmalig
npm test
```

Mit `ZUGWEISE_URL=https://zugweise.pages.dev/ node tests/run.mjs` laufen die Browser-Tests gegen das Deployment.

`npm run build` erzeugt den statischen Build in `dist`. Vite kopiert Worker und WASM aus `node_modules/stockfish` und versieht beide mit demselben Content-Hash. [`public/_headers`](public/_headers) setzt die Cache-Regeln, den WASM-MIME-Typ und die Content-Security-Policy. [`public/404.html`](public/404.html) liefert die eigene Fehlerseite für unbekannte Pfade.

**Cloudflare Pages** baut bei jedem Push auf `main` aus `xyzleonn/zugweise`:

| Einstellung | Wert |
| --- | --- |
| Framework-Preset | Vite |
| Build-Befehl | `npm run build` |
| Ausgabeordner | `dist` (siehe [`wrangler.jsonc`](wrangler.jsonc)) |
| Root-Verzeichnis | Repository-Root |

## Lizenzen & Credits

- [Stockfish.js](https://github.com/nmrugg/stockfish.js) und [Chessground](https://github.com/lichess-org/chessground) stehen unter der GPLv3. Der Stockfish-Lizenztext liegt auch im [Live-Build](https://zugweise.pages.dev/engine/Copying.txt).
- Die [Figuren-SVGs](src/pieceArt.ts) entstehen im Projekt. Die Schrift [Inter](https://rsms.me/inter/) steht unter der SIL Open Font License.
