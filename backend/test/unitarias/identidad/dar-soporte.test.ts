import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AutenticarAcceso } from '../../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { DarSoporte } from '../../../src/modulos/identidad/aplicacion/dar-soporte';
import type {
  RepositorioSoportes,
  SoporteAbierto,
} from '../../../src/modulos/identidad/aplicacion/puertos/soportes';
import { duena } from './gestion-armada';
import { CONTRASENA } from './sesiones-en-memoria';

const HOTEL = '99999999-9999-4999-8999-999999999999';
const ACCESO = '88888888-8888-4888-8888-888888888888';
const VISITA = { hotelId: HOTEL, motivo: 'La caja no cuadra' };

async function armar() {
  const { d, ctx, conApp, armado } = await duena();
  const { firmador } = armado.dependencias;
  const abierto: SoporteAbierto = {
    accesoId: ACCESO,
    hotel: 'Hotel Mirado SAS',
    venceEn: new Date(d.reloj.ahora().getTime() + 30 * 60_000),
  };
  const abrir = vi.fn<RepositorioSoportes['abrir']>().mockResolvedValue(abierto);
  const cerrar = vi.fn<RepositorioSoportes['cerrar']>().mockResolvedValue(true);
  const enCurso = vi.fn<RepositorioSoportes['enCurso']>().mockResolvedValue(true);
  const alVencer = vi.fn();
  const soportes = { abrir, cerrar, enCurso };
  const dar = (cual: typeof firmador = firmador) =>
    new DarSoporte({ ...d, firmador: cual, soportes, agenda: { alVencer } });
  const autenticar = new AutenticarAcceso(firmador, armado.dependencias.sesiones, soportes);
  return {
    ctx,
    conApp,
    abierto,
    abrir,
    cerrar,
    enCurso,
    alVencer,
    dar,
    autenticar,
    reloj: armado.reloj,
  };
}

describe('entrar a dar soporte', () => {
  let a: Awaited<ReturnType<typeof armar>>;
  beforeEach(async () => {
    a = await armar();
  });

  it('da un token de ese hotel que vence con el acceso y programa anotar su fin', async () => {
    const r = await a.dar().entrar(a.ctx, VISITA, a.conApp());
    if (!r.ok) throw new Error(r.error.codigo);
    expect(r.valor).toMatchObject({ hotel: 'Hotel Mirado SAS', accesoId: ACCESO });
    expect(r.valor.acceso.venceEn).toEqual(a.abierto.venceEn);
    expect(a.alVencer).toHaveBeenCalledWith(a.abierto.venceEn);
    expect(await a.autenticar.ejecutar(r.valor.acceso.token)).toEqual({
      cuentaId: a.ctx.cuentaId,
      empresaId: HOTEL,
      sesionId: ACCESO,
      metodo: 'soporte',
      dispositivo: null,
      sedeDispositivo: null,
    });
    a.enCurso.mockResolvedValue(false);
    expect(await a.autenticar.ejecutar(r.valor.acceso.token)).toBeNull();
  });

  it('sin la contraseña o el código no llega a la base, y sin motivo ni siquiera los revisa', async () => {
    const mala = { ...a.conApp(), contrasena: `${CONTRASENA}x` };
    expect(await a.dar().entrar(a.ctx, VISITA, mala)).toMatchObject({
      error: { codigo: 'cuenta.reautenticacion_invalida' },
    });
    expect(await a.dar().entrar(a.ctx, { ...VISITA, motivo: 'x' }, a.conApp())).toMatchObject({
      error: { codigo: 'soporte.motivo_invalido' },
    });
    expect(a.abrir).not.toHaveBeenCalled();
  });

  it.each([
    ['hotel', 'consola.hotel_inexistente'],
    ['sin-permiso', 'consola.solo_operador'],
    ['motivo', 'soporte.motivo_invalido'],
    ['reautenticacion', 'cuenta.reautenticacion_invalida'],
  ] as const)('si la base responde %s, no hay token', async (respuesta, codigo) => {
    a.abrir.mockResolvedValue(respuesta);
    expect(await a.dar().entrar(a.ctx, VISITA, a.conApp())).toMatchObject({ error: { codigo } });
    expect(a.alVencer).not.toHaveBeenCalled();
  });

  it('sin llave de firma no se abre nada', async () => {
    expect(await a.dar(null).entrar(a.ctx, VISITA, a.conApp())).toMatchObject({
      error: { codigo: 'cuenta.no_configurada' },
    });
    expect(a.abrir).not.toHaveBeenCalled();
  });

  it('salir no falla si no había ninguno, y dice si ya no es operador', async () => {
    expect((await a.dar().salir(a.ctx, ACCESO)).ok).toBe(true);
    expect(a.cerrar).toHaveBeenCalledWith(a.ctx, ACCESO);
    a.cerrar.mockResolvedValue(false);
    expect(await a.dar().salir(a.ctx, null)).toMatchObject({
      error: { codigo: 'consola.solo_operador' },
    });
  });
});
