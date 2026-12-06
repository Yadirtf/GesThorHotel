// Configuración global de Vitest: agrega los comparadores de Testing Library
// (toBeInTheDocument, toHaveTextContent...) y limpia el DOM entre pruebas.
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom no implementa scrollTo; el enrutador lo usa para restaurar el desplazamiento.
window.scrollTo = () => undefined;

afterEach(() => {
  cleanup();
});
