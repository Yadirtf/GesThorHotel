import type { MovimientoDeSede } from '../aplicacion/puertos/lector-derechos';
import type { MovimientoNuevo } from '../dominio/movimiento';

/** Un movimiento de derecho como lo devuelve la base. */
export type FilaMovimiento = {
  sede_id: string;
  modulo: string;
  tipo: MovimientoNuevo['tipo'];
  origen: MovimientoNuevo['origen'];
  desde: string | Date;
  vence_en: string | Date | null;
  pago_ref: string | null;
  solicitud_id: string | null;
};

export const aMovimiento = (f: FilaMovimiento): MovimientoDeSede => ({
  sedeId: f.sede_id,
  modulo: f.modulo,
  tipo: f.tipo,
  origen: f.origen,
  desde: new Date(f.desde),
  venceEn: f.vence_en === null ? null : new Date(f.vence_en),
  pagoRef: f.pago_ref,
  solicitudId: f.solicitud_id,
});
