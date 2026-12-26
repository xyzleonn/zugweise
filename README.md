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
| **Lernen** | 43 Aufgaben in zwölf Lektionen, von den Zugregeln bis zu Fesselungen, Spießen, Abzugsschach, Bauernendspielen und Mattbildern. |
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

## Denkmodus, Analyse und Taktik

- **Denkmodus** lässt dich nach einem gegnerischen Zug bestimmen, welche eigene Figur die gezogene Figur direkt angreift. Auch gedeckte Figuren zählen. Solange du überlegst, pausieren Brett-Hilfen und Zugausführung. Die Frage lässt sich überspringen.
- **Zugverlauf → Analysieren** öffnet eine eigene Ansicht der aktuellen oder gerade beendeten Partie. Wähle eine Stellung, springe vor kritische Züge, spiele für beide Seiten oder wähle einen Zug der Stockfish-Variante. Der Wert gilt aus weißer Sicht. Über „Zur Hauptlinie“ verwirfst du die Abzweigung. Die Partie bleibt unverändert.
- **Endspiele & Taktik → Eigene** enthält Aufgaben aus Fehlern, Ungenauigkeiten und manuell gespeicherten Analysestellungen. Identische Positionen werden zusammengefasst. Hier übst du ohne eingeblendeten Fehlertext. Die Wiederholungsintervalle im Fehlerarchiv bleiben davon unabhängig.
- **Endspiele & Taktik → Zufall** erzeugt Grundreihenmatt, Springergabeln und Damenmatt für beide Farben aus 188 möglichen Stellungen. Die fünf festen Übungen bleiben unter „Grundlagen“ verfügbar.

## Heute

- Acht Aufgaben pro lokalem Kalendertag. Fällige Archivstellungen und passende Übungen zum häufigsten offenen Motiv haben Vorrang. Anfänger auf Stufe 400 beginnen mit den Zugregeln. Der Plan bleibt ab dem Start gespeichert und lässt sich nach einer Pause fortsetzen.
- Die Übersicht zeigt bearbeitete Lernaufgaben, Taktikübungen und gemeisterte Fehler. Das Tagesergebnis zählt Lösungen im ersten Versuch ohne zusätzliche Hinweise.
- Die optionale Automatik betrachtet die letzten 20 bewerteten eigenen Züge. Ab 17 Bewertungen „Stark“ oder „Okay“ und höchstens einem Fehler entfällt eine Hilfe in der Reihenfolge Sichere Züge, Gegner-Absicht, Gefahren-Radar. Ohne Hilfen steigt die Stufe. Ab fünf Fehlern sinkt die Stufe oder auf Stufe 400 kehrt eine Hilfe zurück.
- Jede Anpassung erfolgt erst beim Start einer neuen Partie. Danach beginnt ein neues Fenster von 20 Zügen. Manuelle Änderungen an Hilfen oder Stufe deaktivieren die Automatik.

## Hinweise und Wiederholung

- In der Partie und bei Zugaufgaben führen vier Hinweise von einer Denkfrage zum Lösungspfeil. Die Sternaufgaben behalten ihre direkten Bewegungsanweisungen.
- Das Fehlerarchiv benennt das Motiv anhand des empfohlenen Zugs. Bei Alternativen vergleicht Stockfish beide Züge aus derselben Stellung auf Tiefe 10. Bis zu 20 Centipawns Abstand zählen als gleichwertig. Bei erzwungenem Matt zählt auch die Länge der Mattfolge.
- Nach einem Fehlversuch erscheint die Stellung nach bis zu drei anderen gelösten Archivaufgaben erneut, spätestens nach 24 Stunden. Eine Lösung mit Hilfe wird nach einem Tag wiederholt. Eigenständig gelöste, fällige Aufgaben kommen nach 3, 7 und anschließend jeweils 30 Tagen wieder. Nach drei solchen Erfolgen gilt die Stellung als gemeistert.
- Frühzeitiges Wiederholen erhöht die Stufe nicht. Bereits gelöste Einträge aus früheren Versionen behalten ihr Häkchen und stehen für eine Wiederholung bereit.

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

Tests und Lint-Prüfung (Regeln und Browser-Abläufe gegen den Produktions-Build, inklusive der Header aus `public/_headers`):

```sh
npx playwright-core install chromium-headless-shell  # einmalig
npm run lint   # Linter (oxlint)
npm test       # Build + Tests
npm run check  # Lint + Build + Tests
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
