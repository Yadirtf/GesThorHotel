import { describe, expect, it } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { PagoNuevo } from '../../src/modulos/folios/dominio/lo-que-paga-una-empresa';
import { guardarPago } from '../../src/modulos/folios/infraestructura/pagos-compania-pg';
import { alguien, conCaja } from './apoyo-caja';
import { s } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { pesos } from './apoyo-repartos';
import { ejecutor } from './apoyo-reservas';
import { alojada, fiada, idNuevo, pasar } from './apoyo-traslados';

/** Cada rechazo de la 0056 llega como su error, no como un 500, aunque la aplicación no lo haya visto antes. */
const guardar = (quien: Solicitante, pago: PagoNuevo) =>
  ejecutor
    .ejecutar(contextoDe(quien), (tx) => guardarPago(tx, pago))
    .then(
      () => 'ok',
      (e: { codigo?: string }) => e.codigo,
    );
async function debiendo() {
  const [{ id }, empresa, { quien }] = [await alojada(), await fiada(), await conCaja()];
  await pasar(id, empresa);
  const pago: PagoNuevo = {
    ...{ id: idNuevo(), companiaId: empresa, monto: pesos(1_000n), anulacion: null },
    ...{ medio: 'nequi', retencion: null },
  };
  const inversoDe = (p: PagoNuevo): PagoNuevo => ({
    ...p,
    ...{ id: idNuevo(), monto: p.monto.negar() },
    anulacion: { anulaId: p.id, motivo: 'repetido' },
  });
  return { quien, empresa, pago, inversoDe };
}

describe('los rechazos de la base al pagar una empresa', () => {
  it('sin caja, de más, retenido de más, repetido o anulado dos veces', async () => {
    const { quien, pago, inversoDe } = await debiendo();
    expect(await guardar(await alguien(), pago)).toBe('folio.caja_cerrada');
    const caro = { ...pago, monto: pesos(240_001n) };
    expect(await guardar(quien, caro)).toBe('folio.pago_mayor_a_la_deuda');
    const retuvo: PagoNuevo = {
      ...{ ...pago, medio: null, retencion: 'reteiva' as const },
      monto: pesos(36_001n),
    };
    expect(await guardar(quien, retuvo)).toBe('folio.retencion_excesiva');
    expect(await guardar(quien, pago)).toBe('ok');
    expect(await guardar(quien, pago)).toBe('folio.id_en_uso');
    expect(await guardar(quien, inversoDe(pago))).toBe('ok');
    expect(await guardar(quien, inversoDe(pago))).toBe('folio.ya_anulado');
  });

  it('anular con la empresa archivada o la sede desactivada', async () => {
    const { quien, empresa, pago, inversoDe } = await debiendo();
    const todo = { ...pago, monto: pesos(240_000n) };
    expect(await guardar(quien, todo)).toBe('ok');
    const archivada = (si: boolean) =>
      filas('UPDATE companias SET archivada = $2 WHERE id = $1', [empresa, si]);
    await archivada(true);
    expect(await guardar(quien, inversoDe(todo))).toBe('folio.pago_de_archivada');
    await archivada(false);
    // Sin los disparadores de la sede: aquí hay cajas abiertas y reservas de otras pruebas.
    const poner = async (estado: string) => {
      const c = await s.admin.pool.connect();
      await c.query('BEGIN');
      await c.query('SET LOCAL session_replication_role = replica');
      await c.query('UPDATE sedes SET estado = $2 WHERE id = $1', [
        ...[quien.acceso.sedeActivaId, estado],
      ]);
      await c.query('COMMIT');
      c.release();
    };
    await poner('inactiva');
    const conSedeApagada = await guardar(quien, inversoDe(todo));
    await poner('activa');
    expect(conSedeApagada).toBe('folio.sede_inactiva');
  });
});
