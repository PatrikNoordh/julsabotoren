import { createRoot } from 'react-dom/client'
import { routeFor } from './route.ts'

const root = document.getElementById('root')
if (root) createRoot(root).render(<main data-view={routeFor(window.location.pathname)} />)
