import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import type { ServicioSesion } from './puertos/servicio-sesion';
import { crearCasosSesion } from './casos-sesion';

const VENCE = new Date('2026-12-15T12:10:00Z');
const PERFIL = { nombre: 'Ana', correo: 'ana@hotel.co', empresaId: 'e1' };

function servicio(cambios: Partial<ServicioSesion> = {}): ServicioSesion {
  return {
    entrar: vi
      .fn<ServicioSesion['entrar']>()
      .mockResolvedValue(exito({ tipo: 'abierta', venceEn: VENCE })),
    verificarCodigo: vi
      .fn<ServicioSesion['verificarCodigo']>()
      .mockResolvedValue(exito({ venceEn: VENCE, codigosRestantes: 9 })),
    activarSegundoFactor: vi
      .fn<ServicioSesion['activarSegundoFactor']>()
      .mockResolvedValue(exito({ venceEn: VENCE, codigosRecuperacion: ['AAAA-BBBB-CCCC-DDDD'] })),
    renovar: vi.fn<ServicioSesion['renovar']>().mockResolvedValue(exito(VENCE)),
    perfil: vi.fn<ServicioSesion['perfil']>().mockResolvedValue(exito(PERFIL)),
    cerrar: vi.fn<ServicioSesion['cerrar']>().mockResolvedValue(exito(undefined)),
    ...cambios,
  };
}
const sinEspera: (ms: number) => Promise<void> = () => Promise.resolve();

describe('crearCasosSesion', () => {
  it('entrar trae el perfil junto con el vencimiento', async () => {
    const casos = crearCasosSesion(servicio(), sinEspera);
    await expect(casos.entrar({ identificador: 'ana@hotel.co', contrasena: 'x' })).resolves.toEqual(
      exito({ tipo: 'abierta', sesion: { perfil: PERFIL, venceEn: VENCE } }),
    );
  });

  it('si la cuenta debe dar el código, pasa el desafío sin pedir el perfil (#62)', async () => {
    const paso = { tipo: 'codigo', desafio: 'd' } as const;
    const s = servicio({ entrar: vi.fn().mockResolvedValue(exito(paso)) });
    const casos = crearCasosSesion(s, sinEspera);
    await expect(casos.entrar({ identificador: 'a@b.co', contrasena: 'x' })).resolves.toEqual(
      exito(paso),
    );
    expect(s.perfil).not.toHaveBeenCalled();
  });

  it('el código y la activación traen el perfil y lo que dijo la API (#62)', async () => {
    const casos = crearCasosSesion(servicio(), sinEspera);
    await expect(casos.verificarCodigo('d', { tipo: 'app', codigo: '123456' })).resolves.toEqual(
      exito({ perfil: PERFIL, venceEn: VENCE, codigosRestantes: 9 }),
    );
    await expect(casos.activarSegundoFactor('d', '123456')).resolves.toEqual(
      exito({ perfil: PERFIL, venceEn: VENCE, codigosRecuperacion: ['AAAA-BBBB-CCCC-DDDD'] }),
    );
  });

  it('si no entra, no pide el perfil', async () => {
    const s = servicio({ entrar: vi.fn().mockResolvedValue(fallo({ tipo: 'credenciales' })) });
    const casos = crearCasosSesion(s, sinEspera);
    await expect(casos.entrar({ identificador: 'a@b.co', contrasena: 'x' })).resolves.toEqual(
      fallo({ tipo: 'credenciales' }),
    );
    expect(s.perfil).not.toHaveBeenCalled();
  });

  it('si otra pestaña acaba de renovar, espera y reintenta una sola vez', async () => {
    const renovar = vi
      .fn<ServicioSesion['renovar']>()
      .mockResolvedValueOnce(fallo({ tipo: 'reintentar' }))
      .mockResolvedValueOnce(exito(VENCE));
    const esperar = vi.fn(sinEspera);
    const casos = crearCasosSesion(servicio({ renovar }), esperar);
    await expect(casos.recuperar()).resolves.toEqual(exito({ perfil: PERFIL, venceEn: VENCE }));
    expect(esperar).toHaveBeenCalledOnce();
    expect(renovar).toHaveBeenCalledTimes(2);
  });

  it('si la cookie sigue vieja tras reintentar, espera a que pase la gracia para que el servidor vea el reuso', async () => {
    const renovar = vi
      .fn<ServicioSesion['renovar']>()
      .mockResolvedValueOnce(fallo({ tipo: 'reintentar' }))
      .mockResolvedValueOnce(fallo({ tipo: 'reintentar' }))
      .mockResolvedValueOnce(fallo({ tipo: 'terminada' }));
    const esperar = vi.fn(sinEspera);
    const r = await crearCasosSesion(servicio({ renovar }), esperar).renovar();
    expect(r).toEqual(fallo({ tipo: 'terminada' }));
    expect(esperar.mock.calls.map(([ms]) => ms)).toEqual([400, 31_000]);
  });

  it('una sesión terminada no se reintenta, y un perfil que falla se informa', async () => {
    const renovar = vi.fn().mockResolvedValue(fallo({ tipo: 'terminada' }));
    await expect(crearCasosSesion(servicio({ renovar }), sinEspera).renovar()).resolves.toEqual(
      fallo({ tipo: 'terminada' }),
    );
    expect(renovar).toHaveBeenCalledOnce();
    const perfil = vi.fn().mockResolvedValue(fallo({ tipo: 'sin-conexion' }));
    await expect(crearCasosSesion(servicio({ perfil }), sinEspera).recuperar()).resolves.toEqual(
      fallo({ tipo: 'sin-conexion' }),
    );
  });

  it('salir cierra en el servidor', async () => {
    const s = servicio();
    await crearCasosSesion(s).salir();
    expect(s.cerrar).toHaveBeenCalledOnce();
  });
});
