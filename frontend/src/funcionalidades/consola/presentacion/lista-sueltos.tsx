import type { ReactNode } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { EstadoOferta } from '../dominio/oferta-editable';
import { estaEnCamino, nombreModulo } from './textos-consola';

export function ListaSueltos({
  estado: { borrador },
  enlaceSueltos,
}: {
  readonly enlaceSueltos: ReactNode;
  readonly estado: EstadoOferta;
}) {
  return (
    <section aria-labelledby="titulo-sueltos" className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-sueltos" className="font-titulo text-subtitulo font-semibold">
          Módulos aparte
        </h2>
        {enlaceSueltos}
      </div>
      <p className="text-texto-suave">Lo que un hotel puede sumar a un plan que no lo trae.</p>
      {borrador.sueltos.length > 0 ? (
        <Tarjeta aria-label="Precios de los módulos aparte">
          <ul className="space-y-2">
            {borrador.sueltos.map(({ modulo, precio }) => (
              <li key={modulo} className="flex flex-wrap justify-between gap-x-4">
                <span>
                  {nombreModulo(modulo)}
                  {estaEnCamino({ modulos: [modulo] }) ? (
                    <span className="text-texto-suave"> (en camino)</span>
                  ) : null}
                </span>
                <span className="tabular-nums">{textoDinero(precio)} al mes por sede</span>
              </li>
            ))}
          </ul>
        </Tarjeta>
      ) : (
        <p>Hoy ninguno se vende aparte.</p>
      )}
    </section>
  );
}
