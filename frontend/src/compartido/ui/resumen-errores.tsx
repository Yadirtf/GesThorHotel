import type { RefObject } from 'react';

import { Aviso } from './aviso';

export interface PropiedadesResumenErrores {
  /** Los mensajes, tal como se ven en cada campo. */
  readonly mensajes: readonly string[];
  readonly formulario: RefObject<HTMLFormElement | null>;
}

/** El campo que muestra ese error: lo enlaza con `aria-describedby`. */
const campoCon = (formulario: HTMLFormElement | null, mensaje: string): HTMLElement | undefined =>
  [...(formulario?.querySelectorAll<HTMLElement>('[aria-describedby]') ?? [])].find((campo) =>
    (campo.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .some((id) => document.getElementById(id)?.textContent === mensaje),
  );

/**
 * Lista arriba del formulario lo que hay que corregir, con un enlace a cada campo: en el celular el campo con error
 * puede quedar fuera de la pantalla.
 */
export function ResumenErrores({ mensajes, formulario }: PropiedadesResumenErrores) {
  const titulo =
    mensajes.length === 1 ? 'Hay 1 dato por corregir' : `Hay ${mensajes.length} datos por corregir`;
  return (
    <Aviso tono="peligro" titulo={titulo}>
      <ul className="list-disc space-y-1 pl-5">
        {mensajes.map((mensaje) => (
          <li key={mensaje}>
            <button
              type="button"
              className="text-left align-top underline underline-offset-4"
              onClick={() => {
                campoCon(formulario.current, mensaje)?.focus();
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
