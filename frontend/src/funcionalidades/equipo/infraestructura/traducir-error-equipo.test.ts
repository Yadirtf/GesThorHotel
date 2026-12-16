import { describe, expect, it } from 'vitest';

import { traducirErrorEquipo } from './traducir-error-equipo';

const respuesta = (estado: number, cuerpo: unknown) =>
  traducirErrorEquipo({ tipo: 'respuesta', estado, cuerpo });
const api = (estado: number, codigo?: string, extra: object = {}) =>
  respuesta(estado, { estado, mensaje: 'Mensaje', ...(codigo ? { codigo } : {}), ...extra });

describe('errores del equipo', () => {
  it('red y formato', () => {
    expect(traducirErrorEquipo({ tipo: 'red' })).toEqual({ tipo: 'sin-conexion' });
    expect(traducirErrorEquipo({ tipo: 'tiempo-agotado', tiempoLimiteMs: 1 })).toEqual({
      tipo: 'sin-conexion',
    });
    expect(traducirErrorEquipo({ tipo: 'formato' })).toEqual({ tipo: 'inesperado' });
  });

  it('códigos de la API', () => {
    expect(api(409, 'sede.elegir')).toEqual({ tipo: 'elegir-sede' });
    expect(api(404, 'equipo.miembro_inexistente')).toEqual({ tipo: 'no-encontrado' });
    expect(api(404, 'invitaciones.inexistente')).toEqual({ tipo: 'no-encontrado' });
    expect(api(422, 'equipo.ultimo_dueno')).toEqual({ tipo: 'rechazado', mensaje: 'Mensaje' });
    expect(api(400, undefined, { campos: { nombre: 'Mal' } })).toEqual({
      tipo: 'datos',
      campos: { nombre: 'Mal' },
    });
    expect(api(403, 'acceso.denegado')).toEqual({ tipo: 'sin-permiso' });
    expect(api(404)).toEqual({ tipo: 'no-encontrado' });
    expect(api(500)).toEqual({ tipo: 'inesperado' });
    expect(respuesta(502, 'no es json')).toEqual({ tipo: 'inesperado' });
  });
});
