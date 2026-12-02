// Vitest + RTL bootstrap. Loaded once per worker via `setupFiles` in
// vitest.config.ts. Side effects only — no exports.
import '@testing-library/jest-dom/vitest'

// Node 22+ exposes a bare `localStorage` global that is `undefined` unless
// `--localstorage-file` is passed. Vitest 4's jsdom integration omits
// `localStorage`/`sessionStorage` from its `populateGlobal` key list, so
// `window.localStorage` and bare `localStorage` are both undefined under
// Node 26 + Vitest 4 + jsdom 29. Reach into jsdom's own window (vitest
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
