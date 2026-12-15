import { describe, expect, it, vi } from 'vitest';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';
import { exito, fallo } from '@gesthor/dominio';

import { RUTA_REGISTRO } from './esquemas-registro';
import { crearServicioRegistroHttp, traducirError } from './servicio-registro-http';

const SOLICITUD = {
  empresa: { nit: '800197268', razonSocial: 'Hotel Prueba S.A.S.' },
  sede: { nombre: 'Hotel Prueba', ciudad: 'Medellín', habitaciones: 12 },
  dueno: { nombre: 'Ana Gómez', correo: 'ana@hotel.co', contrasena: 'una frase larga' },
};
const respuesta = (estado: number, cuerpo: unknown): ErrorHttp => ({
  tipo: 'respuesta',
  estado,
  cuerpo,
});

describe('crearServicioRegistroHttp', () => {
  it('hace POST a la ruta del contrato con la solicitud', async () => {
    const enviar = vi.fn().mockResolvedValue(exito({ empresaId: 'e', sedeId: 's' }));
    const cliente = { obtener: vi.fn(), enviar } as unknown as ClienteHttp;
    await expect(crearServicioRegistroHttp(cliente).registrar(SOLICITUD, null)).resolves.toEqual(
      exito(undefined),
    );
    expect(enviar).toHaveBeenCalledWith(RUTA_REGISTRO, SOLICITUD, expect.anything());
  });

  it('con el reto resuelto envía su token en verificacionHumana', async () => {
    const enviar = vi.fn().mockResolvedValue(exito({ empresaId: 'e', sedeId: 's' }));
    const cliente = { obtener: vi.fn(), enviar } as unknown as ClienteHttp;
    await crearServicioRegistroHttp(cliente).registrar(SOLICITUD, 'token-1');
    expect(enviar).toHaveBeenCalledWith(
      RUTA_REGISTRO,
      { ...SOLICITUD, verificacionHumana: 'token-1' },
      expect.anything(),
    );
  });

  it('traduce el fallo del cliente HTTP', async () => {
    const enviar = vi.fn().mockResolvedValue(fallo({ tipo: 'red' }));
    const cliente = { obtener: vi.fn(), enviar } as unknown as ClienteHttp;
    await expect(crearServicioRegistroHttp(cliente).registrar(SOLICITUD, null)).resolves.toEqual(
      fallo({ tipo: 'sin-conexion' }),
    );
  });
});

describe('traducirError', () => {
  it('marca el campo que la API señala en un 409', () => {
    const cuerpo = {
      estado: 409,
      mensaje: 'Ya existe',
      codigo: 'registro.nit_registrado',
      campos: { 'empresa.nit': 'Ese NIT ya está registrado' },
    };
    expect(traducirError(respuesta(409, cuerpo))).toEqual({
      tipo: 'campos',
      campos: { 'empresa.nit': 'Ese NIT ya está registrado' },
    });
  });

  it('descarta campos que el formulario no conoce y acota el largo del mensaje', () => {
    const cuerpo = {
      estado: 400,
      mensaje: 'x',
      campos: { 'otro.campo': 'no', 'sede.ciudad': 'c'.repeat(500) },
    };
    const traducido = traducirError(respuesta(400, cuerpo));
    expect(traducido.tipo).toBe('campos');
    if (traducido.tipo === 'campos') {
      expect(Object.keys(traducido.campos)).toEqual(['sede.ciudad']);
      expect(traducido.campos['sede.ciudad']).toHaveLength(300);
    }
  });

  it.each([
    [respuesta(403, { estado: 403, mensaje: 'x', codigo: 'registro.cerrado' }), 'cerrado'],
    [respuesta(429, undefined), 'demasiados-intentos'],
    [respuesta(400, { estado: 400, mensaje: 'x', campos: { ajeno: 'y' } }), 'inesperado'],
    [respuesta(500, 'no es json de error'), 'inesperado'],
    [{ tipo: 'tiempo-agotado', tiempoLimiteMs: 10 } as const, 'sin-conexion'],
    [{ tipo: 'formato' } as const, 'inesperado'],
  ])('%o → %s', (error, tipo) => {
    expect(traducirError(error).tipo).toBe(tipo);
  });

  it('reconoce el reto fallido y la instancia saturada', () => {
    const cuerpo = {
      estado: 400,
      mensaje: 'No pudimos confirmar',
      codigo: 'registro.verificacion_fallida',
      campos: { verificacionHumana: 'No pudimos confirmar' },
    };
    expect(traducirError(respuesta(400, cuerpo))).toEqual({ tipo: 'verificacion' });
    expect(traducirError(respuesta(503, { estado: 503, mensaje: 'x' }))).toEqual({
      tipo: 'saturado',
    });
  });
});
