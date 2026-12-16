import { describe, expect, it } from 'vitest';

import { traducirErrorInvitacion } from './traducir-error-invitacion';

const respuesta = (estado: number, cuerpo: unknown) =>
  traducirErrorInvitacion({ tipo: 'respuesta', estado, cuerpo });
const api = (estado: number, codigo?: string) =>
  respuesta(estado, { estado, mensaje: 'Mensaje', ...(codigo ? { codigo } : {}) });

describe('errores de la invitación', () => {
  it('red, formato y enlace que ya no sirve', () => {
    expect(traducirErrorInvitacion({ tipo: 'red' })).toEqual({ tipo: 'sin-conexion' });
    expect(traducirErrorInvitacion({ tipo: 'formato' })).toEqual({ tipo: 'inesperado' });
    expect(api(410, 'invitacion.invalida')).toEqual({ tipo: 'invalida' });
  });

  it('códigos de la API', () => {
    expect(api(401, 'sesion.credenciales_invalidas')).toEqual({ tipo: 'credenciales' });
    expect(api(401, 'sesion.verificacion_requerida')).toEqual({ tipo: 'verificacion' });
    expect(api(422, 'contrasena.comun')).toEqual({
      tipo: 'datos',
      campo: 'contrasena',
      mensaje: 'Mensaje',
    });
    expect(api(422, 'nombre.invalido')).toEqual({
      tipo: 'datos',
      campo: 'nombre',
      mensaje: 'Mensaje',
    });
    expect(api(409, 'invitacion.ya_miembro')).toEqual({ tipo: 'aviso', mensaje: 'Mensaje' });
    expect(api(429)).toEqual({ tipo: 'aviso', mensaje: 'Mensaje' });
    expect(respuesta(429, undefined)).toMatchObject({ tipo: 'aviso' });
    expect(respuesta(500, undefined)).toEqual({ tipo: 'inesperado' });
    expect(api(400, 'otro')).toEqual({ tipo: 'inesperado' });
  });
});
