import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';

import type { Cierre } from '../dominio/cierre';
import type { Marca } from '../dominio/marcas';
import { EN_DUDA, textoEstado, verboCerrar } from './textos-cierre';
import type { Cerrar } from './use-cerrar';

/** Siempre a la vista. Mientras no se sepa si se cerró, lo único que ofrece es reintentar lo mismo. */
export function BarraCerrar({
  cierre,
  marcas,
  cerrar: { enDuda, enviando, enEspera, preguntar },
}: {
  readonly cierre: Cierre;
  readonly marcas: readonly Marca[];
  readonly cerrar: Cerrar;
}) {
  const dias = enEspera ?? cierre.porCerrar;
  if (!dias) return null;
  return (
    <BarraAcciones
      fija
      className="mx-0 px-4"
      estado={enDuda ? EN_DUDA.titulo : textoEstado(marcas.length, cierre)}
    >
      <Boton
        className="w-full sm:w-auto"
        cargando={enviando}
        onClick={() => {
          preguntar({ desde: dias.desde, hasta: dias.hasta, marcas });
        }}
      >
        {enDuda ? 'Reintentar' : verboCerrar(dias)}
      </Boton>
    </BarraAcciones>
  );
}
