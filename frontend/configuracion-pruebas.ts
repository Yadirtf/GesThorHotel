// Configuración global de Vitest: agrega los comparadores de Testing Library
// (toBeInTheDocument, toHaveTextContent...) y limpia el DOM entre pruebas.
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// La primera prueba de cada archivo carga la pantalla en frío y, con el CI ocupado, pasa del segundo que trae por
// defecto. Solo alarga la espera de lo que no llega: lo que llega a tiempo tarda lo mismo.
configure({ asyncUtilTimeout: 3_000 });

// jsdom no implementa scrollTo; el enrutador lo usa para restaurar el desplazamiento.
window.scrollTo = () => undefined;
// Tampoco scrollIntoView, que usan los avisos para quedar a la vista en el celular.
Element.prototype.scrollIntoView = () => undefined;

afterEach(() => {
  cleanup();
});

// jsdom no implementa <dialog> modal. Este doble mínimo solo abre y cierra y emite "close";
// atrapar el foco, Escape y el fondo inerte los da el navegador (verificado en Chromium).
if (!('showModal' in HTMLDialogElement.prototype)) {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    },
    close(this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return;
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    },
  });
}
