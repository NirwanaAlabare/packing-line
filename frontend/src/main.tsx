import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App.tsx'
import AuthProvider from './features/auth/AuthProvider.tsx'
import { IS_EMBED } from './lib/api.ts'
import { BASE_PATH } from './lib/base.ts'
import EmbedManagerPage from './pages/EmbedManagerPage.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {IS_EMBED ? (
      <EmbedManagerPage />
    ) : (
      <BrowserRouter basename={BASE_PATH}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    )}
  </StrictMode>,
)
