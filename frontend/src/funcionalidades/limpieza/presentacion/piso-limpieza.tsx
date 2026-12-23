import { useId } from 'react';

import { RejillaFichas } from '@/compartido/ui/rejilla-fichas';

import type { HabitacionTablero } from '../dominio/estado-limpieza';
import { contar, type GrupoPiso } from '../dominio/tablero';
import { FichaLimpieza } from './ficha-limpieza';
import { textoSucias } from './textos-limpieza';
import type { Marcas } from './use-trabajo-limpieza';

export function PisoLimpieza({
  piso: { nombre, habitaciones },
  fichas,
  marcas,
  quienLimpia,
  alAbrir,
}: {
  readonly piso: GrupoPiso;
  readonly fichas: readonly HabitacionTablero[];
  readonly marcas: Marcas;
  readonly quienLimpia: (habitacionId: string) => string | undefined;
  readonly alAbrir: (habitacion: HabitacionTablero) => void;
}) {
  const id = useId();
  const { sucia, todas } = contar(habitaciones);
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="font-titulo text-subtitulo font-semibold break-words">
        {nombre}{' '}
        <span className="font-sans text-cuerpo font-normal text-texto-suave">
          · {textoSucias(sucia, todas)}
        </span>
      </h2>
      <RejillaFichas
        etiqueta={`Habitaciones de ${nombre}`}
        // Lo que ocupa «Inspeccionada» en un renglón.
        className="grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]"
      >
        {fichas.map((habitacion) => (
          <FichaLimpieza
            key={habitacion.habitacionId}
            habitacion={habitacion}
            quien={quienLimpia(habitacion.habitacionId)}
            guardando={marcas.guardando.has(habitacion.habitacionId)}
            sinGuardar={marcas.sinGuardar.has(habitacion.habitacionId)}
            alAbrir={alAbrir}
          />
        ))}
      </RejillaFichas>
    </section>
  );
}
