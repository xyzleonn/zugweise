# Zugweise

Statisches Schachtraining mit React, TypeScript, chess.js, Chessground und Stockfish.js.

**Live:** <https://zugweise.kinovault.workers.dev>

## Lokal

Mit Node.js 24 oder neuer: `npm ci`, danach `npm run dev`. Für die Produktionsvorschau `npm run build` und `npm run preview`. Der Worker benötigt HTTP oder HTTPS.

## Deployment

Die App läuft als Cloudflare Worker mit statischen Assets, nicht mehr als Pages-Projekt. `wrangler.jsonc` beschreibt das Deployment:

```jsonc
{
  "name": "zugweise",
  "compatibility_date": "2025-06-01",
  "workers_dev": true,
  "preview_urls": true,
  "assets": { "directory": "./dist", "not_found_handling": "404-page" }
}
```

Die Seite ist über **Cloudflare Workers Static Assets** ausgeliefert: `wrangler.jsonc` zeigt mit `assets.directory` auf den Vite-Build, `not_found_handling: "404-page"` liefert `404.html` statt eines SPA-Fallbacks.

Automatisch: Das Repository `xyzleonn/zugweise` ist per *Workers Builds* verbunden. Jeder Push auf `main` baut mit `npm run build` (Node 24 aus `.nvmrc`) und deployt mit `npx wrangler deploy` nach <https://zugweise.kinovault.workers.dev>.

Manuell: `npm run build`, dann `npx wrangler deploy`. `dist/` und `public/engine/` sind bewusst nicht eingecheckt, weil `vite.config.ts` den Single-Thread-Worker (21 kB) und die zugehörige WASM-Datei (7 MB) beim Build aus `node_modules/stockfish` nach `public/engine` kopiert – es muss also immer gebaut werden, lokal wie auf Cloudflare.

`public/_headers` wird mit nach `dist/` kopiert und steuert das Caching: gehashte `/assets/*` für ein Jahr unveränderlich, der unversionierte Stockfish-Worker samt WASM eine Woche mit `stale-while-revalidate`, alles andere revalidiert. `not_found_handling: "404-page"` sorgt dafür, dass unbekannte Pfade `404.html` mit Status 404 liefern statt `index.html` mit 200.

Automatische Builds entstehen über *Workers Builds*: im Dashboard beim Worker `zugweise` unter *Settings → Build* das Repository verbinden, Branch `main`, Build-Befehl `npm run build`, Deploy-Befehl `npx wrangler deploy` (Standard), Root-Verzeichnis leer, Node-Version aus `.nvmrc` (24).

Keine Functions, keine `_redirects`-Regeln und keine Cross-Origin-Header nötig: Der Single-Thread-Build braucht kein `SharedArrayBuffer`, und ein SPA-Fallback würde fehlende Dateien – etwa die WASM – mit `index.html` und Status 200 beantworten. Die App ist eine einzige Route.

## Spielstufen

Stockfish 18 Lite Single bewertet bis zu 48 Kandidaten mit Tiefe 3. `src/engine.ts` gewichtet Rang `r` mit `r^(-p)` und normiert über die verfügbaren Züge. Der Coach nutzt ab der ersten Antwort Tiefe 10. Vor der nächsten Gegnerberechnung wird der Suchspeicher geleert.

