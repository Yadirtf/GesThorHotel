import type { ReactNode } from 'react';

import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import type { Habitacion, TipoHabitacion } from '../dominio/inventario';
import { ETIQUETA_AMENIDAD, textoHabitaciones, textoTipo } from './textos-inventario';

export interface PropiedadesListaTipos {
  readonly tipos: readonly TipoHabitacion[];
  readonly habitaciones: readonly Habitacion[];
  readonly enlaceNuevo: ReactNode;
  readonly enlaceTipo: (tipo: TipoHabitacion) => ReactNode;
}

/** Los tipos van después de los pisos: se definen una vez y casi no se tocan. */
export function ListaTipos({
  tipos,
  habitaciones,
  enlaceNuevo,
  enlaceTipo,
}: PropiedadesListaTipos) {
  return (
    <section aria-labelledby="titulo-tipos" className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-tipos" className="font-titulo text-subtitulo font-semibold">
          Tipos de habitación
        </h2>
        {enlaceNuevo}
      </div>
      <ListaFichas etiqueta="Tipos de habitación">
        {tipos.map((tipo) => (
          <Ficha
            key={tipo.tipoId}
            titulo={tipo.nombre}
            detalles={[
              `${textoTipo(tipo)} · ${textoHabitaciones(
                habitaciones.filter((h) => h.tipoId === tipo.tipoId).length,
              )}`,
              ...(tipo.amenidades.length > 0
                ? [tipo.amenidades.map((a) => ETIQUETA_AMENIDAD[a]).join(', ')]
                : []),
            ]}
            accion={enlaceTipo(tipo)}
          />
        ))}
      </ListaFichas>
    </section>
  );
}
