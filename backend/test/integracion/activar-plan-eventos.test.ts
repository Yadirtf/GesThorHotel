/** El camino del evento al encendido (#82) y las carreras que solo se ven en la base. */
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import type { EventoPublicado } from '../../src/compartido/aplicacion/puertos/eventos';
import {
  RegistroManejadores,
  suscripciones,
} from '../../src/compartido/infraestructura/eventos/registro-manejadores';
import { CobrosModule } from '../../src/modulos/cobros/cobros.module';
import type { ActivarPlan } from '../../src/modulos/cobros/aplicacion/activar-plan';
import { abrirReal, movimientosDe, realConServicios } from './apoyo-activar-plan';
import { s } from './apoyo-habitaciones';
import { abrir, crear, prepararCobros } from './apoyo-ordenes-plan';

let c: Awaited<ReturnType<typeof prepararCobros>>;
beforeAll(async () => {
  c = await prepararCobros();
});

/** Lo que el módulo deja suscrito al arrancar. */
function suscritos(activar: ActivarPlan) {
  const registro = new RegistroManejadores();
  new CobrosModule(registro, activar).onModuleInit();
  return registro.cerrar();
}
/** El evento tal como quedó guardado, leído como lo leen las colas. */
async function guardado(tipo: string, ordenId: string): Promise<EventoPublicado> {
  const { rows } = await s.admin.pool.query<EventoPublicado>(
    `SELECT id, empresa_id AS "empresaId", sede_id AS "sedeId", usuario_id AS "usuarioId", tipo, version,
            ocurrido_en AS "ocurridoEn", carga
       FROM plataforma.outbox WHERE tipo = $1 AND carga->>'ordenId' = $2`,
    [tipo, ordenId],
  );
  if (!rows[0]) throw new Error(`No se guardó ${tipo}`);
  return rows[0];
}

describe('del evento a los módulos', () => {
  it('el módulo escucha los dos hechos, y cada uno enciende o apaga en todas las sedes', async () => {
    const o = await realConServicios(c);
    const manejadores = suscritos(o.activar);
    const manejar = async (tipo: string) => {
      const [nombre] = suscripciones(manejadores)(tipo);
      const evento = await guardado(tipo, o.ordenId);
      await manejadores.find((m) => m.nombre === nombre)?.manejar(evento);
    };
    const tipos = async () => (await movimientosDe(c.hotel.empresaId)).map((m) => m.tipo);
    await o.resuelve('aprobado');
    await manejar('cobros.orden-pagada');
    expect(await tipos()).toEqual(['otorgar', 'otorgar']);
    await o.resuelve('anulado');
    await manejar('cobros.orden-anulada');
    expect(await tipos()).toEqual(['otorgar', 'otorgar', 'revocar', 'revocar']);
    // Llega tarde el primero: la orden ya está anulada.
    await manejar('cobros.orden-pagada');
    expect(await tipos()).toHaveLength(4);
  });
});

describe('dos planes del mismo hotel', () => {
  it('pagarlos a la vez abre un solo enlace', async () => {
    await c.conPago();
    // El hotel de `conPago` ya tiene un enlace vivo: se estrena otro sin pagos.
    const { otro } = c;
    const pedidos = Array.from({ length: 6 }, () => c.pedido(otro));
    for (const p of pedidos) await crear.ejecutar(otro, p);
    const r = await Promise.all(pedidos.map((p) => abrir.ejecutar(otro, p.ordenId)));
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.flatMap((x) => (x.ok ? [] : [x.error.codigo]))).toEqual(
      Array(5).fill('pago.en_proceso'),
    );
  });

  it('la base no deja cruzar dos períodos pagados de verdad ni cubrir más de un mes', async () => {
    await c.conPago();
    const [a, b] = [await abrirReal(c), await abrirReal(c)];
    await a.resuelve('aprobado');
    await s.admin.pool.query(
      `UPDATE pagos_plan SET estado = 'aprobado', transaccion_id = $2 WHERE orden_id = $1`,
      [b.ordenId, randomUUID()],
    );
    const pagar = (desde: string, hasta: string) =>
      s.admin.pool.query(
        `UPDATE ordenes_plan SET estado = 'pagada', vigente_desde = $2, vigente_hasta = $3 WHERE id = $1`,
        [b.ordenId, desde, hasta],
      );
    await expect(pagar('2027-01-22', '2027-02-22')).rejects.toThrow(/ordenes_plan_un_periodo/);
    await expect(pagar('2027-01-23', '2027-02-24')).rejects.toThrow(/ordenes_plan_vigencia/);
    await expect(pagar('2027-01-23', '2027-02-23')).resolves.toMatchObject({ rowCount: 1 });
  });
});
