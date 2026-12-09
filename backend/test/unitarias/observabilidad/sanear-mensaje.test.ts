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

  it('oculta URLs con credenciales, tokens Bearer y claves', () => {
    const mensaje = sanearMensaje(
      'connect ECONNREFUSED redis://default:s3cr3t@red-abc:6379 Bearer eyJabc.def token=abc123 API_KEY: zz9',
    );
    expect(mensaje).toBe(
      'connect ECONNREFUSED [url] Bearer [oculto] token=[oculto] API_KEY: [oculto]',
    );
    expect(sanearMensaje('fallo en https://u:p@api.wompi.co/v1?firma=x')).toBe('fallo en [url]');
  });

  it('oculta claves en JSON, con prefijo o con comillas, Basic, JWT y llaves de Wompi', () => {
    expect(sanearMensaje('{"password":"x","api_key":"y"}')).toBe(
      '{"password":[oculto],"api_key":[oculto]}',
    );
    expect(sanearMensaje('access_token=abc&client_secret=def')).toBe(
      'access_token=[oculto]&client_secret=[oculto]',
    );
    expect(sanearMensaje('token: "abc def" fin')).toBe('token: [oculto] fin');
    expect(sanearMensaje('Authorization: Basic dXNlcjpwYXNz')).toBe(
      'Authorization: Basic [oculto]',
    );
    expect(sanearMensaje('jwt eyJhbGc.eyJzdWIi.firmaX')).toBe('jwt [jwt]');
    expect(sanearMensaje('llaves prv_prod_AbC123 y prod_integrity_XyZ')).toBe(
      'llaves [llave] y [llave]',
    );
  });

  it('no se traba con entradas hechas para que la expresión retroceda (ReDoS)', () => {
    for (const entrada of [
      'token'.repeat(20_000),
      `${'a-'.repeat(20_000)}key`,
      '"'.repeat(50_000),
    ]) {
      const inicio = performance.now();
      sanearMensaje(entrada);
      expect(performance.now() - inicio).toBeLessThan(50);
    }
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
