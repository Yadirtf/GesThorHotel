import { describe, expect, it } from 'vitest';
import type { PedidoDeReserva } from '../../../src/modulos/reservas/aplicacion/crear-reserva';
import { aRespuestaReserva } from '../../../src/modulos/reservas/presentacion/esquemas-reservas';
import { plan } from '../tarifas/tarifas-en-memoria';
import { ANA, ANDINOS, quien, sedeEnMemoria, uuid } from './reservas-en-memoria';

/** Cotizar y vender con la tarifa de convenio de la empresa por la que viene (#92). */
const DESAYUNO = plan(501, { nombre: 'Con desayuno' });
const menos = { suplemento: null, descuento: 10, convenio: true };
const CORPORATIVA = plan(502, { nombre: 'Corporativa', ...menos });
const DE_OTRA = plan(503, { nombre: 'Agencias', ...menos });
const FECHAS = { entrada: '2027-01-10', salida: '2027-01-12' };

const armar = () => {
  const sede = sedeEnMemoria();
  sede.tarifas.planes.push(DESAYUNO, CORPORATIVA, DE_OTRA);
  sede.convenios.set(ANDINOS, CORPORATIVA.planId);
  const ofrecidos = async (companiaId: string | null) => {
    const r = await sede.cotizar.ejecutar(quien, { fechas: FECHAS, personas: 2, companiaId });
    if (!r.ok) throw new Error(r.error.codigo);
    return r.valor.planes.map((p) => p.nombre);
  };
  const vender = async (cambios: Partial<PedidoDeReserva> = {}) => {
    const r = await sede.crear.ejecutar(quien, {
      ...{ reservaId: uuid(701), tipoId: uuid(1), ...FECHAS, personas: 2, huespedId: null },
      ...{ planId: CORPORATIVA.planId, companiaId: ANDINOS, habitacionId: null },
      totalVisto: '324000.00',
      ...cambios,
    });
    return r.ok ? r.valor.total.aTexto() : r.error.codigo;
  };
  return { sede, ofrecidos, vender };
};

describe('la tarifa de convenio al reservar', () => {
  it('solo se le ofrece a su empresa, junto con las de todos', async () => {
    const { ofrecidos } = armar();
    expect(await ofrecidos(null)).toEqual(['Con desayuno']);
    expect(await ofrecidos(uuid(499))).toEqual(['Con desayuno']);
    expect(await ofrecidos(ANDINOS)).toEqual(['Con desayuno', 'Corporativa']);
  });

  it('se vende con ella solo a su empresa', async () => {
    const { vender } = armar();
    expect(await vender({ companiaId: null })).toBe('reserva.plan_no_disponible');
    expect(await vender({ planId: DE_OTRA.planId })).toBe('reserva.plan_no_disponible');
    expect(await vender()).toBe('324000.00');
  });

  it('si archivaron la empresa lo dice, y no que falta el plan', async () => {
    const { sede, ofrecidos, vender } = armar();
    sede.companias[0]!.archivada = true;
    expect(await ofrecidos(ANDINOS)).toEqual(['Con desayuno']);
    expect(await vender()).toBe('reserva.compania_no_disponible');
  });

  it('el nombre del convenio no se dice si no se puede decir la empresa', async () => {
    const { sede, vender } = armar();
    await vender({ huespedId: ANA });
    const vista = async () => {
      return (await sede.ultimas.ejecutar(quien, null)).reservas[0]!;
    };
    const conocida = await vista();
    expect(aRespuestaReserva(conocida, false).plan?.nombre).toBe('Corporativa');
    const conPin = aRespuestaReserva(conocida, true);
    expect(conPin).toMatchObject({ compania: null, plan: { nombre: 'Tarifa acordada' } });
    sede.autorizado.cubreCompania = false;
    expect(aRespuestaReserva(await vista(), false)).toMatchObject({
      compania: null,
      plan: { nombre: 'Tarifa acordada' },
    });
  });

  it('una reserva ya vendida conserva su plan aunque la empresa cambie de convenio', async () => {
    const { sede } = armar();
    sede.convenios.clear();
    const { planes } = await sede.precios.cotizar(
      { ...quien.acceso, ...quien } as never,
      [{ tipoId: uuid(1), personas: 2, capacidad: 2, ...FECHAS } as never],
      { planId: CORPORATIVA.planId },
    );
    expect(planes.map((p) => p.nombre)).toEqual(['Con desayuno', 'Corporativa']);
  });
});
