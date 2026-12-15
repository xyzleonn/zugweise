import type { Color, PieceSymbol } from 'chess.js'

// All curved surfaces share a large softbox above the left shoulder.
function gloss(x: number, y: number, rx: number, ry: number, angle = 0) {
  return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"
    transform="rotate(${angle} ${x} ${y})" fill="url(#gloss)"/>`
}

function bead(x: number, y: number, r: number) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#round)"/>
    ${gloss(x - .32*r, y - .52*r, .54*r, .29*r, -32)}`
}

// Overlapping fills give the soft lip and occlusion of a rounded collar.
function ring(y: number, width: number, height: number) {
  return `<g transform="translate(50 ${y}) scale(${width/60} ${height/16})">
    <path d="M-30 1C-30-6-25-8 0-8S30-6 30 1C30 7 24 8 0 8S-30 7-30 1" fill="url(#band)"/>
    <ellipse cy="-2" rx="29" ry="5.8" fill="url(#lip)"/>
    ${gloss(-12,-4,15,3,-4)}
  </g>`
}

const foot = `${ring(82, 66, 19)}${ring(74, 54, 11)}`
const stem = `
  <path d="M37 46C40 59 34 64 28 70C22 77 78 77 72 70C66 64 60 59 63 46Z" fill="url(#body)"/>
  <path d="M37 46Q39 55 35 61H65Q61 55 63 46Z" fill="url(#under)"/>
  ${gloss(40,64,3.8,10,26)}`
const collar = ring(48, 47, 12)

const bodies: Record<PieceSymbol, string> = {
  p: `<g transform="translate(7 11) scale(.86)">
    ${ring(82, 64, 19)}
    <path d="M38 43C40 56 36 62 29 70C17 84 83 84 71 70C64 62 60 56 62 43Z" fill="url(#body)"/>
    <path d="M38 46Q39 55 35 60H65Q61 55 62 46Z" fill="url(#under)"/>
    ${gloss(40,63,4,10,28)}
    ${ring(47, 44, 12)}
    ${bead(50,27,19.5)}
  </g>`,
  r: `
    ${foot}
    <path d="M30 35H70Q66 55 74 71C77 77 23 77 26 71Q34 55 30 35" fill="url(#body)"/>
    <path d="M30 36H70Q68 46 69 57H31Q32 46 30 36" fill="url(#under)"/>
    ${gloss(37,56,4.5,15,5)}
    ${ring(41, 52, 12)}
    <g fill="url(#body)">
      <path id="tower" d="M20 31V21Q20 14 27 14H29Q35 14 35 20V23C35 28 43 28 43 23V19Q43 13 49 13H51Q57 13 57 19V23C57 28 65 28 65 23V20Q65 14 71 14H73Q80 14 80 21V31Q80 42 69 42Q50 44 31 42Q20 42 20 31"/>
    </g>
    <use href="#tower" fill="url(#cap)"/>
    ${gloss(27,18,8,4,-12)}${gloss(49,17,7,3)}${gloss(71,18,6,3)}
    ${gloss(27,32,5,9,-18)}`,
  n: `
    ${foot}
    <path d="M38 21C44 6 70 14 78 32Q81 38 78 41Q87 50 82 58C89 76 72 77 56 71Z" fill="url(#mane)"/>
    ${gloss(64,22,14,4,38)}${gloss(77,44,4,9,-25)}
    <path d="M45 23C70 16 70 52 75 65Q79 75 68 75H32C19 75 25 62 35 55Q46 47 44 34Z" fill="url(#body)"/>
    <path d="M33 57Q45 49 44 36L60 34C62 45 49 56 33 57" fill="url(#under)"/>
    ${gloss(39,64,6,14,43)}
    <path d="M34 19C34 7 39 5 47 15C62 15 68 31 57 42C51 49 43 47 36 51C30 54 27 60 19 57C10 54 9 46 15 39L25 25Q28 21 34 19" fill="url(#round)"/>
    ${gloss(31,26,10,5,-45)}
    <ellipse cx="22" cy="47" rx="11" ry="10" fill="url(#cheek)"/>
    <ellipse cx="18" cy="46" rx="2.4" ry="3" fill="url(#inset)" transform="rotate(32 18 46)"/>
    <ellipse cx="35" cy="31" rx="3.7" ry="4.3" fill="url(#eye)"/>
    ${gloss(34,29.5,1.9,1.6)}
    ${gloss(48,34,8,9,-20)}`,
  b: `
    ${foot}${stem}${collar}
    ${bead(50,14,7)}
    <path d="M50 16C45 16 29 26 29 37C29 51 71 51 71 37Q71 31 65 26L54 37C50 41 46 37 49 33L60 22Q54 16 50 16" fill="url(#round)"/>
    ${gloss(41,27,12,5,-42)}`,
  q: `
    ${foot}${stem}
    <path d="M27 44L14 24Q13 19 19 22L30 31Q34 34 33 28L29 16Q29 11 34 15L43 27Q46 30 47 25L48 12H52L53 25Q54 30 57 27L66 15Q71 11 71 16L67 28Q66 34 70 31L81 22Q87 19 86 24L73 44C70 51 30 51 27 44" fill="url(#body)"/>
    ${gloss(38,38,15,6,-6)}
    ${ring(47, 51, 13)}
    ${bead(16,23,6)}${bead(31,16,6)}${bead(50,12,6.8)}${bead(69,16,6)}${bead(84,23,6)}`,
  k: `
    ${foot}${stem}
    <path d="M45 31V21H40C33 21 33 12 40 12H45V10C45 3 55 3 55 10V12H60C67 12 67 21 60 21H55V31Z" fill="url(#round)"/>
    ${gloss(48,10,4,3)}${gloss(40,15,5,2)}
    <path d="M50 29C28 14 12 30 27 45C34 53 66 53 73 45C88 30 72 14 50 29" fill="url(#body)"/>
    <ellipse cx="36" cy="35" rx="13" ry="11" fill="url(#cheek)"/>
    <ellipse cx="64" cy="35" rx="13" ry="11" fill="url(#cheek)"/>
    ${gloss(33,29,9,4,-20)}${gloss(61,29,8,4,-25)}
    ${ring(48, 52, 13)}`,
}

