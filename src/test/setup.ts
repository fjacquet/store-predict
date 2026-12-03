// Vitest + RTL bootstrap. Loaded once per worker via `setupFiles` in
// vitest.config.ts. Side effects only — no exports.
import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'
import '../i18n' // initialise i18next once for every test file

// Node 22+ exposes a bare `localStorage` global that is `undefined` unless
// `--localstorage-file` is passed. Vitest's jsdom integration omits
// `localStorage`/`sessionStorage` from its `populateGlobal` key list, so
// `window.localStorage` and bare `localStorage` are both undefined under
// current Node + Vitest + jsdom. Reach into jsdom's own window (vitest
// stashes it on `globalThis.jsdom`) and forward `localStorage` /
// `sessionStorage` to the test global.
interface JSDOMHandle {
  window: {
    localStorage: Storage
    sessionStorage: Storage
  }
}
const jsdomHandle = (globalThis as unknown as { jsdom?: JSDOMHandle }).jsdom
if (jsdomHandle?.window?.localStorage) {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      return jsdomHandle.window.localStorage
    },
  })
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    get() {
      return jsdomHandle.window.sessionStorage
    },
  })
}

// jsdom has no matchMedia; useTheme needs a (never-matching) one.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })
}

// jsdom has no canvas: make getContext return null quietly instead of logging "Not implemented".
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = () => null
}

// CI runners under v8 coverage render the app screens slowly; 1 s findBy* timed out there.
configure({ asyncUtilTimeout: 5000 })
