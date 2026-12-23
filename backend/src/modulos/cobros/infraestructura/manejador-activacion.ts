import { z } from 'zod';
import { contextoDeEvento } from '../../../compartido/aplicacion/eventos/contexto-de-evento';
import type { ManejadorEvento } from '../../../compartido/aplicacion/puertos/eventos';
import type { TipoEvento } from '../../../compartido/dominio/tipos-evento';
import type { ActivarPlan } from '../aplicacion/activar-plan';

const esquemaCarga = z.object({ ordenId: z.uuid() });

/** Enciende o apaga en la cola lo que cubre una orden (#82, ADR-0009), a nombre de quien la pagó. */
export const manejadorActivacion = (activar: ActivarPlan): ManejadorEvento => ({
  nombre: 'cobros.activar-plan',
  tipos: ['cobros.orden-pagada', 'cobros.orden-anulada'] satisfies TipoEvento[],
  manejar: (evento) =>
    activar.ejecutar(contextoDeEvento(evento), esquemaCarga.parse(evento.carga).ordenId),
});
