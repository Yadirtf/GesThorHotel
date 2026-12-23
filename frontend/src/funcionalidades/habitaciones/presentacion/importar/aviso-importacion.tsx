import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import { textoHabitaciones } from '../textos-inventario';
import { useImportacion } from './use-importacion';

/** En Habitaciones: que hay una lista de Excel en camino, o que la última no se pudo crear. */
export function AvisoImportacion({
  sedeId,
  enlaceVer,
}: {
  readonly sedeId: string;
  readonly enlaceVer: (importacionId: string, texto: string) => ReactNode;
}) {
  const importacion = useImportacion(sedeId, null).data?.importacion;
  if (!importacion || importacion.estado === 'lista') return null;
  const { importacionId, cuantas, estado } = importacion;
  return estado === 'pendiente' ? (
    <Aviso tono="info" titulo={`Estamos creando ${textoHabitaciones(cuantas)}`}>
      {enlaceVer(importacionId, 'Ver cómo va')}
    </Aviso>
  ) : (
    <Aviso tono="advertencia" titulo="Tu lista de Excel no se pudo crear">
      {enlaceVer(importacionId, 'Ver qué pasó')}
    </Aviso>
  );
}
