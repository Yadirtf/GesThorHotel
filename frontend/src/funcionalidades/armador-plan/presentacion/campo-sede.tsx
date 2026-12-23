import { MAXIMO_HABITACIONES } from '@gesthor/catalogo';
import { useEffect, useRef } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';
import { FilaCampos } from '@/compartido/ui/seccion-formulario';

import { leerHabitaciones, type SedeEscrita } from '../dominio/plan-escrito';
import type { SedeHotel } from '../dominio/sedes-del-plan';

const ERROR = `Escribe un número entre 1 y ${new Intl.NumberFormat('es-CO', { useGrouping: 'always' }).format(MAXIMO_HABITACIONES)}.`;

/** Una fila del plan: sus habitaciones y, si el hotel tiene varias sedes, cuál es. */
export function CampoSede({
  sede,
  numero,
  etiqueta,
  enfocar,
  opciones,
  alElegirSede,
  alEscribir,
  alQuitar,
}: {
  readonly sede: SedeEscrita;
  readonly numero: number;
  readonly etiqueta: string;
  readonly enfocar: boolean;
  /** null: no hay nada que elegir. */
  readonly opciones: readonly SedeHotel[] | null;
  readonly alElegirSede: (sedeId: string | null) => void;
  readonly alEscribir: (texto: string) => void;
  readonly alQuitar: (() => void) | null;
}) {
  const zona = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (enfocar) zona.current?.querySelector<HTMLElement>('select, input')?.focus();
  }, [enfocar]);
  const mala = sede.habitaciones !== '' && leerHabitaciones(sede.habitaciones) === null;
  return (
    <div ref={zona}>
      {/* Las sedes pueden llegar mientras se escribe: el campo no cambia de sitio para no perder el foco. */}
      <FilaCampos>
        {opciones ? (
          <CualSede
            numero={numero}
            elegida={sede.sedeId}
            opciones={opciones}
            alElegir={alElegirSede}
          />
        ) : null}
        <Campo
          etiqueta={etiqueta}
          inputMode="numeric"
          autoComplete="off"
          value={sede.habitaciones}
          error={mala ? ERROR : undefined}
          onChange={(e) => {
            alEscribir(e.target.value);
          }}
          accesorio={
            alQuitar ? (
              <Boton variante="fantasma" className="px-2 underline" onClick={alQuitar}>
                Quitar sede {numero}
              </Boton>
            ) : null
          }
        />
      </FilaCampos>
    </div>
  );
}

function CualSede({
  numero,
  elegida,
  opciones,
  alElegir,
}: {
  readonly numero: number;
  readonly elegida: string | null;
  readonly opciones: readonly SedeHotel[];
  readonly alElegir: (sedeId: string | null) => void;
}) {
  return (
    <CampoSeleccion
      etiqueta={`Sede ${numero}`}
      indicacion="Elige la sede"
      opciones={opciones.map((o) => ({ valor: o.sedeId, texto: o.nombre }))}
      value={elegida ?? ''}
      onChange={(e) => {
        alElegir(e.target.value || null);
      }}
    />
  );
}
