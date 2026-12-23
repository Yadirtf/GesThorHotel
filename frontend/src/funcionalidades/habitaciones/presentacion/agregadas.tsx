import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { LoteHecho } from '../dominio/numeros';
import { textoHabitaciones } from './textos-inventario';

export interface Hecho extends LoteHecho {
  readonly cantidad: number;
}

/** Lo que se agregó y con qué se puede seguir. */
export function Agregadas({
  hecho,
  proximo,
  alSeguir,
  enlaceVer,
}: {
  readonly hecho: Hecho;
  readonly proximo: LoteHecho | null;
  readonly alSeguir: (proximo: LoteHecho | null) => void;
  readonly enlaceVer: ReactNode;
}) {
  return (
    <ZonaEnfocada className="space-y-8">
      <EncabezadoPagina
        antetitulo="Habitaciones"
        titulo={`Listo. Agregaste ${textoHabitaciones(hecho.cantidad)}${hecho.nombrePiso ? ` a ${hecho.nombrePiso}` : ''}`}
        descripcion={
          proximo
            ? `¿El ${proximo.nombrePiso} es igual? Te proponemos ${proximo.hasta ? `de la ${proximo.desde} a la ${proximo.hasta}` : `la ${proximo.desde}`} y lo revisas antes de agregarlas.`
            : 'Sigue con otras o revisa cómo quedaron.'
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row [&>*]:w-full sm:[&>*]:w-auto">
        {proximo ? (
          <Boton
            onClick={() => {
              alSeguir(proximo);
            }}
          >
            Agregar las del {proximo.nombrePiso}
          </Boton>
        ) : null}
        <Boton
          variante={proximo ? 'secundario' : 'primario'}
          onClick={() => {
            alSeguir(null);
          }}
        >
          Agregar otras
        </Boton>
        {enlaceVer}
      </div>
    </ZonaEnfocada>
  );
}
