import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/app';
import { crearReportador } from './app/monitoreo';

const contenedor = document.getElementById('raiz');
if (!contenedor) throw new Error('No se encontró el elemento #raiz en index.html.');

const reportarError = crearReportador(import.meta.env);

createRoot(contenedor, {
  onUncaughtError: reportarError,
  onCaughtError: reportarError,
}).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
