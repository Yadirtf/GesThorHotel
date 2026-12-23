import { useState, type ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import type { Importacion } from '../../dominio/importacion';
import { textoHabitaciones } from '../textos-inventario';

/**
 * En Habitaciones: que hay una lista de Excel en camino, que terminó mientras se miraba o que la última no se pudo
 * crear. El éxito se anuncia sin mover el foco: la persona puede estar en otra cosa.
 */
export function AvisoImportacion({
  importacion,
  enlaceVer,
}: {
  readonly importacion: Importacion | null;
  readonly enlaceVer: (importacionId: string, texto: string) => ReactNode;
}) {
  const [vista, setVista] = useState<string | null>(null);
  if (importacion?.estado === 'pendiente' && vista !== importacion.importacionId) {
    setVista(importacion.importacionId);
  }
  return <Contenido importacion={importacion} vista={vista} enlaceVer={enlaceVer} />;
}

function Contenido({
  importacion,
  vista,
  enlaceVer,
}: Parameters<typeof AvisoImportacion>[0] & { readonly vista: string | null }) {
  if (!importacion) return null;
  const { importacionId, cuantas, creadas } = importacion;
  switch (importacion.estado) {
    case 'pendiente':
      return (
        <Aviso tono="info" titulo={`Estamos creando ${textoHabitaciones(cuantas)}`}>
          {enlaceVer(importacionId, 'Ver cómo va')}
        </Aviso>
      );
    case 'fallida':
      return (
        <Aviso tono="advertencia" titulo="Tu lista de Excel no se pudo crear">
          {enlaceVer(importacionId, 'Ver qué pasó')}
        </Aviso>
      );
    case 'lista':
      // Una que terminó antes de entrar ya no es noticia.
      return vista === importacionId && creadas ? (
        <Aviso tono="exito" titulo={`Listo. Creaste ${textoHabitaciones(creadas)}`} />
      ) : null;
  }
}
