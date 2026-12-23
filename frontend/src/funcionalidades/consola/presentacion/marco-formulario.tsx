import type { ReactNode } from 'react';

import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { AvisoError } from './aviso-error';
import type { FormularioConsola } from './use-formulario-consola';

export function MarcoFormulario<E>({
  etiqueta,
  formulario: { refFormulario, error, intento, guardando, guardarEncima, enviar },
  children,
}: {
  readonly etiqueta: string;
  readonly formulario: FormularioConsola<E>;
  readonly children: ReactNode;
}) {
  return (
    <Tarjeta aria-label={etiqueta} className="space-y-6 pb-0">
      {error ? (
        <AvisoError error={error} clave={intento}>
          <p>
            Lo que escribiste sigue aquí.
            {error.tipo === 'cambio'
              ? ' Si lo guardas, solo cambia lo que tocaste; lo demás queda como en la otra pestaña.'
              : null}
          </p>
          {error.tipo === 'cambio' ? (
            <Boton
              variante="secundario"
              className="mt-3 max-w-full py-2 whitespace-normal"
              cargando={guardando}
              onClick={guardarEncima}
            >
              Guardar lo que escribí aquí
            </Boton>
          ) : null}
        </AvisoError>
      ) : null}
      <form ref={refFormulario} noValidate onSubmit={enviar} className="space-y-8">
        {/* Lo que se escribiera mientras guarda se perdería al salir. */}
        <div inert={guardando} className="space-y-8">
          {children}
        </div>
        <BarraAcciones
          fija
          className="pb-(--relleno-tarjeta)"
          estado="Nadie lo ve hasta que publiques."
        >
          <Boton type="submit" className="flex-1 sm:flex-none" cargando={guardando}>
            {guardando ? 'Guardando…' : 'Guardar en el borrador'}
          </Boton>
        </BarraAcciones>
      </form>
    </Tarjeta>
  );
}