Kalibrierung anhand der ersten 64 MiB des komprimierten [Lichess-Archivs Januar 2025](https://database.lichess.org/standard/lichess_db_standard_rated_2025-01.pgn.zst) (CC0). Pro Stufe die ersten 400 auswertbaren gewerteten Blitz- und Rapid-Partien mit mindestens 24 Halbzügen und Schwarz-Rating im Bereich `[Stufe − 100, Stufe + 100)`. Vier zufällige schwarze Züge pro Partie zwischen Zug 4 und 40 (Python, Seed 18). Zwei Züge ohne auswertbaren Kandidaten entfielen.

Für jeden Kandidaten wird der Verlust gegenüber Rang 1 in Prozentpunkten über `W(cp) = 100 / (1 + exp(-0.00368208 × cp))` geschätzt (Matt: ±3000 cp). Der Exponent minimiert die Differenz zwischen dem mittleren menschlichen Verlust und dem gewichteten Erwartungswert auf denselben Stellungen.

| Stufe | Stellungen | Mittel Rating | Verlust Mensch | Modell | p |
|---|---:|---:|---:|---:|---:|
| 600 | 1600 | 634 | 5,59 | 5,60 | 1,250 |
| 800 | 1600 | 819 | 5,26 | 5,26 | 1,406 |
| 1000 | 1599 | 1011 | 4,37 | 4,37 | 1,534 |
| 1200 | 1599 | 1211 | 4,24 | 4,24 | 1,629 |

Die Tabelle beschreibt die Anpassung an die Stichprobe. Sie belegt keine absolute Elo-Spielstärke im direkten Wettkampf.

400 ist eine eigene Einsteiger-Stufe ohne Elo-Kalibrierung. Sie nutzt eine flachere Suche und bevorzugt gelegentlich Kandidaten, die dem Menschen einen freien Schlag auf eine Leichtfigur oder wertvollere Figur erlauben. Der Coach nennt in dieser Stufe die Figur, die gerade ungedeckt steht.

## Lokaler Spielstand

Im selben Browserprofil und auf derselben Domain werden alle abgeschlossenen Züge, Stufe, Brettausrichtung und Coach-Einstellung in `localStorage` gespeichert. Nach Neuladen spielt die App die Züge regelkonform nach und startet eine ausstehende Engine-Antwort erneut. „Neue Partie“ ersetzt den Zugverlauf. Bei gesperrtem Speicher läuft die App im Arbeitsspeicher weiter.

## Coach

Stockfish bewertet die Stellung vor und nach jedem eigenen Zug mit Tiefe 10. Die Differenz aus Spielersicht ergibt die Einstufung: bis 20 Centipawns **Stark**, bis 60 **Okay**, bis 150 **Ungenau**, darüber **Fehler**. Der beste Zug zählt immer als stark. Erzwungene Mattfolgen haben Vorrang vor Materialwerten. Am Partieende ersetzt ein Fazit den Coach: Ergebnis, Verteilung der eigenen Züge, die wichtigste Erkenntnis und – falls Fehler dabei waren – ein direkter Sprung in das auf diese Partie gefilterte „Meine Fehler“. In gewonnenen Partien zählen nur eigene Fehler, die den Vorteil tatsächlich in Gefahr gebracht haben. Die Bewertungen überleben ein Neuladen.

Bei Ungenauigkeiten und Fehlern pausiert die Antwort. Der Hinweis zeigt die vorherige Stellung als Vorschau. „Zug nochmal versuchen“ stellt sie spielbar wieder her, „Weiterspielen“ behält den Zug. Die Farbauswahl gilt erst ab „Neue Partie“; bei Zufall bleibt die ausgeloste Seite beim Neuladen erhalten.

## Training

„Meine Fehler“ speichert lokal unter `zugweise:training:v1` die FEN vor einem Fehler, Farbe, gespielten und besten Zug, Erklärung und Zähler. Die Analyse läuft auch bei ausgeschaltetem Coach. Der erste Gegenzug aus Stockfishs Hauptvariante liefert konkrete Schlag-, Schach- und Mattfolgen. Gleiche Stellungen werden ohne Halbzug- und Zugnummer zusammengefasst. Ein erneutes Laden zählt nicht als neuer Fehler.

Im Archiv zählt jeder legale Lösungsversuch einmal. Nach dem richtigen Zug oder drei Versuchen gilt die Stellung als gemeistert, bleibt aber spielbar. Die fünf Übungen in „Endspiele & Taktik“ speichern ihren Abschluss separat. Bei Matt in zwei prüft chess.js alle legalen Antworten auf den ersten Zug und akzeptiert jede erzwungene Lösung. Die Partie pausiert während des Trainings.

„Lernen“ enthält fünf Lektionen mit 17 Aufgaben. Erledigte Aufgaben werden zusammen mit den anderen Trainingsdaten gespeichert. In der freien Partie lassen sich die drei Brett-Hilfen unabhängig voneinander im Coach ein- und ausschalten. Der Radar markiert eigene Figuren außer dem König, die der Gegner mit Materialgewinn schlagen kann: ungedeckte Figuren und gedeckte Figuren, die eine billigere Figur angreift. Warnringe prüfen legale Schlag- und Rückschläge auf dem Zielfeld. Der Absichtshinweis beschreibt konkrete direkte Drohungen, keine langfristigen Strategien. Unter jeder Hilfe steht eine kurze Erklärung.

## Komponenten

[Stockfish.js](https://github.com/nmrugg/stockfish.js) und [Chessground](https://github.com/lichess-org/chessground) stehen unter der GPL. Bei Veröffentlichung den zugehörigen Quellcode einschließlich Build-Anleitung unter GPLv3 zugänglich machen und verlinken. Die SVG-Figuren für Brett und Materialanzeige entstehen lokal in `src/pieceArt.ts`. Das Farbthema wird unter `zugweise:theme` gespeichert. Schrift: Inter, SIL Open Font License.
