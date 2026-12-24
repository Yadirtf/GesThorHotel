import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { Permiso } from '../../../src/compartido/dominio/permisos';
import type { MotivoDeDeshacer } from '../../../src/modulos/reservas/dominio/llegada';
import { llegadasEnMemoria } from './llegadas-en-memoria';
import { ANA, quien, uuid } from './reservas-en-memoria';

const con = (...permisos: Permiso[]): Solicitante => ({
  ...quien,
  acceso: { ...quien.acceso, permisos },
});
const recepcion = con('reservas.gestionar');
const supervisa = con('reservas.gestionar', 'reservas.deshacer_llegada');
const ID = uuid(9001);

async function alojado() {
  const sede = llegadasEnMemoria();
  const reservaId = sede.vender(101, '2026-12-22', '2026-12-24', ANA);
  const llegada = { reservaId, huespedId: ANA, yaEstaba: false };
  const llego = async (llegadaId = ID, versionVista = 1) => {
    const r = await sede.registrar.ejecutar(quien, { ...llegada, llegadaId, versionVista });
    return r.ok ? 'ok' : r.error.codigo;
  };
  expect(await llego()).toBe('ok');
  const deshacer = async (
    persona = recepcion,
    llegadaId = ID,
    motivo: MotivoDeDeshacer = 'reserva-equivocada',
  ) => {
    const pedido = { reservaId, llegadaId, motivo };
    const r = await sede.deshacer.ejecutar(persona, pedido);
    return r.ok ? 'ok' : r.error.codigo;
  };
  return { ...sede, reservaId, llego, deshacer, caso: sede.deshacer };
}

/** Un check-in hecho por error (#98). */
describe('deshacer', () => {
  it('vuelve a estar por llegar; repetirlo no hace nada y ese id no se usa otra vez', async () => {
    const sede = await alojado();
    expect(await sede.deshacer()).toBe('ok');
    expect(await sede.deshacer()).toBe('ok');
    expect(sede.eventos.map((e) => e.tipo)).toEqual([
      'reservas.llegada-registrada',
      'reservas.llegada-deshecha',
    ]);
    expect(await sede.llego(ID, 3)).toBe('llegada.deshecha');
    expect(await sede.llego(uuid(9002), 3)).toBe('ok');
    // La nueva no se deshace con el pedido viejo.
    expect(await sede.deshacer()).toBe('llegada.no_registrada');
  });

  it('si al final no se quedó, la habitación queda por limpiar y se dice', async () => {
    const sede = await alojado();
    expect(await sede.deshacer(recepcion, ID, 'no-se-quedo')).toBe('ok');
    expect(sede.eventos.at(-1)).toMatchObject({
      tipo: 'habitaciones.estado-cambiado',
      carga: { habitacionId: uuid(101), numero: '101', anterior: 'limpia', nuevo: 'sucia' },
    });
    expect(await sede.llego(uuid(9002), 3)).toBe('llegada.habitacion_no_lista');
  });

  it('por otro motivo la habitación sigue como estaba', async () => {
    const sede = await alojado();
    expect(await sede.deshacer(recepcion, ID, 'huesped-equivocado')).toBe('ok');
    expect(await sede.llego(uuid(9002), 3)).toBe('ok');
  });

  it('recepción tiene una hora; después, quien supervisa y hasta la salida', async () => {
    const sede = await alojado();
    sede.estado.ahora = '2026-12-22T21:00:01Z';
    expect(await sede.deshacer()).toBe('llegada.plazo_para_deshacer');
    sede.estado.ahora = '2026-12-25T15:00:00Z';
    expect(await sede.deshacer(supervisa)).toBe('reserva.ya_termino');
    sede.estado.ahora = '2026-12-24T15:00:00Z';
    expect(await sede.deshacer(supervisa)).toBe('ok');
  });

  it('una que no existe o nunca llegó', async () => {
    const sede = await alojado();
    expect(await sede.deshacer(recepcion, uuid(9009))).toBe('llegada.no_registrada');
    const nadie = { reservaId: uuid(1), llegadaId: ID, motivo: 'no-se-quedo' as const };
    const r = await sede.caso.ejecutar(recepcion, nadie);
    expect(!r.ok && r.error.codigo).toBe('reserva.no_encontrada');
  });
});

describe('con el huésped adentro', () => {
  it('no se cancela ni se marca que no llegó', async () => {
    const sede = await alojado();
    const { reservaId } = sede;
    const costo = await sede.cancelar.consultar(quien, reservaId);
    expect(costo.ok && costo.valor.opciones).toEqual([]);
    const pedido = { reservaId, motivo: 'hotel' as const, penalidadVista: '0.00' };
    const r = await sede.cancelar.ejecutar(quien, pedido);
    expect(!r.ok && r.error.codigo).toBe('reserva.ya_llego');
  });
});
