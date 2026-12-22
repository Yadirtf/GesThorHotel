import { useRef, useState } from 'react';

import type { Fecha } from '@gesthor/dominio';

import { Boton } from '@/compartido/ui/boton';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { HojaInferior } from '@/compartido/ui/hoja-inferior';

import { errorDeFechas, type Filtros, hayFiltros } from '../dominio/filtros';
import { CamposFiltros, type PersonaDelEquipo, resumenFiltros } from './campos-filtros';
import { useFiltrosEscritos } from './use-filtros-escritos';

export interface PropiedadesFiltros {
  readonly filtros: Filtros;
  readonly personas: readonly PersonaDelEquipo[];
  readonly hoy: Fecha;
  readonly alCambiar: (filtros: Filtros) => void;
}

/** En el computador, a la vista; en el celular, en una hoja para no empujar la lista fuera de la pantalla. */
export function FiltrosActividad(propiedades: PropiedadesFiltros) {
  const { filtros, personas, alCambiar } = propiedades;
  const caja = useRef<HTMLDivElement>(null);
  const { escritos, aplicar } = useFiltrosEscritos(filtros, alCambiar);
  const quitar = () => {
    aplicar({});
    // El botón desaparece: el foco pasa al primer control que se vea.
    const controles = caja.current?.querySelectorAll<HTMLElement>('select, button') ?? [];
    [...controles].find((control) => control.offsetParent !== null)?.focus();
  };
  return (
    <div ref={caja} role="search" aria-label="Filtrar la actividad" className="space-y-3">
      <div className="hidden sm:block">
        <CamposFiltros {...propiedades} filtros={escritos} alCambiar={aplicar} />
      </div>
      <div className="space-y-2 sm:hidden">
        <EnHoja {...propiedades} alCambiar={aplicar} />
        <p className="text-texto-suave">{resumenFiltros(filtros, personas, propiedades.hoy)}</p>
      </div>
      {hayFiltros(escritos) ? (
        <Boton variante="secundario" onClick={quitar}>
          Quitar filtros
        </Boton>
      ) : null}
    </div>
  );
}

function EnHoja({ filtros, alCambiar, ...resto }: PropiedadesFiltros) {
  const [borrador, setBorrador] = useState<Filtros | null>(null);
  const cerrar = () => {
    setBorrador(null);
  };
  return (
    <>
      <Boton
        variante="secundario"
        className="w-full"
        onClick={() => {
          setBorrador(filtros);
        }}
      >
        Filtrar
      </Boton>
      <HojaInferior abierto={borrador !== null} alCerrar={cerrar} titulo="Filtrar la actividad">
        {borrador ? (
          <form
            className="space-y-5"
            onSubmit={(evento) => {
              evento.preventDefault();
              if (errorDeFechas(borrador)) {
                enfocarPrimerError(evento.currentTarget);
                return;
              }
              alCambiar(borrador);
              cerrar();
            }}
          >
            <CamposFiltros {...resto} filtros={borrador} alCambiar={setBorrador} />
            <Boton type="submit" className="w-full">
              Ver actividad
            </Boton>
          </form>
        ) : null}
      </HojaInferior>
    </>
  );
}
