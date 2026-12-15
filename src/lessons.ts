import { DEFAULT_POSITION, type Move } from 'chess.js'
import { checkDrill, drills } from './training'

interface LessonTask {
  id: string
  title: string
  titleEn: string
  fen: string
  tip: string
  tipEn: string
  success: string
  successEn: string
  check: (move: Move, second: boolean) => 'solved' | 'wrong' | 'stalemate' | Move
}
export type { LessonTask }

const englishSteps = {
  pawn: ['Pawn · 1 point', 'A pawn moves straight ahead but captures one square diagonally forward. Capture the black pawn.', 'Correct: your pawn wins 1 point.'],
  knight: ['Knight · 3 points', 'A knight moves two squares in one direction and one to the side. Capture the black knight.', 'Correct: the knight jumps in an L shape and wins 3 points.'],
  bishop: ['Bishop · 3 points', 'A bishop moves diagonally and stays on the same square color. Capture the black bishop.', 'Correct: bishops and knights are each worth 3 points.'],
  rook: ['Rook · 5 points', 'A rook moves horizontally or vertically. Capture the black rook.', 'Correct: a rook is worth 5 points.'],
  queen: ['Queen · 9 points', 'A queen moves like a rook or a bishop. Capture the black queen. The king moves one square and has no point value: it can never be captured.', 'Correct: at 9 points, the queen is the most valuable piece you can capture.'],
  center: ['1 · Occupy the center', 'Move one of your two central pawns forward two squares so it can control key squares.', 'Good: you occupy the center and open a line for a bishop.'],
  develop: ['2 · Develop minor pieces', 'Knights and bishops are minor pieces. Develop a knight so that it attacks a central square.', 'Good: your knight controls a central square from here.'],
  castle: ['3 · Keep your king safe', 'Castle kingside: move the king two squares toward the rook. The rook jumps over it.', 'Good: your king is safer and the rook is closer to the center.'],
  loose: ['Spot a loose piece', 'An undefended piece has no defender. Capture the loose black knight with your rook.', 'Exactly: Black cannot recapture on d5.'],
  protect: ['Defend a piece', 'The black rook attacks your knight on d4. Move a pawn so it defends the knight diagonally.', 'Good: if the rook captures your knight, your pawn can recapture.'],
  escape: ['Move out of danger', 'The rook attacks your undefended knight on d4. Move the knight out of the rook’s line to a safe square.', 'Correct: the knight is out of the rook’s line and cannot be captured immediately.'],
  'rank-black': ['Back-rank mate as Black', 'You are playing Black. The white king is trapped behind its pawns. Checkmate it with the rook.', 'Checkmate! The same pattern works for Black too.'],
  'win-queen': ['Win material with a fork', 'Black moved the king out of check. Now capture the queen with your knight.', 'Correct: after the check, the queen is still on d8.'],
  'pawn-fork': ['Pawn fork', 'Pawns can fork too. Advance your pawn so that it attacks both rooks.', 'A fork! Your pawn attacks d5 and f5 from e4.'],
} as const

function step(id: keyof typeof englishSteps, title: string, fen: string, tip: string, success: string, ...moves: string[]): LessonTask {
  const [titleEn, tipEn, successEn] = englishSteps[id]
  return { id, title, titleEn, fen, tip, tipEn, success, successEn, check: move => moves.includes(move.lan) ? 'solved' : 'wrong' }
}

