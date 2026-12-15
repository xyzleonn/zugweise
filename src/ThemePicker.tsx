import { useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { useLanguage } from './language'

const themes = {
  platinum: 'Obsidian Platinum',
  amber: 'Cyber Amber',
  jade: 'Jade Obsidian',
  amethyst: 'Midnight Amethyst',
}
type Theme = keyof typeof themes
const key = 'zugweise:theme'

function savedTheme(): Theme {
  try {
    const saved = localStorage.getItem(key)
    if (saved && Object.hasOwn(themes, saved)) return saved as Theme
  } catch {
    // Theme changes still work for this session.
  }
  return 'platinum'
}

export default function ThemePicker() {
  const { t } = useLanguage()
  const [theme, setTheme] = useState(savedTheme)
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  function choose(id: Theme) {
    setTheme(id)
    panel.current?.hidePopover()
    try { localStorage.setItem(key, id) } catch { /* Storage is optional. */ }
  }

  return <>
    <button className="theme-picker" popoverTarget="themes" aria-label={`${t('Farbthema', 'Color theme')}: ${themes[theme]}`}>
      <span className="swatch" /><span>{themes[theme]}</span><ChevronDown />
    </button>
    <div popover="auto" id="themes" ref={panel} role="group" aria-label={t('Farbthema', 'Color theme')}>
      {(Object.keys(themes) as Theme[]).map(id => <button key={id} data-theme={id}
        aria-pressed={theme === id} onClick={() => choose(id)}>
        <span className="swatch" />{themes[id]}{theme === id && <Check />}
      </button>)}
    </div>
  </>
}