function artwork(side: Color, role: PieceSymbol) {
  const white = side === 'w'
  const light = white ? '#FFFFFF' : '#636D7E'
  const mid = white ? '#E8ECF2' : '#2E3440'
  const dark = white ? '#B8C2D1' : '#13161C'
  const bounce = white ? '#dce4ef' : '#495467'
  const rim = white ? '#ffffff' : '#909eb2'
  const recess = white ? '#8391aa' : '#090c13'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" stroke="none">
    <defs>
      <radialGradient id="round" cx=".49" cy=".49" fx=".21" fy=".16" r=".53">
        <stop stop-color="${light}"/><stop offset=".48" stop-color="${mid}"/>
        <stop offset=".88" stop-color="${dark}"/><stop offset="1" stop-color="${bounce}"/>
      </radialGradient>
      <linearGradient id="body">
        <stop stop-color="${bounce}"/><stop offset=".19" stop-color="${light}"/>
        <stop offset=".48" stop-color="${mid}"/><stop offset=".87" stop-color="${dark}"/>
        <stop offset="1" stop-color="${bounce}"/>
      </linearGradient>
      <linearGradient id="band" x2="0" y2="1">
        <stop stop-color="${rim}"/><stop offset=".4" stop-color="${light}"/>
        <stop offset=".68" stop-color="${mid}"/><stop offset=".94" stop-color="${dark}"/>
        <stop offset="1" stop-color="${bounce}"/>
      </linearGradient>
      <radialGradient id="lip" cx=".45" cy="0" r=".69">
        <stop stop-color="${recess}"/><stop offset=".44" stop-color="${dark}"/>
        <stop offset=".82" stop-color="${light}"/><stop offset="1" stop-color="${rim}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="mane" cx=".18" cy=".78" r=".88">
        <stop offset=".57" stop-color="${recess}"/><stop offset=".84" stop-color="${mid}"/>
        <stop offset=".96" stop-color="${light}"/><stop offset="1" stop-color="${bounce}"/>
      </radialGradient>
      <linearGradient id="under" x2="0" y2="1">
        <stop offset=".24" stop-color="${recess}" stop-opacity=".85"/>
        <stop offset="1" stop-color="${recess}" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="cap" x2="0" y2="1">
        <stop stop-color="${rim}" stop-opacity=".8"/><stop offset=".34" stop-color="${light}" stop-opacity="0"/>
        <stop offset=".68" stop-color="${dark}" stop-opacity="0"/><stop offset="1" stop-color="${dark}" stop-opacity=".8"/>
      </linearGradient>
      <radialGradient id="cheek" cx=".32" cy=".29" r=".68">
        <stop stop-color="${light}"/><stop offset="1" stop-color="${mid}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="gloss">
        <stop stop-color="white" stop-opacity="${white ? .96 : .44}"/>
        <stop offset="1" stop-color="white" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="inset" x2="0" y2="1">
        <stop stop-color="${recess}"/><stop offset="1" stop-color="${mid}"/>
      </linearGradient>
      <radialGradient id="eye" cx=".35" cy=".28" r=".8">
        <stop stop-color="#566073"/><stop offset=".65" stop-color="#111621"/>
        <stop offset="1" stop-color="${white ? dark : light}"/>
      </radialGradient>
      <filter id="contact" x="-30%" y="-150%" width="160%" height="400%">
        <feGaussianBlur stdDeviation="2.5 1.65"/>
      </filter>
      <filter id="lift" x="-15%" y="-10%" width="130%" height="125%" color-interpolation-filters="sRGB">
        <feGaussianBlur in="SourceAlpha" stdDeviation="2.1" result="soft"/>
        <feOffset in="soft" dx=".4" dy="1.8" result="inset"/>
        <feComposite in="SourceAlpha" in2="inset" operator="out" result="rim"/>
        <feFlood flood-color="${rim}" flood-opacity="${white ? .45 : .65}"/>
        <feComposite in2="rim" operator="in"/>
        <feComposite in2="SourceGraphic" operator="atop"/>
        <feDropShadow dx=".7" dy="1.4" stdDeviation="1.5" flood-color="#080c16" flood-opacity=".2"/>
      </filter>
    </defs>
    <ellipse cx="51" cy="${role === 'p' ? 89 : 91}" rx="${role === 'p' ? 28 : 33}" ry="4"
      fill="#050810" opacity="0.35" filter="url(#contact)"/>
    <g filter="url(#lift)">${bodies[role]}</g>
  </svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

// A puffy star with rounded tips, centred on (50, cy).
function starPath(cy: number, outer: number, inner: number) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI * (i / 5 - .5)
    const radius = i % 2 ? inner : outer
    return [50 + radius * Math.cos(angle), cy + radius * Math.sin(angle)]
  })
  // Round every corner by curving from the middle of one edge to the next.
  const towards = (from: number[], to: number[], share: number) =>
    from.map((n, axis) => (n + (to[axis] - n) * share).toFixed(1)).join(' ')
  return points.map((point, i) => {
    const share = i % 2 ? .24 : .34
    const before = towards(point, points[(i + 9) % 10], share)
    return `${i ? 'L' : 'M'}${before}Q${towards(point, point, 0)} ${towards(point, points[(i + 1) % 10], share)}`
  }).join('') + 'Z'
}

