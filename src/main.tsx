import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { registerSW } from 'virtual:pwa-register'

registerSW({ immediate: true, onRegisteredSW(_u, r) { r && setInterval(() => r.update(), 60_000) } })
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
