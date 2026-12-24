import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import './index.css';

// When a new version goes live while the page is open, the old page asks for files
// that no longer exist (slide export, charts…). Reload once to pick up the new version.
window.addEventListener('vite:preloadError', (event) => {
  const key = 'iccc-reloaded-for-update';
  const last = Number(sessionStorage.getItem(key) || 0);
  if (Date.now() - last < 60_000) return; // already tried: let the error show instead
  sessionStorage.setItem(key, String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
