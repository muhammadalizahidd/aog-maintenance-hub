import '@fontsource-variable/figtree';
import '@fontsource/gilda-display';
// For the navy themes. A browser downloads these only when one of them is on.
import '@fontsource-variable/instrument-sans';
import '@fontsource/instrument-serif';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import './styles.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App.tsx';
import { queryClient } from './lib/api.ts';
import './lib/framed.ts';

// How much of a phone screen the keyboard covers, so panels can keep their buttons above it.
const view = window.visualViewport;
view?.addEventListener('resize', () => { if (view.scale < 1.05) document.documentElement.style.setProperty('--kb', `${Math.max(0, Math.round(innerHeight - view.height))}px`); });

createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={queryClient}><BrowserRouter><App /></BrowserRouter></QueryClientProvider></StrictMode>);
