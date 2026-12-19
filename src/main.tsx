import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import App from './App';
import './index.css';

// Use HashRouter on static GitHub Pages hosts so direct links and refreshes never 404,
// while preserving clean BrowserRouter URLs during local development.
const isGitHubPages =
  typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

if (isGitHubPages && !window.location.hash.startsWith('#/')) {
  const repoBase = '/min-awwal';
  const path = window.location.pathname || '/';
  const rel = path.startsWith(repoBase) ? path.slice(repoBase.length) : path;
  if (rel && rel !== '/' && rel !== '/index.html' && rel !== '/404.html') {
    const cleanRel = rel.startsWith('/') ? rel : `/${rel}`;
    window.location.replace(`${repoBase}/#${cleanRel}${window.location.search}`);
  }
}

const Router = isGitHubPages ? HashRouter : BrowserRouter;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <AppProvider>
        <App />
      </AppProvider>
    </Router>
  </StrictMode>
);
