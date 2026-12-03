import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { initCsg } from './geometry/csg'
import './styles.css'

const root = document.getElementById('root')!

initCsg().then(
  () => {
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  },
  (error: unknown) => {
    console.error('Failed to load the 3D engine (WebAssembly)', error)
    root.textContent = '3D エンジン (WebAssembly) を読み込めなかった'
  },
)
