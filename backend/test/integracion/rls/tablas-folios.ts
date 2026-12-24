import type { TablaAislada } from './probar-aislamiento';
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
