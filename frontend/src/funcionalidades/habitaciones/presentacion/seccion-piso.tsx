import { Boton } from '@/compartido/ui/boton';
import { Icono } from '@/compartido/ui/iconos';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { FichaBoton, RejillaFichas } from '@/compartido/ui/rejilla-fichas';

import type { Habitacion, Piso, TipoHabitacion } from '../dominio/inventario';

export interface PropiedadesSeccionPiso {
  /** null: las que no están en ningún piso. */
  readonly piso: Piso | null;
  /** La sede no trabaja por pisos: «Sin piso» sobra. */
  readonly solo: boolean;
  readonly habitaciones: readonly Habitacion[];
  readonly tipos: readonly TipoHabitacion[];
  readonly alAbrir: (habitacion: Habitacion) => void;
  readonly alEditarPiso: (piso: Piso) => void;
}

export function SeccionPiso({
  piso,
  solo,
  habitaciones,
  tipos,
  alAbrir,
  alEditarPiso,
}: PropiedadesSeccionPiso) {
  const id = `piso-${piso?.pisoId ?? 'ninguno'}`;
  const nombre = piso?.nombre ?? (solo ? 'Todas' : 'Sin piso');
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="min-w-0 font-titulo text-subtitulo font-semibold break-words">
          {nombre} <span className="font-normal text-texto-suave">({habitaciones.length})</span>
        </h2>
        {piso ? (
          <Boton
            variante="fantasma"
            aria-label={`Editar ${piso.nombre}`}
            onClick={() => {
              alEditarPiso(piso);
            }}
          >
            <Icono nombre="lapiz" />
            Editar
          </Boton>
        ) : null}
      </div>
      {habitaciones.length === 0 ? (
        <p className="text-texto-suave">
          Este piso no tiene habitaciones. Si ya no lo usas, elimínalo desde «Editar».
        </p>
      ) : (
        <RejillaFichas etiqueta={`Habitaciones: ${nombre}`}>
          {habitaciones.map((h) => (
            <FichaBoton
              key={h.habitacionId}
              titulo={h.numero}
              detalle={tipos.find((t) => t.tipoId === h.tipoId)?.nombre}
              atenuada={h.estado === 'inactiva'}
              insignia={
                h.estado === 'inactiva' ? (
                  <InsigniaEstado tono="neutro">Inactiva</InsigniaEstado>
                ) : null
              }
              aria-haspopup="dialog"
              onClick={() => {
                alAbrir(h);
              }}
            />
          ))}
        </RejillaFichas>
      )}
    </section>
  );
}
