import { DEFAULT_POSITION, type Move } from 'chess.js'
import { checkDrill, drills } from './training'

interface LessonTask {
  id: string
  title: string
  fen: string
  tip: string
  success: string
  check: (move: Move, second: boolean) => 'solved' | 'wrong' | 'stalemate' | Move
}
export type { LessonTask }

function step(id: string, title: string, fen: string, tip: string, success: string, ...moves: string[]): LessonTask {
  return { id, title, fen, tip, success, check: move => moves.includes(move.lan) ? 'solved' : 'wrong' }
}

export const lessons = [
  { title: 'Figurenwerte & Schlagen', tasks: [
    step('pawn', 'Bauer · 1 Punkt', '7k/8/8/3p4/4P3/8/8/K7 w - - 0 1',
      'Ein Bauer zieht geradeaus, schlägt aber ein Feld diagonal nach vorne. Schlage den schwarzen Bauern.', 'Richtig: Dein Bauer gewinnt 1 Punkt.', 'e4d5'),
    step('knight', 'Springer · 3 Punkte', '7k/8/3n4/8/4N3/8/8/K7 w - - 0 1',
      'Der Springer zieht zwei Felder in eine Richtung und eins zur Seite. Schlage den schwarzen Springer.', 'Richtig: Der Springer springt im L und gewinnt 3 Punkte.', 'e4d6'),
    step('bishop', 'Läufer · 3 Punkte', '7k/8/5b2/8/8/2B5/P7/K7 w - - 0 1',
      'Der Läufer zieht diagonal und bleibt immer auf derselben Feldfarbe. Schlage den schwarzen Läufer.', 'Richtig: Läufer und Springer sind jeweils 3 Punkte wert.', 'c3f6'),
    step('rook', 'Turm · 5 Punkte', '7k/3r4/8/8/8/8/3R4/K7 w - - 0 1',
      'Der Turm zieht waagerecht oder senkrecht. Schlage den schwarzen Turm.', 'Richtig: Ein Turm ist 5 Punkte wert.', 'd2d7'),
    step('queen', 'Dame · 9 Punkte', '7k/8/6q1/8/8/3Q4/8/K7 w - - 0 1',
      'Die Dame zieht wie Turm und Läufer. Schlage die schwarze Dame. Der König zieht nur ein Feld und hat keinen Punktwert: Er darf nie geschlagen werden.', 'Richtig: Die Dame ist mit 9 Punkten die wertvollste schlagbare Figur.', 'd3g6'),
  ] },
  { title: 'Drei goldene Eröffnungsregeln', tasks: [
    step('center', '1 · Zentrum besetzen', DEFAULT_POSITION,
      'Spiele einen der beiden mittleren Bauern zwei Felder vor. Im Zentrum kontrolliert er wichtige Felder.', 'Gut: Du besetzt das Zentrum und öffnest eine Linie für einen Läufer.', 'e2e4', 'd2d4'),
    step('develop', '2 · Leichtfiguren entwickeln', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      'Springer und Läufer sind Leichtfiguren. Entwickle einen Springer so, dass er ein Zentrumsfeld angreift.', 'Gut: Dein Springer kontrolliert von hier aus ein Feld im Zentrum.', 'g1f3', 'b1c3'),
    step('castle', '3 · König sichern', 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
      'Rochiere kurz: Ziehe den König zwei Felder in Richtung des Turms. Der Turm springt über ihn.', 'Gut: Dein König steht geschützter und der Turm ist näher an der Mitte.', 'e1g1'),
  ] },
  { title: 'Ungedeckte Figuren', tasks: [
    step('loose', 'Freie Figur erkennen', '7k/8/8/3n4/8/8/3R4/6K1 w - - 0 1',
      'Eine ungedeckte Figur hat keinen Verteidiger. Schlage den freien schwarzen Springer mit deinem Turm.', 'Genau: Schwarz kann auf d5 nicht zurückschlagen.', 'd2d5'),
    step('protect', 'Eine Figur decken', '7k/3r4/8/8/3N4/8/2P1P3/6K1 w - - 0 1',
      'Der schwarze Turm greift deinen Springer auf d4 an. Ziehe einen Bauern so, dass er den Springer diagonal deckt.', 'Gut: Wenn der Turm den Springer schlägt, kann dein Bauer zurückschlagen.', 'c2c3', 'e2e3'),
    step('escape', 'Aus dem Angriff ziehen', '7k/3r4/8/8/3N4/8/1P3P2/6K1 w - - 0 1',
      'Der Turm greift deinen ungedeckten Springer auf d4 an. Ziehe ihn aus der Turmlinie auf ein sicheres Feld.', 'Richtig: Der Springer ist aus der Turmlinie und kann nicht sofort geschlagen werden.', 'd4c2', 'd4e2', 'd4b3', 'd4f3', 'd4b5', 'd4f5', 'd4c6', 'd4e6'),
  ] },
  { title: 'Grundreihenmatt & Treppenmatt', tasks: [
    { id: 'rank-mate', ...drills[3], success: 'Matt! Die schwarzen Bauern versperren dem König die Fluchtfelder.',
      check: (move: Move, second: boolean) => checkDrill(drills[3], move, second) },
    step('rank-black', 'Grundreihenmatt mit Schwarz', '4r1k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1',
      'Du spielst Schwarz. Der weiße König steckt hinter seinen Bauern fest. Setze ihn mit dem Turm matt.', 'Matt! Das gleiche Muster funktioniert auch mit Schwarz.', 'e8e1'),
    { id: 'ladder', ...drills[0], success: 'Matt! Deine Türme haben zwei benachbarte Reihen abgeriegelt.',
      check: (move: Move, second: boolean) => checkDrill(drills[0], move, second) },
  ] },
  { title: 'Gabeln mit Springer und Bauer', tasks: [
    { id: 'knight-fork', ...drills[4], success: 'Gabel! Dein Springer greift König und Dame an.',
      check: (move: Move, second: boolean) => checkDrill(drills[4], move, second) },
    step('win-queen', 'Die Gabel auszahlen lassen', '3q2k1/5N2/8/8/8/8/8/6K1 w - - 0 1',
      'Schwarz hat den König aus dem Schach gezogen. Schlage jetzt die Dame mit dem Springer.', 'Richtig: Nach dem Schach bleibt die Dame auf d8 stehen.', 'f7d8'),
    step('pawn-fork', 'Bauerngabel', '7k/8/8/3r1r2/8/4P3/8/K7 w - - 0 1',
      'Auch Bauern können gabeln. Ziehe den Bauern so vor, dass er beide Türme zugleich angreift.', 'Gabel! Vom Feld e4 aus greift dein Bauer d5 und f5 an.', 'e3e4'),
  ] },
]
