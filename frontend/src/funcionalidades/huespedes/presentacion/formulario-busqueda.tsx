import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';

import { AvisoDeFallo, erroresDe } from './aviso-error-huespedes';
import type { useBusqueda } from './use-busqueda';

/** El número que dice el huésped, y por qué no se pudo buscar. */
export function FormularioBusqueda({
  busqueda: { refFormulario, texto, resultado, buscando, envio, escribir, buscar },
  autoFocus = false,
  secundario = false,
  otraForma,
}: {
  readonly busqueda: ReturnType<typeof useBusqueda>;
  readonly autoFocus?: boolean;
  /** Dentro de otra tarea, «Buscar» no es la acción principal de la pantalla. */
  readonly secundario?: boolean;
  /** Otra manera de decir quién es, al lado de «Buscar». */
  readonly otraForma?: ReactNode;
}) {
  return (
    <>
      <AvisoDeFallo resultado={resultado} clave={envio} conFormulario />
      <form ref={refFormulario} noValidate role="search" onSubmit={buscar} className="space-y-4">
        <Campo
          etiqueta="Documento o celular"
          ayuda="El número completo, con o sin puntos."
          autoComplete="off"
          autoFocus={autoFocus}
          onFocus={(e) => {
            e.target.select();
          }}
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={40}
          value={texto}
          error={resultado ? erroresDe(resultado).texto : undefined}
          onChange={(e) => {
            escribir(e.target.value);
          }}
        />
        <div className="flex flex-col gap-3 sm:flex-row">
          <Boton
            type="submit"
            variante={secundario ? 'secundario' : 'primario'}
            cargando={buscando}
          >
            {buscando ? 'Buscando…' : 'Buscar'}
          </Boton>
          {otraForma}
        </div>
      </form>
    </>
  );
}
