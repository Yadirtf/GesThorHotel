import { describe, expect, it } from 'vitest';
import type { Response } from 'express';
import { exito, fallo } from '@gesthor/dominio';
import { erroresGestion } from '../../../src/modulos/identidad/aplicacion/errores-gestion';
import {
  ctxConContrasena,
  exigir,
} from '../../../src/modulos/identidad/presentacion/errores-gestion-http';

const sesion = { cuentaId: 'c', empresaId: 'e', sesionId: 's' };
const enRecepcion = { ...sesion, dispositivo: 'Recepción', sedeDispositivo: 'x' };
const respuesta = () => {
  const cabeceras = new Map<string, string>();
  const r = { setHeader: (k: string, v: string) => cabeceras.set(k, v) } as unknown as Response;
  return { r, cabeceras };
};

describe('respuestas HTTP de gestionar la verificación (#176)', () => {
  it('una sesión de PIN no puede ni intentarlo (403), una con contraseña sí', () => {
    expect(() => ctxConContrasena({ ...enRecepcion, metodo: 'pin' })).toThrow(
      expect.objectContaining({ status: 403 }) as Error,
    );
    expect(ctxConContrasena({ ...enRecepcion, metodo: 'otp' })).toEqual(sesion);
  });

  it('Retry-After solo cuando hay que esperar; nunca 401', () => {
    const bloqueada = respuesta();
    expect(() => exigir(fallo(erroresGestion.bloqueada(90)), bloqueada.r)).toThrow();
    expect(bloqueada.cabeceras.get('Retry-After')).toBe('90');
    const invalida = respuesta();
    expect(() => exigir(fallo(erroresGestion.reautenticacionInvalida()), invalida.r)).toThrow(
      expect.objectContaining({ status: 403 }) as Error,
    );
    expect(invalida.cabeceras.size).toBe(0);
    expect(exigir(exito(7), respuesta().r)).toBe(7);
  });
});
