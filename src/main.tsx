// MUST be the first import — installs runtime privacy/transport guards on
// globalThis.fetch, XMLHttpRequest.prototype.open, navigator.sendBeacon and
// globalThis.WebSocket before any other module captures a reference to them.
import './privacy/fetchGuard'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './i18n'
import './index.css'

const rootEl = document.getElementById('root')
if (!rootEl) throw new Error('store-predict: missing #root element in index.html')

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
