import type { ReactNode } from 'react';

import { Icono } from '@/compartido/ui/iconos';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { useAcceso } from '@/funcionalidades/acceso';

/** En Inicio, para el dueño y el administrador: el camino a los precios de la sede en la que trabajan. */
export function TarjetaTarifasInicio({ enlace }: { readonly enlace: ReactNode }) {
  const estado = useAcceso();
  if (estado.estado !== 'listo' || !estado.puede('tarifas.gestionar')) return null;
  return (
    <Tarjeta aria-labelledby="titulo-tarjeta-tarifas" className="flex flex-wrap items-center gap-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-superficie-alterna text-primario">
        <Icono nombre="etiqueta" className="size-5" />
      </span>
      <div className="min-w-48 flex-1">
        <h2 id="titulo-tarjeta-tarifas" className="font-titulo text-subtitulo font-semibold">
          Tarifas
        </h2>
        <p className="text-texto-suave">
          Precio de la noche y temporadas de {estado.sede?.nombre}.
        </p>
      </div>
      {enlace}
    </Tarjeta>
  );
}
