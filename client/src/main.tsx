import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/manrope';
import './styles.css';
import { App } from './App';
import { AppProvider } from './lib/state';
import { standaloneDemo } from './lib/runtime';

const Router = standaloneDemo ? HashRouter : BrowserRouter;
createRoot(document.getElementById('root')!).render(
  <StrictMode><Router><AppProvider><App /></AppProvider></Router></StrictMode>,
);
