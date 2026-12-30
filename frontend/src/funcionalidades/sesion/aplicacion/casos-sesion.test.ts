import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import type { Pestanas } from './puertos/pestanas';
import type { ServicioSesion } from './puertos/servicio-sesion';
import { crearCasosSesion } from './casos-sesion';

const VENCE = new Date('2026-12-15T12:10:00Z');
const PERFIL = {
  nombre: 'Ana',
  correo: 'ana@hotel.co',
  empresaId: 'e1',
  dispositivo: null,
  conPin: false,
  operador: false,
};

function servicio(cambios: Partial<ServicioSesion> = {}): ServicioSesion {
  return {
    entrar: vi
      .fn<ServicioSesion['entrar']>()
      .mockResolvedValue(exito({ tipo: 'abierta', venceEn: VENCE })),
    personas: vi.fn<ServicioSesion['personas']>().mockResolvedValue(exito(null)),
    entrarConPin: vi.fn<ServicioSesion['entrarConPin']>().mockResolvedValue(exito(VENCE)),
    verificarCodigo: vi
      .fn<ServicioSesion['verificarCodigo']>()
      .mockResolvedValue(exito({ venceEn: VENCE, codigosRestantes: 9 })),
    activarSegundoFactor: vi
      .fn<ServicioSesion['activarSegundoFactor']>()
      .mockResolvedValue(exito({ venceEn: VENCE, codigosRecuperacion: ['AAAA-BBBB-CCCC-DDDD'] })),
    renovar: vi.fn<ServicioSesion['renovar']>().mockResolvedValue(exito(VENCE)),
    confirmar: vi.fn<ServicioSesion['confirmar']>(),
    perfil: vi.fn<ServicioSesion['perfil']>().mockResolvedValue(exito(PERFIL)),
    cerrar: vi.fn<ServicioSesion['cerrar']>().mockResolvedValue(exito(undefined)),
    olvidar: vi.fn<ServicioSesion['olvidar']>(),
    ...cambios,
  };
}
function pestanas(cambios: Partial<Pestanas> = {}): Pestanas {
  return {
    ultimoUso: () => null,
    anotarUso: vi.fn<Pestanas['anotarUso']>(),
    avisarCierre: vi.fn<Pestanas['avisarCierre']>(),
    alCerrarOtra: () => () => undefined,
    cierrePendiente: () => false,
    fijarCierrePendiente: vi.fn<Pestanas['fijarCierrePendiente']>(),
    ...cambios,
  };
}
const sinEspera: (ms: number) => Promise<void> = () => Promise.resolve();

