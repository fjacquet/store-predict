// FOUC-prevention for StorePredict's dark-mode toggle. Externalised from
// index.html so the container's strict CSP (script-src 'self') applies.
;(() => {
  var pref = null
  try {
    pref = localStorage.getItem('storepredict-theme')
  } catch (_) {}
  var resolved =
    pref === 'light' || pref === 'dark'
      ? pref
      : window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
  if (resolved === 'dark') document.documentElement.classList.add('dark')
})()
