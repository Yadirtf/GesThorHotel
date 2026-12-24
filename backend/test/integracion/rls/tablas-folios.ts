import type { TablaAislada } from './probar-aislamiento';
import { sembrarCaja } from './sembrar-caja';
import { sembrarReserva } from './semillas';

/** Cómo se divide la cuenta de una reserva (#96): solo se agrega. */
export const TABLA_REPARTOS: TablaAislada = {
  tabla: 'repartos_folio',
  conSede: true,
  columnas: async (empresaId, sedeId) => ({
    reserva_id: await sembrarReserva(empresaId, sedeId),
    version: 1,
    porcentajes: '{50,50,0,0,0}',
  }),
  columnaEditable: 'version',
  sinCambiar: true,
  sinBorrar: true,
};

/** Lo que se contó al cerrar una caja (#97): solo se agrega. */
export const TABLA_ARQUEOS: TablaAislada = {
  tabla: 'arqueos_caja',
  conSede: true,
  columnas: async (empresaId, sedeId) => ({
    ...{ turno_id: await sembrarCaja(empresaId, sedeId), medio: 'efectivo' },
    ...{ esperado: '5000', contado: '5000' },
  }),
  columnaId: 'turno_id',
  columnaEditable: 'contado',
  sinCambiar: true,
  sinBorrar: true,
};
