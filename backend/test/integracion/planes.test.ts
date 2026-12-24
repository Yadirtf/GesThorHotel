import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ConsultarTarifas } from '../../src/modulos/tarifas/aplicacion/consultar-tarifas';
import { GestionarPlanes } from '../../src/modulos/tarifas/aplicacion/gestionar-planes';
import { RepositorioTarifasPg } from '../../src/modulos/tarifas/infraestructura/repositorio-tarifas-pg';
import { codigo, s } from './apoyo-habitaciones';
import {
  cancelar,
  cotizacion,
  crear,
  dia,
  ejecutor,
  hotel,
  pedido,
  tipoCon,
  ultimas,
} from './apoyo-reservas';

/** Planes sobre la base real (#79): columnas, permisos, nombres únicos y la venta con su plan. */
const reloj = { ahora: () => new Date() };
const repositorio = new RepositorioTarifasPg(ejecutor);
const planes = new GestionarPlanes(repositorio, reloj);
const consultar = new ConsultarTarifas(repositorio, reloj);
const nuevo = (cambios = {}) => ({
  planId: randomUUID() as string,
  nombre: `Plan ${randomUUID().slice(0, 8)}`,
  suplemento: '20000' as string | null,
  descuento: 10 as number | null,
  noReembolsable: false,
  convenio: false,
  ...cambios,
});
const activos = async (quien: Solicitante) => (await consultar.ejecutar(quien)).planes;
const archivar = (id: string) => planes.archivar(hotel.centro, id).then(codigo);

describe('planes en PostgreSQL', () => {
  it('se crea, se ajusta y se archiva, solo en su sede', async () => {
    const p = nuevo();
    expect(codigo(await planes.crear(hotel.centro, p))).toBe('ok');
    expect(codigo(await planes.crear(hotel.centro, p))).toBe('ok');
    expect(await activos(hotel.playa)).toEqual([]);
    expect(codigo(await planes.ajustar(hotel.playa, p.planId, { descuento: 5 }))).toBe(
      'plan.no_encontrado',
    );
    expect(codigo(await planes.archivar(hotel.playa, p.planId))).toBe('plan.no_encontrado');
    expect(codigo(await planes.ajustar(hotel.centro, p.planId, { suplemento: null }))).toBe('ok');
    const [leido] = await activos(hotel.centro);
    expect(leido).toEqual({ ...p, suplemento: null });
    expect(await archivar(p.planId)).toBe('ok');
    expect(await archivar(p.planId)).toBe('ok');
    expect(await activos(hotel.centro)).toEqual([]);
    // Ya no está entre los activos: lo que choca es la base.
    expect(codigo(await planes.crear(hotel.centro, p))).toBe('plan.id_en_uso');
    const otro = nuevo({ nombre: p.nombre });
    expect(codigo(await planes.crear(hotel.centro, otro))).toBe('ok');
    expect(await archivar(otro.planId)).toBe('ok');
  });

  it('la base respalda los límites y no deja revivir ni renombrar', async () => {
    const p = nuevo();
    expect(codigo(await planes.crear(hotel.centro, p))).toBe('ok');
    for (const [cambio, regla] of [
      ['suplemento = 999', 'planes_suplemento'],
      ['suplemento = 1000001', 'planes_suplemento'],
      ['suplemento = 1000.5', 'planes_suplemento'],
      ['descuento = 51', 'planes_descuento'],
      ['suplemento = NULL, descuento = NULL', 'planes_cambia_algo'],
      ["nombre = 'x'", 'planes_nombre'],
    ]) {
      await expect(
        s.admin.pool.query(`UPDATE planes SET ${cambio} WHERE id = $1`, [p.planId]),
        cambio,
      ).rejects.toMatchObject({ constraint: regla });
    }
    const comoApp = (consulta: string) =>
      ejecutor.ejecutar(
        contextoDe(hotel.centro),
        async (tx) => (await tx.execute(consulta)).rowCount,
      );
    await expect(comoApp(`UPDATE planes SET nombre = 'Otro'`)).rejects.toMatchObject({
      cause: { code: '42501' },
    });
    await expect(comoApp(`DELETE FROM planes`)).rejects.toMatchObject({ cause: { code: '42501' } });
    expect(await archivar(p.planId)).toBe('ok');
    const revivido = await comoApp(`UPDATE planes SET archivado = false WHERE id = '${p.planId}'`);
    expect(revivido).toBe(0);
  });

  it('vende con el precio del plan; lo vendido no cambia y lo no reembolsable cuesta', async () => {
    const { tipoId } = await tipoCon(2);
    const p = nuevo({ noReembolsable: true });
    expect(codigo(await planes.crear(hotel.centro, p))).toBe('ok');
    const cotizada = await cotizacion(2, 4);
    const total = cotizada.tipos.find((t) => t.tipoId === tipoId)?.planes[0]?.total.aTexto();
    // 120.000 − 10 % + 2 × 20.000, dos noches.
    expect(total).toBe('296000.00');
    const venta = { ...pedido(tipoId, 2, 4), planId: p.planId, totalVisto: total! };
    expect(codigo(await crear.ejecutar(hotel.centro, venta))).toBe('ok');
    expect(await archivar(p.planId)).toBe('ok');
    expect(codigo(await crear.ejecutar(hotel.centro, venta))).toBe('ok');
    const otra = { ...venta, reservaId: randomUUID() as string };
    expect(codigo(await crear.ejecutar(hotel.centro, otra))).toBe('reserva.plan_no_disponible');
    const { reservas } = await ultimas.ejecutar(hotel.centro, null);
    const vista = reservas.find((r) => r.reservaId === venta.reservaId);
    expect(vista?.plan).toEqual({ nombre: p.nombre, noReembolsable: true, convenio: false });
    expect(vista?.total.aTexto()).toBe('296000.00');
    // Llega en dos días: no hay días para arrepentirse, aunque la sede no cobre por cancelar.
    const costo = await cancelar.consultar(hotel.centro, venta.reservaId);
    expect(costo.ok && costo.valor.plazo).toBe('nunca');
    const pedida = {
      reservaId: venta.reservaId,
      motivo: 'huesped' as const,
      penalidadVista: '59200.00',
    };
    expect(codigo(await cancelar.ejecutar(hotel.centro, pedida))).toBe('ok');
  });

  it('con entrada lejana hay días para arrepentirse', async () => {
    const { tipoId } = await tipoCon(1);
    const p = nuevo({ noReembolsable: true, descuento: null });
    expect(codigo(await planes.crear(hotel.centro, p))).toBe('ok');
    const venta = { ...pedido(tipoId, 40, 41), planId: p.planId, totalVisto: '160000.00' };
    expect(codigo(await crear.ejecutar(hotel.centro, venta))).toBe('ok');
    const costo = await cancelar.consultar(hotel.centro, venta.reservaId);
    if (!costo.ok || typeof costo.valor.plazo === 'string') throw new Error('sin plazo');
    expect(costo.valor.plazo.fecha > dia(6) && costo.valor.plazo.fecha < dia(16)).toBe(true);
    expect(costo.valor.opciones[0]?.penalidad.aTexto()).toBe('0.00');
    expect(await archivar(p.planId)).toBe('ok');
  });
});
