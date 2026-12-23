import { z } from 'zod';
import { contextoDeEvento } from '../../../compartido/aplicacion/eventos/contexto-de-evento';
import type { ManejadorEvento } from '../../../compartido/aplicacion/puertos/eventos';
import type { TipoEvento } from '../../../compartido/dominio/tipos-evento';
import type { ProcesarImportacion } from '../aplicacion/procesar-importacion';

const esquemaCarga = z.object({ importacionId: z.uuid() });

/** Procesa en la cola las cargas de habitaciones (#78, ADR-0009), a nombre de quien subió el archivo. */
export const manejadorImportaciones = (procesar: ProcesarImportacion): ManejadorEvento => ({
  nombre: 'habitaciones.importar',
  tipos: ['habitaciones.importacion-solicitada' satisfies TipoEvento],
  manejar: (evento) =>
    procesar.ejecutar(contextoDeEvento(evento), esquemaCarga.parse(evento.carga).importacionId),
});
