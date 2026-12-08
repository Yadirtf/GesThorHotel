import { describe, expect, it } from 'vitest';
import {
  resumirError,
  sanearMensaje,
} from '../../../src/compartido/aplicacion/observabilidad/sanear-mensaje';

describe('sanearMensaje', () => {
  it('quita los parámetros de un error de consulta de drizzle', () => {
    const mensaje =
      'Failed query: insert into "huespedes" ("nombre", "documento") values ($1, $2)\nparams: Ana López,1032456789';
    expect(sanearMensaje(mensaje)).toBe(
      'Failed query: insert into "huespedes" ("nombre", "documento") values ($1, $2)',
    );
  });

  it('quita "params:" aunque venga en la misma línea', () => {
    expect(sanearMensaje('falló params: [1,"Ana"]')).toBe('falló');
  });

  it('enmascara correos y números largos (documentos, teléfonos)', () => {
    expect(sanearMensaje('No se pudo avisar a ana@hotel.co al 300 123 4567 (doc 1032456789)')).toBe(
      'No se pudo avisar a [correo] al [número] (doc [número])',
    );
  });

  it('recorta mensajes muy largos', () => {
    expect(sanearMensaje('x'.repeat(500))).toHaveLength(201);
  });
});

describe('resumirError', () => {
  it('conserva tipo y pila, con el mensaje saneado una sola vez', () => {
    const error = new TypeError('Failed query: select 1\nparams: 1032456789');
    const resumen = resumirError(error);
    expect(resumen).toMatch(/^TypeError: Failed query: select 1\n\s+at /);
    expect(resumen).not.toMatch(/1032456789|params/);
  });

  it('describe valores que no son Error sin mostrarlos', () => {
    expect(resumirError({ documento: '1032456789' })).toBe('Error desconocido');
  });

  it('funciona con errores sin pila', () => {
    const error = new Error('sin pila');
    error.stack = undefined;
    expect(resumirError(error)).toBe('Error: sin pila');
  });
});
