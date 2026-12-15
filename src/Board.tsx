import { useLayoutEffect, useRef, useState } from 'react'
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
  last?: Move
  hint?: Move
  radar?: boolean
  safe?: boolean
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
  }, [options])
  if (!options.length) return null
  return <dialog ref={dialog} onCancel={cancel}>
    <h2>{t('Bauern umwandeln', 'Promote pawn')}</h2>
    {options.map(m => <button key={m.lan} onClick={() => play([m])}>{t(pieces[m.promotion!], englishPieces[m.promotion!])}</button>)}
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

export default function Board({ game, flipped, hint, last, play, color, radar, safe }: Props) {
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
    const legal = !hint && game.turn() === color && !game.isGameOver() ? game.moves({ verbose: true }) : []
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
  }, [game, last, flipped, play, color, hint, radar, safe])

  return <div className="board">
    <div ref={root} />
    <Arrow hint={hint} flipped={flipped} />
  </div>
}
