import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { enfocarPrimerError } from './enfocar-error';

describe('foco en el primer error', () => {
  let siguienteCuadro: () => void;
  const campo = (id: string) => document.querySelector<HTMLElement>(`#${id}`);
  const formulario = () => document.querySelector('form');

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (trabajo: () => void) => {
      siguienteCuadro = trabajo;
      return 1;
    });
    document.body.innerHTML =
      '<form><input id="malo" aria-invalid="true" /><input id="otro" /><button id="guardar">Guardar</button></form>';
    campo('guardar')?.focus();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('va del botón al campo con error', () => {
    enfocarPrimerError(formulario());
    siguienteCuadro();
    expect(campo('malo')).toHaveFocus();
  });

  it('no le quita el foco a quien ya pasó a otro campo: escribiría donde no es', () => {
    enfocarPrimerError(formulario());
    campo('otro')?.focus();
    siguienteCuadro();
    expect(campo('otro')).toHaveFocus();
  });
});
