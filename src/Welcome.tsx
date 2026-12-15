import { useLayoutEffect, useRef, useState } from 'react'
import { useLanguage } from './language'

const key = 'zugweise:welcome:v1'

// Ask only on a first visit. "pending" survives a reload before the answer.
function firstVisit() {
  try {
    const saved = localStorage.getItem(key)
    if (saved) return saved === 'pending'
    const fresh = !localStorage.getItem('zugweise:session:v1') && !localStorage.getItem('zugweise:training:v1')
    localStorage.setItem(key, fresh ? 'pending' : 'done')
    return fresh
  } catch {
    return false
  }
}

export default function Welcome({ beginner, toggleLanguage }: { beginner: () => void, toggleLanguage: () => void }) {
  const { t } = useLanguage()
  // Read during the first render, before the app saves its first session.
  const [open, setOpen] = useState(firstVisit)
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
  }, [open])
  if (!open) return null

  function answer(knowsRules: boolean) {
    try { localStorage.setItem(key, 'done') } catch { /* Storage is optional. */ }
    dialog.current?.close()
    setOpen(false)
    if (!knowsRules) beginner()
  }

  return <dialog ref={dialog} className="welcome" onCancel={() => answer(true)}>
    <h2>{t('Kennst du die Schachregeln?', 'Do you know the rules of chess?')}</h2>
    <p>{t('Falls nicht, zeigen wir dir Schritt für Schritt, wie die Figuren ziehen. Danach spielst du auf der leichtesten Stufe mit eingeschalteten Brett-Hilfen.',
      'If not, we will show you step by step how the pieces move. Afterwards you play on the easiest level with board aids switched on.')}</p>
    <button className="primary" onClick={() => answer(false)}>{t('Nein, bring es mir bei', 'No, teach me')}</button>
    <button onClick={() => answer(true)}>{t('Ja, direkt spielen', 'Yes, let me play')}</button>
    <button onClick={toggleLanguage}>{t('English', 'Deutsch')}</button>
  </dialog>
}
