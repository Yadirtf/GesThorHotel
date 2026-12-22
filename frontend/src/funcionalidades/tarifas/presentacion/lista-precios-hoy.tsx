import type { ReactNode } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { ajustarACapacidad } from '../dominio/precio-por-personas';
import { precioDeHoy, type Tarifas, type Tipo } from '../dominio/tarifas';
import type { TarifasListas } from './con-tarifas';
import { paraCuantas, renglonesPersonas } from './textos-personas';

function PrecioDeHoy({
  tarifas,
  tipo: { tipoId, nombre, capacidad },
}: {
  readonly tarifas: Tarifas;
  readonly tipo: Tipo;
}) {
  const { rige, normal } = precioDeHoy(tarifas, tipoId);
  const renglones = rige ? renglonesPersonas(rige, capacidad) : [];
  return (
    <li className="py-3">
      <div className="flex items-baseline justify-between gap-4">
        <span className="min-w-0 break-words">{nombre}</span>
        {rige ? (
          <span className="shrink-0 text-subtitulo font-semibold tabular-nums">
            {textoDinero(ajustarACapacidad(rige, capacidad).precio)}
          </span>
        ) : (
          <span className="shrink-0 text-texto-suave">Sin precio</span>
        )}
      </div>
      {renglones.map((renglon) => (
        <p key={renglon} className="text-detalle text-texto-suave tabular-nums">
          {renglon}
        </p>
      ))}
      {normal ? (
        <p className="text-detalle text-texto-suave tabular-nums">
          Normal: {textoDinero(ajustarACapacidad(normal, capacidad).precio)}
          {paraCuantas(normal, capacidad)}
        </p>
      ) : null}
    </li>
  );
}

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
          {tipos.map((tipo) => (
            <PrecioDeHoy key={tipo.tipoId} tarifas={tarifas} tipo={tipo} />
          ))}
        </ul>
      </Tarjeta>
      <p className="text-detalle text-texto-suave">
        Por habitación y por noche, con impuestos incluidos.
      </p>
    </section>
  );
}