describe('crearCasosSesion', () => {
  it('entrar trae el perfil junto con el vencimiento', async () => {
    const casos = crearCasosSesion(servicio(), pestanas(), sinEspera);
    await expect(casos.entrar({ identificador: 'ana@hotel.co', contrasena: 'x' })).resolves.toEqual(
      exito({ tipo: 'abierta', sesion: { perfil: PERFIL, venceEn: VENCE } }),
    );
  });

  it('si la cuenta debe dar el código, pasa el desafío sin pedir el perfil (#62)', async () => {
    const paso = { tipo: 'codigo', desafio: 'd' } as const;
    const s = servicio({ entrar: vi.fn().mockResolvedValue(exito(paso)) });
    const casos = crearCasosSesion(s, pestanas(), sinEspera);
    await expect(casos.entrar({ identificador: 'a@b.co', contrasena: 'x' })).resolves.toEqual(
      exito(paso),
    );
    expect(s.perfil).not.toHaveBeenCalled();
  });

  it('el código y la activación traen el perfil y lo que dijo la API (#62)', async () => {
    const casos = crearCasosSesion(servicio(), pestanas(), sinEspera);
    await expect(casos.verificarCodigo('d', { tipo: 'app', codigo: '123456' })).resolves.toEqual(
      exito({ perfil: PERFIL, venceEn: VENCE, codigosRestantes: 9 }),
    );
    await expect(casos.activarSegundoFactor('d', '123456')).resolves.toEqual(
      exito({ perfil: PERFIL, venceEn: VENCE, codigosRecuperacion: ['AAAA-BBBB-CCCC-DDDD'] }),
    );
  });

  it('al entrar avisa a las demás pestañas; al recuperar la sesión, no (#66)', async () => {
    const avisos = pestanas();
    const casos = crearCasosSesion(servicio(), avisos);
    await casos.recuperar();
    expect(avisos.avisarCierre).not.toHaveBeenCalled();
    await casos.entrarConPin('m1', '482915');
    expect(avisos.avisarCierre).toHaveBeenCalledOnce();
  });

  it('si no entra, no pide el perfil', async () => {
    const s = servicio({ entrar: vi.fn().mockResolvedValue(fallo({ tipo: 'credenciales' })) });
    const casos = crearCasosSesion(s, pestanas(), sinEspera);
    await expect(casos.entrar({ identificador: 'a@b.co', contrasena: 'x' })).resolves.toEqual(
      fallo({ tipo: 'credenciales' }),
    );
    expect(s.perfil).not.toHaveBeenCalled();
  });

  it('al renovar sola confirma que el token llegó, y solo si llegó (ADR-0040)', async () => {
    const bien = servicio();
    await crearCasosSesion(bien, pestanas(), sinEspera).renovar();
    expect(bien.confirmar).toHaveBeenCalledOnce();
    const mal = servicio({
      renovar: vi.fn().mockResolvedValue(fallo({ tipo: 'sin-conexion' })),
    });
    await crearCasosSesion(mal, pestanas(), sinEspera).renovar();
    expect(mal.confirmar).not.toHaveBeenCalled();
  });

  it('si otra pestaña acaba de renovar, espera y reintenta una sola vez', async () => {
    const renovar = vi
      .fn<ServicioSesion['renovar']>()
      .mockResolvedValueOnce(fallo({ tipo: 'reintentar' }))
      .mockResolvedValueOnce(exito(VENCE));
    const esperar = vi.fn(sinEspera);
    const casos = crearCasosSesion(servicio({ renovar }), pestanas(), esperar);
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
    const r = await crearCasosSesion(servicio({ renovar }), pestanas(), esperar).renovar();
    expect(r).toEqual(fallo({ tipo: 'terminada' }));
    expect(esperar.mock.calls.map(([ms]) => ms)).toEqual([400, 31_000]);
  });

  it('una sesión terminada no se reintenta, y un perfil que falla se informa', async () => {
    const renovar = vi.fn().mockResolvedValue(fallo({ tipo: 'terminada' }));
    await expect(
      crearCasosSesion(servicio({ renovar }), pestanas(), sinEspera).renovar(),
    ).resolves.toEqual(fallo({ tipo: 'terminada' }));
    expect(renovar).toHaveBeenCalledOnce();
    const perfil = vi.fn().mockResolvedValue(fallo({ tipo: 'sin-conexion' }));
    await expect(
      crearCasosSesion(servicio({ perfil }), pestanas(), sinEspera).recuperar(),
    ).resolves.toEqual(fallo({ tipo: 'sin-conexion' }));
  });

  it('abandonar olvida ya mismo; si la API no confirma, el cierre queda pendiente (#203)', async () => {
    const cerrar = vi
      .fn<ServicioSesion['cerrar']>()
      .mockResolvedValue(fallo({ tipo: 'sin-conexion' }));
    const s = servicio({ cerrar });
    const p = pestanas();
    crearCasosSesion(s, p).abandonar();
    expect(s.olvidar).toHaveBeenCalledOnce();
    expect(p.avisarCierre).toHaveBeenCalledOnce();
    await Promise.resolve();
    expect(p.fijarCierrePendiente).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('con un cierre pendiente, abrir la app cierra en vez de recuperar', async () => {
    const s = servicio();
    const p = pestanas({ cierrePendiente: () => true });
    await expect(crearCasosSesion(s, p, sinEspera).recuperar()).resolves.toEqual(
      fallo({ tipo: 'terminada' }),
    );
    expect(s.renovar).not.toHaveBeenCalled();
    expect(s.cerrar).toHaveBeenCalledOnce();
    expect(p.fijarCierrePendiente).toHaveBeenLastCalledWith(false);
  });

  it('un dispositivo compartido abandonado no recupera la sesión; uno propio, sí', async () => {
    const p = pestanas({ ultimoUso: () => Date.now() - 20 * 60_000 });
    const perfil = vi.fn().mockResolvedValue(exito({ ...PERFIL, dispositivo: 'Recepción' }));
    const compartido = servicio({ perfil });
    const r = await crearCasosSesion(compartido, p, sinEspera).recuperar();
    expect(r).toEqual(fallo({ tipo: 'terminada' }));
    expect(compartido.cerrar).toHaveBeenCalledOnce();
    expect((await crearCasosSesion(servicio(), p, sinEspera).recuperar()).ok).toBe(true);
  });

  it('salir cierra en el servidor', async () => {
    const s = servicio();
    await crearCasosSesion(s, pestanas()).salir();
    expect(s.cerrar).toHaveBeenCalledOnce();
  });
});
