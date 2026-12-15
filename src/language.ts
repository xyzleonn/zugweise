import { createContext, useContext } from 'react'

export type Language = 'de' | 'en'
export const LanguageContext = createContext<Language>('de')
export const languageKey = 'zugweise:language'
export const translate = (language: Language) => (de: string, en: string) => language === 'en' ? en : de

export function useLanguage() {
  const language = useContext(LanguageContext)
  return { language, t: translate(language) }
}

export function savedLanguage(): Language {
  try { return localStorage.getItem(languageKey) === 'en' ? 'en' : 'de' }
  catch { return 'de' }
}
