import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Chessground } from '@lichess-org/chessground'
import type { Dests, SquareClasses } from '@lichess-org/chessground/types'
import type { Chess, Color, Move, Square } from 'chess.js'
import { englishPieces, pieces } from './coach'
import { useLanguage } from './language'
import { losesMaterial, endangered } from './beginner'
import '@lichess-org/chessground/assets/chessground.base.css'

interface Props {
  game: Chess
  flipped: boolean
  color: Color
  last?: Pick<Move, 'from' | 'to'>
  hint?: Move
  locked?: boolean
  radar?: boolean
  safe?: boolean
  stars?: Square[]
  play: (moves: Move[]) => void
}

export function Promotion({ options, play, cancel }: {
  options: Move[], play: Props['play'], cancel: () => void
}) {
  const { t } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current
    if (!element || element.open) return
    element.showModal()
    // Closing hands the focus back to the board.
    return () => element.close()
  }, [options])
  if (!options.length) return null
  return <dialog ref={dialog} onCancel={cancel}>
    <h2>{t('Bauern umwandeln', 'Promote pawn')}</h2>
    {options.map(m => <button key={m.lan} onClick={() => play([m])}>{t(pieces[m.promotion!], englishPieces[m.promotion!])}</button>)}
    <button onClick={cancel}>{t('Abbrechen', 'Cancel')}</button>
  </dialog>
}

function Arrow({ hint, flipped }: Pick<Props, 'hint' | 'flipped'>) {
  if (!hint) return null
  function center(square: string) {
    const x = square.charCodeAt(0) - 96.5
    const y = 8.5 - Number(square[1])
    return flipped ? [8 - x, 8 - y] : [x, y]
  }
  const [x, y] = center(hint.from)
  const [a, b] = center(hint.to)
  const length = Math.hypot(a - x, b - y)
  const angle = Math.atan2(b - y, a - x) * 180 / Math.PI
  return <svg className="arrow" viewBox="0 0 8 8" aria-hidden>
    <path transform={`translate(${a} ${b}) rotate(${angle})`}
      d={`M.14 0 L-.32 -.31 V-.093 H${.22-length} v.186 H-.32 V.31 Z`} />
  </svg>
}

// Chessground hides replaced <square> nodes instead of deleting them. Drop those leftovers
// so repeated selections do not pile up invisible elements in the board.
function pruneSquares(root: HTMLElement | null) {
  if (!root) return
  for (const square of root.querySelectorAll('square')) {
    if (square instanceof HTMLElement && square.style.display === 'none') square.remove()
  }
}