export const lessons = [
  { title: 'Figurenwerte & Schlagen', titleEn: 'Piece values & captures', tasks: [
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
  { title: 'Drei goldene Eröffnungsregeln', titleEn: 'Three golden opening rules', tasks: [
    step('center', '1 · Zentrum besetzen', DEFAULT_POSITION,
      'Spiele einen der beiden mittleren Bauern zwei Felder vor. Im Zentrum kontrolliert er wichtige Felder.', 'Gut: Du besetzt das Zentrum und öffnest eine Linie für einen Läufer.', 'e2e4', 'd2d4'),
    step('develop', '2 · Leichtfiguren entwickeln', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      'Springer und Läufer sind Leichtfiguren. Entwickle einen Springer so, dass er ein Zentrumsfeld angreift.', 'Gut: Dein Springer kontrolliert von hier aus ein Feld im Zentrum.', 'g1f3', 'b1c3'),
    step('castle', '3 · König sichern', 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
      'Rochiere kurz: Ziehe den König zwei Felder in Richtung des Turms. Der Turm springt über ihn.', 'Gut: Dein König steht geschützter und der Turm ist näher an der Mitte.', 'e1g1'),
  ] },
  { title: 'Ungedeckte Figuren', titleEn: 'Undefended pieces', tasks: [
    step('loose', 'Freie Figur erkennen', '7k/8/8/3n4/8/8/3R4/6K1 w - - 0 1',
      'Eine ungedeckte Figur hat keinen Verteidiger. Schlage den freien schwarzen Springer mit deinem Turm.', 'Genau: Schwarz kann auf d5 nicht zurückschlagen.', 'd2d5'),
    step('protect', 'Eine Figur decken', '7k/3r4/8/8/3N4/8/2P1P3/6K1 w - - 0 1',
      'Der schwarze Turm greift deinen Springer auf d4 an. Ziehe einen Bauern so, dass er den Springer diagonal deckt.', 'Gut: Wenn der Turm den Springer schlägt, kann dein Bauer zurückschlagen.', 'c2c3', 'e2e3'),
    step('escape', 'Aus dem Angriff ziehen', '7k/3r4/8/8/3N4/8/1P3P2/6K1 w - - 0 1',
      'Der Turm greift deinen ungedeckten Springer auf d4 an. Ziehe ihn aus der Turmlinie auf ein sicheres Feld.', 'Richtig: Der Springer ist aus der Turmlinie und kann nicht sofort geschlagen werden.', 'd4c2', 'd4e2', 'd4b3', 'd4f3', 'd4b5', 'd4f5', 'd4c6', 'd4e6'),
  ] },
  { title: 'Grundreihenmatt & Treppenmatt', titleEn: 'Back-rank mate & ladder mate', tasks: [
    { id: 'rank-mate', ...drills[3], success: 'Matt! Die schwarzen Bauern versperren dem König die Fluchtfelder.',
      successEn: 'Checkmate! The black pawns block the king’s escape squares.',
      check: (move: Move, second: boolean) => checkDrill(drills[3], move, second) },
    step('rank-black', 'Grundreihenmatt mit Schwarz', '4r1k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1',
      'Du spielst Schwarz. Der weiße König steckt hinter seinen Bauern fest. Setze ihn mit dem Turm matt.', 'Matt! Das gleiche Muster funktioniert auch mit Schwarz.', 'e8e1'),
    { id: 'ladder', ...drills[0], success: 'Matt! Deine Türme haben zwei benachbarte Reihen abgeriegelt.',
      successEn: 'Checkmate! Your rooks have sealed off two neighboring ranks.',
      check: (move: Move, second: boolean) => checkDrill(drills[0], move, second) },
  ] },
  { title: 'Gabeln mit Springer und Bauer', titleEn: 'Knight & pawn forks', tasks: [
    { id: 'knight-fork', ...drills[4], success: 'Gabel! Dein Springer greift König und Dame an.',
      successEn: 'A fork! Your knight attacks the king and queen.',
      check: (move: Move, second: boolean) => checkDrill(drills[4], move, second) },
    step('win-queen', 'Die Gabel auszahlen lassen', '3q2k1/5N2/8/8/8/8/8/6K1 w - - 0 1',
      'Schwarz hat den König aus dem Schach gezogen. Schlage jetzt die Dame mit dem Springer.', 'Richtig: Nach dem Schach bleibt die Dame auf d8 stehen.', 'f7d8'),
    step('pawn-fork', 'Bauerngabel', '7k/8/8/3r1r2/8/4P3/8/K7 w - - 0 1',
      'Auch Bauern können gabeln. Ziehe den Bauern so vor, dass er beide Türme zugleich angreift.', 'Gabel! Vom Feld e4 aus greift dein Bauer d5 und f5 an.', 'e3e4'),
  ] },
]
