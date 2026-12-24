import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { CompaniasBrevesPg } from '../../src/modulos/companias/infraestructura/companias-breves-pg';
import { GestionarConvenios } from '../../src/modulos/tarifas/aplicacion/gestionar-convenios';
import { GestionarPlanes } from '../../src/modulos/tarifas/aplicacion/gestionar-planes';
import { RepositorioTarifasPg } from '../../src/modulos/tarifas/infraestructura/repositorio-tarifas-pg';
import { a, cambiar } from './apoyo-cambios';
import { crearCompania } from './apoyo-companias';
import { codigo, hotelNuevo } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { cotizacion, crear, ejecutor, hotel, pedido, tipoCon } from './apoyo-reservas';

/** Tarifas de convenio (#92) sobre la base real. */
const reloj = { ahora: () => new Date() };
const repositorio = new RepositorioTarifasPg(ejecutor);
const planes = new GestionarPlanes(repositorio, reloj);
const breves = new CompaniasBrevesPg(ejecutor);
const convenios = new GestionarConvenios(repositorio, (c, id) => breves.leer(c, id), reloj);
const planNuevo = async (convenio = true) => {
  const plan = { planId: randomUUID() as string, nombre: `Plan ${randomUUID().slice(0, 8)}` };
  const cambia = { suplemento: null, descuento: 10, noReembolsable: false, convenio };
  expect(codigo(await planes.crear(hotel.centro, { ...plan, ...cambia }))).toBe('ok');
  return plan.planId;
};
const empresa = () => crearCompania(hotel.empresaId, 'Transportes Andinos');
const poner = async (companiaId: string, planId: string | null, quien = hotel.centro) =>
  codigo(await convenios.cambiar(quien, companiaId, planId));
const tiene = async (companiaId: string, quien = hotel.centro) => {
  const r = await convenios.consultar(quien, companiaId);
  return r.ok ? (r.valor?.planId ?? null) : r.error.codigo;
};

describe('convenios en PostgreSQL', () => {
  it('es de una sede, se cambia y se quita, y cada cambio queda registrado', async () => {
    const [companiaId, uno, otro] = [await empresa(), await planNuevo(), await planNuevo()];
    expect(await poner(companiaId, uno)).toBe('ok');
    expect(await poner(companiaId, uno)).toBe('ok');
    expect(await tiene(companiaId)).toBe(uno);
    expect(await tiene(companiaId, hotel.playa)).toBeNull();
    expect(await poner(companiaId, uno, hotel.playa)).toBe('convenio.plan_no_disponible');
    expect(await poner(companiaId, otro)).toBe('ok');
    expect(await poner(companiaId, null)).toBe('ok');
    expect(await tiene(companiaId)).toBeNull();
    const hechos = await filas(
      `SELECT 1 FROM plataforma.outbox
        WHERE tipo = 'tarifas.convenio-cambiado' AND carga->>'companiaId' = $1`,
      [companiaId],
    );
    expect(hechos).toHaveLength(3);
  });

  it('no llega a la empresa ni al plan de otro hotel', async () => {
    const ajeno = await hotelNuevo();
    const suya = await crearCompania(ajeno.empresaId, 'Ajena');
    expect(await poner(suya, null)).toBe('convenio.compania_no_disponible');
    expect(await tiene(suya)).toBe('convenio.compania_no_disponible');
    const propia = await empresa();
    expect(await poner(propia, await planNuevo(), ajeno.centro)).toBe(
      'convenio.compania_no_disponible',
    );
  });

  it('se cotiza y se vende solo a su empresa, y al archivarlo queda sin convenio', async () => {
    const { tipoId } = await tipoCon(3);
    const [companiaId, planId, publico] = [
      await empresa(),
      await planNuevo(),
      await planNuevo(false),
    ];
    expect(await poner(companiaId, publico)).toBe('convenio.plan_no_disponible');
    expect(await poner(companiaId, planId)).toBe('ok');
    const ids = async (para: string | null) =>
      (await cotizacion(30, 32, hotel.centro, 2, para)).planes.map((p) => p.planId);
    expect(await ids(null)).toEqual([publico]);
    expect((await ids(companiaId)).sort()).toEqual([planId, publico].sort());
    // Dos noches de 120.000 con el 10 % menos.
    const venta = { ...pedido(tipoId, 30, 32), planId, totalVisto: '216000.00' };
    expect(codigo(await crear.ejecutar(hotel.centro, venta))).toBe('reserva.plan_no_disponible');
    expect(codigo(await crear.ejecutar(hotel.centro, { ...venta, companiaId }))).toBe('ok');
    expect(codigo(await planes.archivar(hotel.centro, planId))).toBe('ok');
    const [archivado] = await filas(
      `SELECT carga->'sinConvenio' AS quienes FROM plataforma.outbox
        WHERE tipo = 'tarifas.plan-archivado' AND carga->>'planId' = $1`,
      [planId],
    );
    expect(archivado).toEqual({ quienes: [companiaId] });
    expect(await tiene(companiaId)).toBeNull();
    expect(await ids(companiaId)).toEqual([publico]);
    const otra = { ...venta, companiaId, reservaId: randomUUID() as string };
    expect(codigo(await crear.ejecutar(hotel.centro, otra))).toBe('reserva.plan_no_disponible');
  });

  it('lo vendido conserva su convenio al alargarse, aunque la empresa ya no lo tenga', async () => {
    const { tipoId, ids } = await tipoCon(1);
    const [companiaId, planId] = [await empresa(), await planNuevo()];
    expect(await poner(companiaId, planId)).toBe('ok');
    const venta = { ...pedido(tipoId, 40, 42), planId, companiaId, totalVisto: '216000.00' };
    expect(codigo(await crear.ejecutar(hotel.centro, venta))).toBe('ok');
    expect(await poner(companiaId, null)).toBe('ok');
    const cambio = { ...a(venta.reservaId, ids[0]!, 40, 43), totalVisto: '324000.00' };
    const r = await cambiar.ejecutar(hotel.centro, cambio);
    expect(r.ok && r.valor.total.aTexto()).toBe('324000.00');
  });

  it('la base no deja ponerle a una empresa un plan que es para todos', async () => {
    const [companiaId, publico] = [await empresa(), await planNuevo(false)];
    const directo = filas(
      `INSERT INTO convenios (empresa_id, sede_id, compania_id, plan_id)
       SELECT empresa_id, sede_id, $1, id FROM planes WHERE id = $2`,
      [companiaId, publico],
    );
    await expect(directo).rejects.toMatchObject({ constraint: 'convenios_plan' });
  });

  it('archivar el plan mientras se lo ponen a una empresa no deja un convenio con un plan archivado', async () => {
    for (let i = 0; i < 5; i += 1) {
      const [companiaId, planId] = [await empresa(), await planNuevo()];
      await Promise.all([poner(companiaId, planId), planes.archivar(hotel.centro, planId)]);
      expect(await tiene(companiaId)).toBeNull();
      expect(await filas('SELECT 1 FROM convenios WHERE plan_id = $1', [planId])).toEqual([]);
    }
  });

  it('la app no puede volver de convenio un plan ya creado', async () => {
    const planId = await planNuevo(false);
    const cambio = ejecutor.ejecutar(contextoDe(hotel.centro), (tx) =>
      tx.execute(`UPDATE planes SET convenio = true WHERE id = '${planId}'`),
    );
    await expect(cambio).rejects.toMatchObject({ cause: { code: '42501' } });
  });
});
