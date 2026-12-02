import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import deCommon from './locales/de/common.json'
import deConcerns from './locales/de/concerns.json'
import deExport from './locales/de/export.json'
import deLayout from './locales/de/layout.json'
import deReview from './locales/de/review.json'
import deUpload from './locales/de/upload.json'
import enCommon from './locales/en/common.json'
import enConcerns from './locales/en/concerns.json'
import enExport from './locales/en/export.json'
import enLayout from './locales/en/layout.json'
import enReview from './locales/en/review.json'
import enUpload from './locales/en/upload.json'
import frCommon from './locales/fr/common.json'
import frConcerns from './locales/fr/concerns.json'
import frExport from './locales/fr/export.json'
import frLayout from './locales/fr/layout.json'
import frReview from './locales/fr/review.json'
import frUpload from './locales/fr/upload.json'
import itCommon from './locales/it/common.json'
import itConcerns from './locales/it/concerns.json'
import itExport from './locales/it/export.json'
import itLayout from './locales/it/layout.json'
import itReview from './locales/it/review.json'
import itUpload from './locales/it/upload.json'

export const SUPPORTED_LANGUAGES = ['fr', 'en', 'de', 'it'] as const
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]

/** Add a namespace here AND as JSON files under `locales/<lang>/` (parity test covers it). */
export const NAMESPACES = ['common', 'upload', 'review', 'concerns', 'layout', 'export'] as const
export const DEFAULT_NS = 'common' satisfies (typeof NAMESPACES)[number]

export const resources = {
  en: {
    common: enCommon,
    upload: enUpload,
    review: enReview,
    concerns: enConcerns,
    export: enExport,
    layout: enLayout,
  },
  fr: {
    common: frCommon,
    upload: frUpload,
    review: frReview,
    concerns: frConcerns,
    export: frExport,
    layout: frLayout,
  },
  de: {
    common: deCommon,
    upload: deUpload,
    review: deReview,
    concerns: deConcerns,
    export: deExport,
    layout: deLayout,
  },
  it: {
    common: itCommon,
    upload: itUpload,
    review: itReview,
    concerns: itConcerns,
    export: itExport,
    layout: itLayout,
  },
} as const

// Keep <html lang> in step with the active locale (screen-reader pronunciation).
i18n.on('languageChanged', (lng) => {
  if (typeof document !== 'undefined') document.documentElement.lang = lng
})

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'fr',
    supportedLngs: SUPPORTED_LANGUAGES,
    defaultNS: DEFAULT_NS,
    ns: NAMESPACES,
    // React already escapes interpolated values.
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'storepredict-lang',
      caches: ['localStorage'],
    },
  })

export default i18n
