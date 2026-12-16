import { Chess, DEFAULT_POSITION, type Move, type Square } from 'chess.js'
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
  // Collect these squares with one piece; the opponent does not move.
  stars?: Square[]
  // The opponent's move that led to this position, highlighted on the board.
  previous?: { from: Square, to: Square }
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

function collect(id: string, title: string, titleEn: string, fen: string, stars: Square[], tip: string, tipEn: string,
  success: string, successEn: string): LessonTask {
  return { id, title, titleEn, fen, stars, tip, tipEn, success, successEn, check: () => 'wrong' }
}

function goal(id: string, title: string, titleEn: string, fen: string, tip: string, tipEn: string,
  success: string, successEn: string, check: LessonTask['check']): LessonTask {
  return { id, title, titleEn, fen, tip, tipEn, success, successEn, check }
}

// Every legal move leaves check, so the position itself enforces the way out.
const anyMove = () => 'solved' as const
const mateOrStalemate = (move: Move) => move.san.endsWith('#') ? 'solved'
  : new Chess(move.after).isStalemate() ? 'stalemate' : 'wrong'

const movement: LessonTask[] = [
  collect('move-rook', 'Der Turm', 'The rook', '8/8/8/8/8/8/8/R7 w - - 0 1', ['a5', 'e5'],
    'Ziel im Schach ist, den gegnerischen König mattzusetzen. Dafür lernst du zuerst die Figuren. Der Turm zieht beliebig weit geradeaus: hoch, runter oder zur Seite. Sammle beide Sterne.',
    'The goal of chess is to checkmate the opposing king. First, learn the pieces. The rook moves any distance in a straight line: up, down or sideways. Collect both stars.',
    'Geschafft! Der Turm zieht immer gerade.', 'Done! The rook always moves in straight lines.'),
  collect('move-bishop', 'Der Läufer', 'The bishop', '8/8/8/8/8/8/8/2B5 w - - 0 1', ['f4', 'd6'],
    'Der Läufer zieht beliebig weit schräg. Er bleibt deshalb immer auf derselben Feldfarbe. Sammle beide Sterne.',
    'The bishop moves any distance diagonally, so it always stays on the same square color. Collect both stars.',
    'Geschafft! Der Läufer zieht immer schräg.', 'Done! The bishop always moves diagonally.'),
  collect('move-queen', 'Die Dame', 'The queen', '8/8/8/8/8/8/8/3Q4 w - - 0 1', ['d5', 'g8', 'g2'],
    'Die Dame kann wie ein Turm und wie ein Läufer ziehen: gerade und schräg. Sammle alle Sterne.',
    'The queen moves like a rook and like a bishop: straight and diagonally. Collect all the stars.',
    'Geschafft! Die Dame ist deine stärkste Figur.', 'Done! The queen is your most powerful piece.'),
  collect('move-king', 'Der König', 'The king', '8/8/8/8/8/8/8/4K3 w - - 0 1', ['e2', 'f3'],
    'Der König zieht genau ein Feld in jede Richtung. Er ist die wichtigste Figur und darf nie angegriffen stehen bleiben. Sammle beide Sterne.',
    'The king moves exactly one square in any direction. It is the most important piece and must never stay under attack. Collect both stars.',
    'Geschafft! Der König zieht immer nur ein Feld.', 'Done! The king only ever moves one square.'),
  collect('move-knight', 'Der Springer', 'The knight', '8/8/8/8/8/8/8/1N6 w - - 0 1', ['c3', 'e4', 'f6'],
    'Der Springer zieht wie ein L: zwei Felder geradeaus und eins zur Seite. Er darf über andere Figuren springen. Sammle alle Sterne.',
    'The knight moves in an L: two squares straight and one to the side. It can jump over other pieces. Collect all the stars.',
    'Geschafft! Kein anderer kann springen.', 'Done! No other piece can jump.'),
  collect('move-pawn', 'Der Bauer', 'The pawn', '8/8/8/8/8/8/4P3/8 w - - 0 1', ['e4', 'e5', 'e6'],
    'Der Bauer zieht nur vorwärts, ein Feld. Von seinem Startfeld darf er auch zwei Felder ziehen. Schlagen kann er nur schräg nach vorne. Sammle alle Sterne.',
    'The pawn only moves forward, one square. From its starting square it may also move two. It captures diagonally forward. Collect all the stars.',
    'Geschafft! Ein Bauer geht nie zurück.', 'Done! A pawn never moves backwards.'),
]

