import { useState } from 'react';

import type { Fecha } from '@gesthor/dominio';

import { Boton } from '@/compartido/ui/boton';
import { HojaInferior } from '@/compartido/ui/hoja-inferior';

import { errorDeFechas, type Filtros, hayFiltros } from '../dominio/filtros';
import { CamposFiltros, type PersonaDelEquipo, resumenFiltros } from './campos-filtros';

export interface PropiedadesFiltros {
  readonly filtros: Filtros;
  readonly personas: readonly PersonaDelEquipo[];
  readonly hoy: Fecha;
  readonly alCambiar: (filtros: Filtros) => void;
}

/** En el computador, a la vista; en el celular, en una hoja para no empujar la lista fuera de la pantalla. */
export function FiltrosActividad(propiedades: PropiedadesFiltros) {
  const { filtros, personas, alCambiar } = propiedades;
  return (
    <div role="search" aria-label="Filtrar la actividad" className="space-y-3">
      <div className="hidden sm:block">
        <CamposFiltros {...propiedades} />
      </div>
      <div className="space-y-2 sm:hidden">
        <EnHoja {...propiedades} />
        <p className="text-texto-suave">{resumenFiltros(filtros, personas, propiedades.hoy)}</p>
      </div>
      {hayFiltros(filtros) ? (
        <Boton
          variante="secundario"
          onClick={() => {
            alCambiar({});
          }}
        >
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
              if (errorDeFechas(borrador)) return;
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
