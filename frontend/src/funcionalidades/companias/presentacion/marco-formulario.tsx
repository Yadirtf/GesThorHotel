import type { ReactNode } from 'react';

import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { ResumenErrores } from '@/compartido/ui/resumen-errores';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { ErrorCompanias } from '../dominio/companias';
import { AvisoDeFallo, erroresDe } from './aviso-error-companias';
import type { useFormularioCompania } from './use-formulario-compania';

/** La tarjeta del formulario: por qué no se pudo, los campos y el botón siempre a la vista. */
export function MarcoFormulario({
  formulario: { refFormulario, errores, resultado, envio, guardando, enviar },
  textoBoton,
  accionDeError,
  children,
}: {
  readonly formulario: Pick<
    ReturnType<typeof useFormularioCompania<unknown>>,
    'refFormulario' | 'errores' | 'resultado' | 'envio' | 'guardando' | 'enviar'
  >;
  readonly textoBoton: string;
  readonly accionDeError: (error: ErrorCompanias) => ReactNode;
  readonly children: ReactNode;
}) {
  // Solo los del último envío: los que se ven al salir de un campo ya están a la vista.
  const enviados = erroresDe(resultado);
  const mensajes = Object.entries(errores).flatMap(([campo, m]) => (enviados[campo] ? [m] : []));
  return (
    <Tarjeta aria-label="Datos de la empresa" className="space-y-6 pb-0">
      <AvisoDeFallo resultado={resultado} clave={envio} accion={accionDeError} conFormulario />
      {/* Uno solo ya queda enfocado. */}
      {mensajes.length > 1 ? (
        <ResumenErrores mensajes={mensajes} formulario={refFormulario} />
      ) : null}
      <form ref={refFormulario} noValidate onSubmit={enviar} className="space-y-8">
        {children}
        <BarraAcciones fija className="pb-(--relleno-tarjeta)">
          <Boton
            type="submit"
            className="h-auto min-w-0 flex-1 py-2 whitespace-normal sm:flex-none"
            cargando={guardando}
          >
            {guardando ? 'Guardando…' : textoBoton}
          </Boton>
        </BarraAcciones>
      </form>
    </Tarjeta>
  );
}
