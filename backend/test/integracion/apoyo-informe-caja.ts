import { randomUUID } from 'node:crypto';
import type { Dinero } from '@gesthor/dominio';
import { expect } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { CompaniasBrevesPg } from '../../src/modulos/companias/infraestructura/companias-breves-pg';
import { ConsultarInformeCaja } from '../../src/modulos/folios/aplicacion/consultar-informe-caja';
import { RegistrarDevolucion } from '../../src/modulos/folios/aplicacion/registrar-devolucion';
import type { RecaudoPorMedio } from '../../src/modulos/folios/dominio/informe-caja';
import type { Medio } from '../../src/modulos/folios/dominio/movimiento';
import { LectorInformeCajaPg } from '../../src/modulos/folios/infraestructura/lector-informe-caja-pg';
import { NumerosDeReservaPg } from '../../src/modulos/reservas/infraestructura/numeros-de-reserva-pg';
import { foliosPg } from './apoyo-folios';
import { s } from './apoyo-habitaciones';
import { cuenta, pesos, saldos } from './apoyo-repartos';
import { ejecutor, hotel } from './apoyo-reservas';

/** El informe de caja sobre la base real (#110). A cada persona se la nombra con su cuenta. */
export const informes = new ConsultarInformeCaja(
  new LectorInformeCajaPg(ejecutor),
  {
    leer: async ({ empresaId }) => {
      const { rows } = await s.admin.pool.query<{ id: string; cuenta_id: string }>(
        'SELECT id, cuenta_id FROM miembros WHERE empresa_id = $1',
        [empresaId],
      );
      return {
        personas: rows.map((m) => ({
          ...{ miembroId: m.id, cuentaId: m.cuenta_id, nombre: m.cuenta_id },
        })),
      };
    },
  },
  new CompaniasBrevesPg(ejecutor),
  new NumerosDeReservaPg(ejecutor),
);

export const resumen = async (desde: string, hasta: string, quien: Solicitante = hotel.centro) => {
  const r = await informes.resumen(quien, { desde, hasta });
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
};
export const cajas = async (desde: string, hasta: string, quien: Solicitante = hotel.centro) => {
  const r = await informes.turnos(quien, { desde, hasta }, null);
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
};
export const detalle = async (turnoId: string, quien: Solicitante = hotel.centro) => {
  const r = await informes.turno(quien, turnoId);
  return r.ok ? r.valor : null;
};

const texto = (d: Dinero) => d.aTexto().replace(/\.00$/, '');
/** Huéspedes, empresas, devuelto, anulado, neto, faltante y sobrante de ese medio. */
export const de = (medios: readonly RecaudoPorMedio[], medio: Medio) => {
  const m = medios.find((r) => r.medio === medio)!;
  return [
    ...[m.cobradoHuespedes, m.cobradoEmpresas, m.devuelto, m.anulado, m.neto],
    ...[m.faltante, m.sobrante],
  ]
    .map(texto)
    .join(' ');
};

/** Una cuenta que queda a favor del huésped cuando se cancela, y cómo devolverle. */
export async function porDevolver() {
  const c = await cuenta();
  const cancelar = () =>
    s.admin.pool.query(
      `INSERT INTO cancelaciones (empresa_id, sede_id, reserva_id, motivo, penalidad)
       SELECT empresa_id, sede_id, id, 'huesped', 0 FROM reservas WHERE id = $1`,
      [c.id],
    );
  const devoluciones = new RegistrarDevolucion(foliosPg(ejecutor), { ahora: () => new Date() });
  const devolver = async (quien: Solicitante, monto: bigint, aFavor: bigint, medio: Medio) => {
    const movimientoId: string = randomUUID();
    const r = await devoluciones.ejecutar(
      quien,
      {
        ...{ movimientoId, reservaId: c.id, medio, cuenta: 1 },
        ...{ monto: pesos(monto), aFavorVisto: pesos(aFavor) },
      },
      true,
    );
    expect(saldos(r)).toBe(aFavor === monto ? '0.00' : `-${aFavor - monto}.00`);
    return movimientoId;
  };
  return { ...c, cancelar, devolver };
}

/** Como superusuario y sin disparadores: la hora en que se abrió la pone la base. */
export const abiertaEl = async (turnoId: string, cuando: string) => {
  await s.admin.pool.query(
    `SET session_replication_role = replica;
     UPDATE turnos_caja SET abierto_en = '${cuando}' WHERE id = '${turnoId}';
     SET session_replication_role = DEFAULT`,
  );
};
