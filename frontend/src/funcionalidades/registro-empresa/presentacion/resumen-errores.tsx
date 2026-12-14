import type { RefObject } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import type { CampoRegistro } from '../dominio/formulario-registro';

export interface PropiedadesResumenErrores {
  readonly errores: readonly { readonly campo: CampoRegistro; readonly mensaje: string }[];
  readonly formulario: RefObject<HTMLFormElement | null>;
}

/**
 * Lista arriba del formulario los campos que faltan, con un enlace a cada uno: en el celular el
 * campo con error puede quedar fuera de la pantalla.
 */
export function ResumenErrores({ errores, formulario }: PropiedadesResumenErrores) {
  const titulo =
    errores.length === 1 ? 'Hay 1 dato por corregir' : `Hay ${errores.length} datos por corregir`;
  return (
    <Aviso tono="peligro" titulo={titulo}>
      <ul className="list-disc space-y-1 pl-5">
        {errores.map(({ campo, mensaje }) => (
          <li key={campo}>
            <button
              type="button"
              className="inline text-left underline underline-offset-4"
              onClick={() => {
                const elemento = formulario.current?.elements.namedItem(campo);
                if (elemento instanceof HTMLElement) elemento.focus();
              }}
            >
              {mensaje}
            </button>
          </li>
        ))}
      </ul>
    </Aviso>
  );
}
