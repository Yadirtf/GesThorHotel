import { describe, expect, it } from 'vitest';
import type { PedidoDeAgregar } from '../../../src/modulos/reservas/aplicacion/vender-grupo';
import { gruposEnMemoria } from './grupos-en-memoria';
import { ANA, quien, RETIRADO, uuid } from './reservas-en-memoria';

/** Hoy es 2026-12-22. Dos Dobles apartadas del 10 al 12 de enero, hasta el 3; cada una vale $ 360.000. */
const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);
const una = (n: number) => ({ reservaId: uuid(800 + n), tipoId: uuid(1), personas: 2 });

async function armar() {
  const m = gruposEnMemoria();
  const fechas = { entrada: '2027-01-10', salida: '2027-01-12' };
  const apartado = await m.apartar.ejecutar(quien, {
    ...{
      bloqueoId: uuid(900),
      grupoId: uuid(700),
      responsable: { responsableId: ANA, companiaId: null },
      ...fechas,
    },
    ...{ hasta: '2027-01-03', habitaciones: [{ tipoId: uuid(1), cuantas: 2 }] },
  });
  expect(apartado.ok).toBe(true);
  return {
    ...m,
    confirmar: async (cuantas: number, cambios: Partial<PedidoDeAgregar> = {}) =>
      codigo(
        await m.vender.agregar(quien, {
          ...{ grupoId: uuid(700), bloqueoId: uuid(900), planId: null, ...fechas },
          habitaciones: Array.from({ length: cuantas }, (_, i) => una(i + 1)),
          totalVisto: `${360000 * cuantas}.00`,
          ...cambios,
        }),
      ),
    ver: async () => {
      const r = await m.consultar.uno(quien, uuid(700), false);
      if (!r.ok) throw new Error(r.error.codigo);
      return { reservas: r.valor.reservas.length, apartadas: r.valor.apartadas };
    },
  };
}

describe('confirmar lo apartado', () => {
  it('se venden justo las que estaban apartadas, aunque ya no quede ninguna libre', async () => {
    const m = await armar();
    const guardadas = m.bloqueos[0]!.habitaciones.map((h) => h.habitacionId);
    expect(await m.confirmar(2)).toBe('ok');
    const vendidas = m.eventos.slice(-2).map(({ tipo, carga }) => ({ tipo, ...(carga as object) }));
    expect(vendidas).toMatchObject(
      guardadas.map((habitacionId) => ({
        ...{ tipo: 'reservas.reserva-creada', habitacionId },
        ...{ grupoId: uuid(700), bloqueoId: uuid(900), huespedId: null },
      })),
    );
    expect(await m.ver()).toEqual({ reservas: 2, apartadas: [] });
  });

  it('si confirman menos, las demás siguen apartadas hasta su fecha', async () => {
    const m = await armar();
    expect(await m.confirmar(1)).toBe('ok');
    expect(await m.ver()).toMatchObject({
      ...{ reservas: 1 },
      apartadas: [{ hasta: '2027-01-03', habitaciones: [{ tipoId: uuid(1), cuantas: 1 }] }],
    });
    // El mismo envío otra vez no toma la que falta.
    expect(await m.confirmar(1)).toBe('ok');
    expect(await m.ver()).toMatchObject({ reservas: 1, apartadas: [{}] });
    // De lo que queda no salen dos, aunque alguna esté libre en la sede.
    const dos = { habitaciones: [una(3), una(4)] };
    expect(await m.confirmar(2, dos)).toBe('grupo.sin_cupo');
    expect(await m.confirmar(1, { habitaciones: [una(3)] })).toBe('ok');
    expect(await m.ver()).toEqual({ reservas: 2, apartadas: [] });
    // Liberar después no suelta lo vendido ni deja otro hecho.
    const hechos = m.eventos.length;
    expect((await m.cambiarApartadas.liberar(quien, uuid(900))).ok).toBe(true);
    expect(m.eventos).toHaveLength(hechos);
  });

  it('al liberar lo que quedó se cuentan solo esas', async () => {
    const m = await armar();
    await m.confirmar(1);
    await m.cambiarApartadas.liberar(quien, uuid(900));
    expect(m.eventos.at(-1)).toMatchObject({
      ...{ tipo: 'reservas.apartadas-liberadas', carga: { habitaciones: 1 } },
    });
  });

  it('una estancia mínima puesta después no lo impide', async () => {
    const m = await armar();
    m.tarifas.temporadas.push({
      ...{ temporadaId: uuid(5), nombre: 'Alta', precios: [], estanciaMinima: 5 },
      ...{ desde: '2027-01-01', hasta: '2027-01-20' },
    } as never);
    expect(await m.confirmar(2)).toBe('ok');
    const libre = { bloqueoId: undefined, habitaciones: [una(5)] };
    expect(await m.confirmar(1, libre)).toBe('reserva.estancia_minima');
  });

  it('vencidas o liberadas ya no se confirman: hay que ver si quedan', async () => {
    const vencida = await armar();
    vencida.estado.ahora = '2027-01-04T05:00:00Z';
    expect(await vencida.confirmar(2)).toBe('bloqueo.ya_liberado');
    const libre = await armar();
    await libre.cambiarApartadas.liberar(quien, uuid(900));
    expect(await libre.confirmar(2)).toBe('bloqueo.ya_liberado');
  });

  it('con otras noches, otro grupo u otro precio no se confirma nada', async () => {
    const m = await armar();
    expect(await m.confirmar(1, { bloqueoId: uuid(999) })).toBe('bloqueo.no_encontrado');
    const corta = { salida: '2027-01-11', totalVisto: '180000.00' };
    expect(await m.confirmar(1, corta)).toBe('bloqueo.no_encontrado');
    expect(await m.confirmar(1, { totalVisto: '1.00' })).toBe('reserva.precio_cambio');
    m.grupos.push({ grupoId: uuid(701), numero: 2, responsableId: null, companiaId: null });
    expect(await m.confirmar(1, { grupoId: uuid(701) })).toBe('bloqueo.no_encontrado');
    m.grupos[0] = { ...m.grupos[0]!, responsableId: RETIRADO };
    expect(await m.confirmar(1)).toBe('reserva.huesped_no_disponible');
    expect(await m.ver()).toMatchObject({ reservas: 0, apartadas: [{}] });
  });

  it('el último día todavía se confirman', async () => {
    const aTiempo = await armar();
    aTiempo.estado.ahora = '2027-01-04T04:59:00Z';
    expect(await aTiempo.confirmar(2)).toBe('ok');
  });

  it('salen por número, y la que está fuera de servicio de última', async () => {
    const m = await armar();
    const [primera] = m.bloqueos[0]!.habitaciones.map((h) => h.habitacionId);
    m.cerradas.push(primera!);
    expect(await m.confirmar(1)).toBe('ok');
    const { carga } = m.eventos.at(-1) as { carga: { habitacionId: string } };
    expect(carga.habitacionId).not.toBe(primera);
  });
});
