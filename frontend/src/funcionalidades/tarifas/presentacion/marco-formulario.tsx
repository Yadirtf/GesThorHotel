import type { ReactNode } from 'react';

import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { AvisoDeFallo } from './aviso-error-tarifas';
import type { FormularioVivo } from './use-formulario-tarifas';

/** La tarjeta de un formulario de tarifas: por qué no se pudo, los campos y el botón siempre a la vista. */
export function MarcoFormulario({
  etiqueta,
  formulario,
  textoBoton,
  children,
}: {
  readonly etiqueta: string;
  readonly formulario: FormularioVivo;
  readonly textoBoton: string;
  readonly children: ReactNode;
}) {
  const { refFormulario, resultado, envio, guardando, enviar } = formulario;
  return (
    <Tarjeta aria-label={etiqueta} className="space-y-6 pb-0">
      <AvisoDeFallo resultado={resultado} clave={envio} conFormulario />
      <form ref={refFormulario} noValidate onSubmit={enviar} className="space-y-8">
        {children}
        <BarraAcciones fija className="pb-(--relleno-tarjeta)">
          <Boton type="submit" className="flex-1 sm:flex-none" cargando={guardando}>
            {guardando ? 'Guardando…' : textoBoton}
          </Boton>
        </BarraAcciones>
      </form>
    </Tarjeta>
  );
}
