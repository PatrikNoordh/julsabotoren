import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { supabaseConnector } from './realtime/supabase.ts'
import { theme } from './themes/workshop/theme.ts'
import './styles.css'

for (const [name, color] of Object.entries(theme.colors)) {
  document.documentElement.style.setProperty(`--${name}`, color)
}

const connect = supabaseConnector(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
)

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App connect={connect} location={window.location} />
    </StrictMode>,
  )
}
