import { useSyncExternalStore } from 'react'

export type ThemePreference = 'auto' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'storepredict-theme'
const MEDIA_QUERY = '(prefers-color-scheme: dark)'

const isPreference = (v: unknown): v is ThemePreference =>
  v === 'auto' || v === 'light' || v === 'dark'

const readStoredPreference = (): ThemePreference => {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === 'light' || v === 'dark') return v
  } catch {
    // Safari private mode throws on localStorage access. Fall through.
  }
  return 'auto'
}

const persistPreference = (pref: ThemePreference): void => {
  try {
    if (pref === 'auto') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, pref)
  } catch {
    // Same Safari private mode caveat — silent failure is fine, the
    // preference still applies for the lifetime of the tab.
  }
}

const applyClass = (resolved: ResolvedTheme): void => {
  const cls = document.documentElement.classList
  if (resolved === 'dark') cls.add('dark')
  else cls.remove('dark')
}

const osPrefersDark = (): boolean => {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia(MEDIA_QUERY).matches
}

const computeResolved = (pref: ThemePreference): ResolvedTheme => {
  if (pref === 'light' || pref === 'dark') return pref
  return osPrefersDark() ? 'dark' : 'light'
}

interface ThemeState {
  preference: ThemePreference
  resolved: ResolvedTheme
}

// Module-level store: every useTheme() consumer (toggle, charts, shading) shares one state.
const load = (): ThemeState => {
  const preference = readStoredPreference()
  return { preference, resolved: computeResolved(preference) }
}
let state = load()
// Apply on load; theme-init.js does it pre-paint, but the hook must not depend on it.
if (typeof document !== 'undefined') applyClass(state.resolved)

/** Test-only: re-read storage and re-apply the class, as a fresh page load would. */
export function __resetThemeForTests(): void {
  state = load()
  if (typeof document !== 'undefined') applyClass(state.resolved)
  for (const l of listeners) l()
}
const listeners = new Set<() => void>()

const commit = (next: ThemeState): void => {
  if (next.preference === state.preference && next.resolved === state.resolved) return
  state = next
  applyClass(next.resolved)
  for (const l of listeners) l()
}

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  // `auto` follows the OS; harmless no-op update when a fixed preference is set.
  const mq = window.matchMedia?.(MEDIA_QUERY)
  const onOs = () => {
    if (state.preference === 'auto') commit({ ...state, resolved: computeResolved('auto') })
  }
  mq?.addEventListener('change', onOs)
  return () => {
    listeners.delete(l)
    mq?.removeEventListener('change', onOs)
  }
}

const setPreference = (p: ThemePreference): void => {
  if (!isPreference(p)) return
  persistPreference(p)
  commit({ preference: p, resolved: computeResolved(p) })
}

/**
 * 3-state theme preference (`auto` / `light` / `dark`) backed by
 * `localStorage['storepredict-theme']`, shared by all consumers.
 * `auto` follows the OS via `matchMedia`; `light` / `dark` override.
 */
export function useTheme(): {
  preference: ThemePreference
  resolved: ResolvedTheme
  setPreference(p: ThemePreference): void
} {
  const s = useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  )
  return { ...s, setPreference }
}