const checkAndMate: LessonTask[] = [
  goal('give-check', 'Schach geben', 'Give check', '4k3/8/8/8/8/8/8/R5K1 w - - 0 1',
    '„Schach“ heißt: Der König wird angegriffen. Greife den schwarzen König mit deinem Turm an.',
    '“Check” means the king is under attack. Attack the black king with your rook.',
    'Schach! Schwarz muss jetzt sofort darauf reagieren.', 'Check! Black has to respond right away.',
    move => /[+#]$/.test(move.san) ? 'solved' : 'wrong'),
  goal('escape-move', 'Ausweg 1: Wegziehen', 'Way out 1: move away', '4r1k1/8/8/8/8/8/8/4K3 w - - 0 1',
    'Dein König steht im Schach. Es gibt drei Auswege. Der erste: Ziehe den König auf ein Feld, das der Turm nicht angreift.',
    'Your king is in check. There are three ways out. The first: move the king to a square the rook does not attack.',
    'Gut: Dein König ist aus dem Schach entkommen.', 'Good: your king has escaped the check.', anyMove),
  goal('escape-block', 'Ausweg 2: Blocken', 'Way out 2: block', '4k3/8/8/8/4B3/8/6PP/r6K w - - 0 1',
    'Dein König kann nicht wegziehen. Der zweite Ausweg: Stelle eine Figur zwischen den Angreifer und deinen König.',
    'Your king cannot move. The second way out: put a piece between the attacker and your king.',
    'Gut: Der Läufer versperrt dem Turm den Weg.', 'Good: the bishop stands in the rook’s way.', anyMove),
  goal('escape-capture', 'Ausweg 3: Schlagen', 'Way out 3: capture', '4k3/8/8/4B3/8/8/6PP/r6K w - - 0 1',
    'Der dritte Ausweg: Schlage die Figur, die Schach gibt.',
    'The third way out: capture the piece that is giving check.',
    'Gut: Ohne Angreifer gibt es kein Schach.', 'Good: with the attacker gone, there is no check.', anyMove),
  goal('mate', 'Schachmatt', 'Checkmate', '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1',
    '„Schachmatt“ heißt: Der König steht im Schach und hat keinen der drei Auswege. Dann ist die Partie gewonnen. Setze matt.',
    '“Checkmate” means the king is in check and none of the three ways out works. That wins the game. Deliver checkmate.',
    'Schachmatt! Du hast die Partie gewonnen.', 'Checkmate! You have won the game.', mateOrStalemate),
  goal('stalemate', 'Vorsicht, Patt', 'Beware of stalemate', 'k7/8/2K5/8/8/8/8/1Q6 w - - 0 1',
    '„Patt“ heißt: Der Gegner ist am Zug, steht nicht im Schach, hat aber keinen erlaubten Zug. Das ist nur Remis, also unentschieden. Setze matt, ohne pattzusetzen.',
    '“Stalemate” means your opponent has no legal move but is not in check. That is only a draw. Checkmate without stalemating.',
    'Matt statt Patt. Gib dem gegnerischen König Schach, wenn er keine Felder mehr hat.', 'Mate, not stalemate. When the king has no squares left, make sure it is in check.', mateOrStalemate),
]

const specialRules: LessonTask[] = [
  { ...goal('en-passant', 'En passant', 'En passant', '7k/8/8/3pP3/8/8/8/K7 w - d6 0 2',
    'Schwarz ist gerade mit dem Bauern zwei Felder an deinem vorbeigezogen. Jetzt, und nur in diesem Zug, darfst du ihn schlagen, als wäre er nur ein Feld gegangen: Ziehe deinen Bauern schräg nach d6.',
    'Black’s pawn has just moved two squares past yours. Right now, and only on this turn, you may capture it as if it had moved one square: move your pawn diagonally to d6.',
    'Richtig: Das heißt „en passant“, im Vorbeigehen.', 'Correct: this is called “en passant”, in passing.',
    move => move.isEnPassant() ? 'solved' : 'wrong'), previous: { from: 'd7', to: 'd5' } },
  goal('promotion', 'Umwandlung', 'Promotion', '8/4P2k/8/8/8/8/8/K7 w - - 0 1',
    'Erreicht ein Bauer die letzte Reihe, wird er zu einer Dame, einem Turm, Läufer oder Springer. Ziehe nach e8 und wähle die Dame.',
    'A pawn that reaches the last rank becomes a queen, rook, bishop or knight. Move to e8 and choose the queen.',
    'Aus deinem Bauern ist eine Dame geworden. Meistens ist sie die beste Wahl.', 'Your pawn is now a queen. That is usually the best choice.',
    move => move.promotion === 'q' ? 'solved' : 'wrong'),
]

export const lessons = [
  { title: 'So ziehen die Figuren', titleEn: 'How the pieces move', tasks: movement },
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
  { title: 'Schach, Matt, Patt', titleEn: 'Check, mate, stalemate', tasks: checkAndMate },
  { title: 'Sonderregeln', titleEn: 'Special rules', tasks: specialRules },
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
  { title: 'Fesselungen', titleEn: 'Pins', tasks: [
    goal('pin-file', 'Auf einer Linie', 'On a file', '4k3/8/4n3/8/8/8/8/R5K1 w - - 0 1',
      'Fessle den Springer mit dem Turm. Hinter dem Springer steht der König.',
      'Pin the knight with your rook. The king is behind the knight.',
      'Auf der e-Linie bindet der Turm den Springer. Wenn er zieht, steht sein König im Schach.',
      'The rook pins the knight on the e-file. Moving the knight would expose its king.',
      move => move.lan === 'a1e1' ? 'solved' : 'wrong'),
    goal('pin-diagonal', 'Diagonale Fesselung', 'Diagonal pin', '4kb2/8/8/8/8/2N5/8/4K3 b - - 0 1',
      'Spiele Schwarz. Fessle den Springer auf c3 mit deinem Läufer.',
      'Play Black. Pin the knight on c3 with your bishop.',
      'Der Läufer schaut durch den Springer auf den König e1. Der Springer darf nicht ziehen.',
      'The bishop looks through the knight at the king on e1. The knight cannot move.',
      move => move.lan === 'f8b4' ? 'solved' : 'wrong'),
    goal('pin-win', 'Fesselung ausnutzen', 'Exploit the pin', '4k3/8/4n3/8/5q2/8/8/2B1R1K1 w - - 0 1',
      'Der Springer auf e6 scheint die Dame zu decken. Gewinne sie mit dem Läufer.',
      'The knight on e6 seems to defend its queen. Win the queen with your bishop.',
      'Der Springer darf nicht zurückschlagen. Dein Turm würde den König angreifen.',
      'The knight cannot recapture because your rook would attack the king.',
      move => move.captured === 'q' ? 'solved' : 'wrong'),
  ] },
  { title: 'Spieß und Abzug', titleEn: 'Skewers and discoveries', tasks: [
    goal('skewer', 'König vor Dame', 'King in front of queen', '4q3/8/8/4k3/8/8/R7/K7 w - - 0 1',
      'Gib mit dem Turm so Schach, dass hinter dem König die Dame steht.',
      'Give a rook check with the queen behind the king.',
      'Der König muss die e-Linie räumen. Dann schlägst du die Dame.',
      'The king must leave the e-file. You can then take the queen.',
      move => move.lan === 'a2e2' ? 'solved' : 'wrong'),
    goal('skewer-bishop', 'Spieß mit Läufer', 'Bishop skewer', '7q/8/8/4k3/8/B7/8/K7 w - - 0 1',
      'Spieße König und Dame auf derselben Diagonale auf.',
      'Skewer the king and queen on the same diagonal.',
      'Der Läufer auf b2 greift nach dem Königszug die Dame h8 an.',
      'Once the king moves, the bishop on b2 attacks the queen on h8.',
      move => move.lan === 'a3b2' ? 'solved' : 'wrong'),
    goal('discovery', 'Abzugsschach', 'Discovered check', 'k7/8/8/8/B7/3q4/8/R5K1 w - - 0 1',
      'Öffne die a-Linie für deinen Turm und greife dabei die Dame mit dem Läufer an.',
      'Open the a-file for your rook and attack the queen with your bishop.',
      'Der Turm gibt Schach. Gleichzeitig greift der Läufer die Dame an.',
      'The rook checks while the bishop attacks the queen.',
      move => move.lan === 'a4b5' ? 'solved' : 'wrong'),
  ] },
  { title: 'Bauernendspiele', titleEn: 'Pawn endings', tasks: [
    goal('opposition', 'Direkte Opposition', 'Direct opposition', '8/4k3/8/8/4K3/8/3P4/8 w - - 0 1',
      'Stelle deinen König dem anderen auf derselben Linie mit genau einem Feld Abstand gegenüber.',
      'Face the other king on the same file with exactly one square between them.',
      'Beide Könige kontrollieren e6. Schwarz ist am Zug und muss ausweichen.',
      'Both kings control e6. Black must move aside or retreat.',
      move => move.lan === 'e4e5' ? 'solved' : 'wrong'),
    goal('square', 'Das Bauernquadrat', 'Rule of the square', '8/8/8/P3k3/8/8/8/7K b - - 0 1',
      'Stoppe als Schwarz den a-Bauern. Nähere dich seinem Umwandlungsfeld mit dem König.',
      'Stop the a-pawn as Black. Approach its promotion square with your king.',
      'Dein König hat das Quadrat betreten und kann den Bauern noch einholen.',
      'The king entered the square and can still catch the pawn.',
      move => ['e5d5','e5d6'].includes(move.lan) ? 'solved' : 'wrong'),
    goal('race', 'Wettlauf zur Dame', 'Race to promote', '8/8/8/7K/8/8/p7/6k1 b - - 0 1',
      'Bringe Schwarz mit einer neuen Dame in Vorteil.', 'Give Black the advantage by getting a new queen.',
      'Die Dame kann jetzt mit dem König zusammen mattsetzen.', 'The queen can now work with the king to deliver mate.',
      move => move.promotion === 'q' ? 'solved' : 'wrong'),
  ] },
  { title: 'Weitere Mattbilder', titleEn: 'More mating patterns', tasks: [
    goal('smother', 'Ersticktes Matt', 'Smothered mate', '6rk/6pp/8/4N3/8/8/8/6K1 w - - 0 1',
      'Der schwarze König ist von eigenen Figuren umstellt. Setze matt.',
      'The black king is boxed in by its own pieces. Deliver mate.',
      'Ein Springerschach lässt sich nicht blocken. Der König hat kein Fluchtfeld.',
      'A knight check cannot be blocked. The king has no escape.', mateOrStalemate),
    goal('support', 'Gedeckte Dame', 'Protected queen', '7k/Q7/5K2/8/8/8/8/8 w - - 0 1',
      'Setze mit der Dame matt. Dein König hilft bei der Deckung.',
      'Mate with your queen. Your king helps protect her.',
      'Dein König deckt die Dame auf g7.', 'Your king protects the queen on g7.', mateOrStalemate),
    goal('ladder-black', 'Zwei Türme am Rand', 'Two rooks at the edge', '6k1/8/8/8/8/r7/1r6/7K b - - 0 1',
      'Setze mit Schwarz matt. Ein Turm sperrt die zweite Reihe.',
      'Mate as Black. One rook cuts off the second rank.',
      'Ein Turm gibt Schach, der andere nimmt dem König die Fluchtfelder.',
      'One rook gives check and the other cuts off the escape squares.', mateOrStalemate),
  ] },
]