export default function Board({ game, flipped, hint, locked, last, play, color, radar, safe, stars }: Props) {
  const { t } = useLanguage()
  const [cursor, setCursor] = useState<Square>(color === 'w' ? 'e2' : 'e7')
  const [spoken, speak] = useState('')
  const highlights = useRef<SquareClasses>(new Map())
  const root = useRef<HTMLDivElement>(null)
  const board = useRef<ReturnType<typeof Chessground>>(null)
  // Mount directly at the exercise position instead of animating from the initial army.
  const [initial] = useState(() => ({ fen: game.fen(), flipped }))
  useLayoutEffect(() => {
    const api = Chessground(root.current!, {
      fen: initial.fen,
      orientation: initial.flipped ? 'black' : 'white',
      premovable: { enabled: false },
      drawable: { enabled: false, visible: false },
      animation: { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180 },
    })
    board.current = api
    // Chessground swaps square nodes on its next animation frame, so clean up whenever the board mutates.
    const observer = new MutationObserver(() => pruneSquares(root.current))
    observer.observe(root.current!, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] })
    return () => {
      observer.disconnect()
      api.destroy()
    }
  }, [initial])

  useLayoutEffect(() => {
    const legal = !locked && game.turn() === color && !game.isGameOver() ? game.moves({ verbose: true }) : []
    const dests: Dests = new Map()
    for (const { from, to } of legal) {
      const targets = dests.get(from)
      if (!targets) dests.set(from, [to])
      // Four promotion moves share one target square; show its class only once.
      else if (!targets.includes(to)) targets.push(to)
    }
    const api = board.current!
    const base: SquareClasses = new Map((radar && !hint && !game.isGameOver() ? endangered(game, color) : [])
      .map(square => [square, 'unguarded']))
    for (const square of stars ?? []) base.set(square, 'star')
    highlights.current = base
    api.cancelMove()
    api.set({
      fen: game.fen(), check: game.inCheck(),
      orientation: flipped ? 'black' : 'white',
      turnColor: game.turn() === 'w' ? 'white' : 'black',
      lastMove: last ? [last.from, last.to] : undefined,
      highlight: { custom: base },
      events: {
        select: () => {
          if (!safe) return
          const classes = new Map(base)
          const risks = new Map<Square, boolean>()
          for (const move of legal) {
            if (move.from !== api.state.selected) continue
            risks.set(move.to, (risks.get(move.to) ?? true) && losesMaterial(move))
          }
          for (const [square, risk] of risks) {
            if (risk) classes.set(square, [base.get(square), 'risky'].filter(Boolean).join(' '))
          }
          api.set({ highlight: { custom: classes } })
        },
      },
      movable: {
        free: false, color: legal.length ? color === 'w' ? 'white' : 'black' : undefined, dests,
        events: { after: (from, to) => play(legal.filter(m => m.from === from && m.to === to)) },
      },
    })
  }, [game, last, flipped, play, color, hint, locked, radar, safe, stars])

  function describe(square: Square) {
    const piece = game.get(square)
    if (stars?.includes(square)) return `${square}, ${t('Stern', 'star')}`
    if (!piece) return `${square}, ${t('leer', 'empty')}`
    return `${square}, ${t(pieces[piece.type], englishPieces[piece.type])} ${piece.color === 'w' ? t('weiß', 'white') : t('schwarz', 'black')}`
  }

  function keyDown(event: KeyboardEvent) {
    const api = board.current!
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key]
    if (step) {
      const turn = flipped ? -1 : 1
      const clamp = (n: number) => Math.min(7, Math.max(0, n))
      const file = clamp(cursor.charCodeAt(0) - 97 + step[0] * turn)
      const rank = clamp(Number(cursor[1]) - 1 + step[1] * turn)
      const next = `${'abcdefgh'[file]}${rank + 1}` as Square
      setCursor(next)
      const target = api.state.selected && api.state.movable.dests?.get(api.state.selected)?.includes(next)
      speak(`${describe(next)}${target ? `, ${t('mögliches Ziel', 'possible destination')}` : ''}`)
    } else if (event.key === 'Enter' || event.key === ' ') {
      const from = api.state.selected
      const moving = !!from && !!api.state.movable.dests?.get(from)?.includes(cursor)
      if (from === cursor) deselect()
      else {
        api.selectSquare(cursor)
        speak(moving ? `${from} → ${cursor}` : api.state.selected === cursor
          ? `${describe(cursor)}, ${t('ausgewählt', 'selected')}` : describe(cursor))
      }
    } else if (event.key === 'Escape') deselect()
    else return
    event.preventDefault()
  }

  function deselect() {
    const api = board.current!
    api.selectSquare(null)
    api.set({ highlight: { custom: highlights.current } })
    speak(t('Auswahl aufgehoben', 'Selection cleared'))
  }

  const file = cursor.charCodeAt(0) - 97
  const rank = Number(cursor[1]) - 1

  return <div className="board" tabIndex={0} role="application" onKeyDown={keyDown}
    onFocus={() => speak(describe(cursor))}
    aria-label={t('Schachbrett: Pfeiltasten wählen ein Feld, Enter zieht', 'Chessboard: arrow keys pick a square, Enter moves')}>
    <div ref={root} />
    <span className="cursor" data-square={cursor} aria-hidden
      style={{ left: `${(flipped ? 7 - file : file) * 12.5}%`, top: `${(flipped ? rank : 7 - rank) * 12.5}%` }} />
    <span className="sr-only" aria-live="assertive">{spoken}</span>
    <Arrow hint={hint} flipped={flipped} />
  </div>
}