// Lesson goals, lit like the pieces.
function starArt() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <defs>
      <radialGradient id="face" cx=".5" cy=".5" fx=".3" fy=".2" r=".62">
        <stop stop-color="#fff3bd"/><stop offset=".42" stop-color="#ffd04d"/>
        <stop offset=".86" stop-color="#f2a51f"/><stop offset="1" stop-color="#e08a12"/>
      </radialGradient>
      <linearGradient id="side" x2="0" y2="1">
        <stop offset=".3" stop-color="#d98a14"/><stop offset="1" stop-color="#8f4d08"/>
      </linearGradient>
      <radialGradient id="gloss">
        <stop stop-color="white" stop-opacity=".9"/><stop offset="1" stop-color="white" stop-opacity="0"/>
      </radialGradient>
      <filter id="soft" x="-30%" y="-150%" width="160%" height="400%"><feGaussianBlur stdDeviation="2.5 1.65"/></filter>
      <filter id="puff" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2"/></filter>
    </defs>
    <ellipse cx="51" cy="87" rx="27" ry="4.5" fill="#050810" opacity=".45" filter="url(#soft)"/>
    <path d="${starPath(53, 39, 22)}" fill="url(#side)"/>
    <path d="${starPath(48, 39, 22)}" fill="url(#face)"/>
    <path d="${starPath(47, 24, 14)}" fill="#ffe27a" opacity=".65" filter="url(#puff)"/>
    <ellipse cx="41" cy="36" rx="10" ry="6" transform="rotate(-38 41 36)" fill="url(#gloss)"/>
    <ellipse cx="50" cy="19" rx="3.5" ry="5" fill="url(#gloss)"/>
    <ellipse cx="24" cy="39" rx="6" ry="2.6" transform="rotate(14 24 39)" fill="url(#gloss)"/>
  </svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const roles = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' }
export const pieceArt = { w: {} as Record<PieceSymbol, string>, b: {} as Record<PieceSymbol, string> }

export function installPieces() {
  const rules = []
  for (const side of ['w', 'b'] as const) {
    for (const role of Object.keys(roles) as PieceSymbol[]) {
      const url = artwork(side, role)
      pieceArt[side][role] = url
      rules.push(`.cg-wrap piece.${side === 'w' ? 'white' : 'black'}.${roles[role]}{background-image:url("${url}")}`)
    }
  }
  rules.push(`square.star::after{background-image:url("${starArt()}")}`)
  const style = document.createElement('style')
  style.textContent = rules.join('\n')
  document.head.append(style)
}
