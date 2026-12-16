import type { ReactNode } from 'react';

import { Icono, type NombreIcono } from './iconos';

export interface PuntoMarca {
  readonly icono: NombreIcono;
  readonly titulo: string;
  readonly texto: string;
}

export interface PropiedadesDisposicionAcceso {
  /** Frase de marca del panel lateral. */
  readonly lema: string;
  /** Tres razones como máximo: lo que gana el hotel, no las funciones del sistema. */
  readonly puntos: readonly PuntoMarca[];
  readonly children: ReactNode;
}

/**
 * Pantallas de acceso (registro, entrar, recuperar). En escritorio: panel de marca fijo a la izquierda y
 * el formulario a la derecha. En el celular el panel desaparece: ahí solo estorba entre la persona y
 * el formulario.
 */
export function DisposicionAcceso({ lema, puntos, children }: PropiedadesDisposicionAcceso) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
      <aside className="relative hidden overflow-hidden rounded-panel bg-marca p-10 text-sobre-marca lg:sticky lg:top-[calc(var(--alto-barra)+1.5rem)] lg:flex lg:min-h-[min(36rem,calc(100dvh-var(--alto-barra)-3rem))] lg:gap-10 lg:max-h-[calc(100dvh-var(--alto-barra)-3rem)] lg:flex-col lg:justify-between">
        <Ornamento />
        <p className="relative font-titulo text-titulo font-medium text-balance">{lema}</p>
        <ul className="relative space-y-6">
          {puntos.map((punto) => (
            <li key={punto.titulo} className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sobre-marca/10 text-acento">
                <Icono nombre={punto.icono} />
              </span>
              <div>
                <p className="font-semibold">{punto.titulo}</p>
                <p className="text-detalle text-sobre-marca-suave">{punto.texto}</p>
              </div>
            </li>
          ))}
        </ul>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Arcos concéntricos que evocan una puerta o una llave: dan textura al panel sin imagen que cargar. */
function Ornamento() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 400"
      className="pointer-events-none absolute -top-24 -right-24 size-96 text-sobre-marca opacity-[0.07]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      {[60, 100, 140, 180].map((r) => (
        <circle key={r} cx="200" cy="200" r={r} />
      ))}
    </svg>
  );
}
