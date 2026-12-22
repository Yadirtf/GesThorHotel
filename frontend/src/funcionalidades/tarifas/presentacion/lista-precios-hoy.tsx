import type { ReactNode } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { precioDeHoy } from '../dominio/tarifas';
import type { TarifasListas } from './con-tarifas';

/** Lo que se le dice a quien pregunta «¿cuánto vale?»: el precio de esta noche, ya con la temporada. */
export function ListaPreciosHoy({
  tarifas,
  tipos,
  enlaceCambiar,
}: TarifasListas & { readonly enlaceCambiar: ReactNode }) {
  return (
    <section aria-labelledby="titulo-precios-hoy" className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-precios-hoy" className="font-titulo text-subtitulo font-semibold">
          Precio de esta noche
        </h2>
        {enlaceCambiar}
      </div>
      <Tarjeta aria-label="Precios de esta noche por tipo de habitación" className="py-2">
        <ul className="divide-y divide-borde">
          {tipos.map(({ tipoId, nombre }) => {
            const { precio, normal } = precioDeHoy(tarifas, tipoId);
            return (
              <li key={tipoId} className="flex items-baseline justify-between gap-4 py-3">
                <span className="min-w-0 break-words">{nombre}</span>
                <span className="shrink-0 text-right">
                  {precio ? (
                    <span className="text-subtitulo font-semibold tabular-nums">
                      {textoDinero(precio)}
                    </span>
                  ) : (
                    <span className="text-texto-suave">Sin precio</span>
                  )}
                  {normal ? (
                    <span className="block text-detalle text-texto-suave tabular-nums">
                      Normal: {textoDinero(normal)}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </Tarjeta>
      <p className="text-detalle text-texto-suave">
        Por habitación y por noche, con impuestos incluidos.
      </p>
    </section>
  );
}
