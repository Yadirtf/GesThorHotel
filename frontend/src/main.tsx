import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/app';

const contenedor = document.getElementById('raiz');
if (!contenedor) throw new Error('No se encontró el elemento #raiz en index.html.');

createRoot(contenedor).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
