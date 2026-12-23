import type { ReactNode } from 'react';

import { Tarjeta } from '@/compartido/ui/tarjeta';

import { compararOfertas } from '../dominio/cambios';
import type { EstadoOferta } from '../dominio/oferta-editable';
import { textoFecha, textoSinPublicar } from './textos-consola';

/** Qué ven hoy los hoteles y cuánto falta por publicar. */
export function EstadoPublicacion({
  estado: { borrador, publicada },
  enlaceRevisar,
  enlaceVerlos,
}: {
  readonly enlaceRevisar: ReactNode;
  readonly enlaceVerlos: ReactNode;
  readonly estado: EstadoOferta;
}) {
  const cambios = compararOfertas(publicada?.oferta ?? null, borrador).length;
  return (
    <Tarjeta
      aria-label="Publicación"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3"
    >
      <div>
        <p className="font-semibold">
          {publicada
            ? cambios > 0
              ? textoSinPublicar(cambios)
              : 'Todo está publicado'
            : 'Sin publicar: nadie ve precios todavía'}
        </p>
        <p className="text-texto-suave">
          {publicada && !publicada.oferta
            ? 'Lo publicado usa módulos que ya no existen y los hoteles no ven precios. Publica otra vez.'
            : publicada
              ? `Última publicación: ${textoFecha(publicada.publicadaEn)}`
              : 'Te dejamos planes recomendados. Ajústalos y publícalos cuando quieras.'}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        {publicada?.oferta ? enlaceVerlos : null}
        {cambios > 0 ? enlaceRevisar : null}
      </div>
    </Tarjeta>
  );
}
