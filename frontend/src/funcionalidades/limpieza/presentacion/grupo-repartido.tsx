import { useId } from 'react';

import { cn } from '@/compartido/ui/cn';
import { FichaBoton, RejillaFichas } from '@/compartido/ui/rejilla-fichas';

import { type HabitacionReparto, yaSeHizo } from '../dominio/reparto';
import { MarcaEstado } from './ficha-limpieza';
import { SITUACION, textoHabitaciones } from './textos-reparto';
import type { GrupoDelReparto } from './use-repartir';

export const idRepartida = (habitacionId: string) => `repartir-${habitacionId}`;

/** Lo de una persona, o lo que no tiene nadie. Tocar una habitación sirve para pasarla. */
export function GrupoRepartido({
  grupo: { miembroId, nombre, habitaciones },
  alAbrir,
}: {
  readonly grupo: GrupoDelReparto;
  readonly alAbrir: (habitacion: HabitacionReparto) => void;
}) {
  const id = useId();
  const hechas = habitaciones.filter(yaSeHizo).length;
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="font-titulo text-subtitulo font-semibold break-words">
        {nombre}{' '}
        <span className="font-sans text-cuerpo font-normal text-texto-suave">
          · {textoHabitaciones(habitaciones.length)}
          {hechas === 0 ? '' : hechas === 1 ? ', 1 ya limpia' : `, ${hechas} ya limpias`}
        </span>
      </h2>
      {habitaciones.length === 0 ? (
        <p className="text-texto-suave">Hoy no le toca ninguna.</p>
      ) : (
        <RejillaFichas etiqueta={`Habitaciones: ${nombre}`}>
          {habitaciones.map((habitacion) => {
            const { habitacionId, numero, estado, situacion } = habitacion;
            const hecha = yaSeHizo(habitacion);
            const detalle = situacion && SITUACION[situacion];
            return (
              <FichaBoton
                key={habitacionId}
                id={idRepartida(habitacionId)}
                titulo={numero}
                detalle={detalle}
                atenuada={hecha}
                insignia={hecha ? <MarcaEstado estado={estado} compacta /> : null}
                aria-haspopup="dialog"
                className={cn('min-h-20', miembroId === null && 'border-dashed')}
                onClick={() => {
                  alAbrir(habitacion);
                }}
              />
            );
          })}
        </RejillaFichas>
      )}
    </section>
  );
}
