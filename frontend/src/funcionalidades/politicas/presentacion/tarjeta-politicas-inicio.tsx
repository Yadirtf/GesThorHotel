import type { ReactNode } from 'react';

import { Icono } from '@/compartido/ui/iconos';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { useAcceso } from '@/funcionalidades/acceso';

/** En Inicio, para quien atiende reservas: lo que se le dice al huésped sobre horarios y cancelación. */
export function TarjetaPoliticasInicio({ enlace }: { readonly enlace: ReactNode }) {
  const estado = useAcceso();
  if (estado.estado !== 'listo' || !estado.puede('reservas.gestionar')) return null;
  return (
    <Tarjeta
      aria-labelledby="titulo-tarjeta-politicas"
      className="flex flex-wrap items-center gap-4"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-superficie-alterna text-primario">
        <Icono nombre="recibo" className="size-5" />
      </span>
      <div className="min-w-48 flex-1">
        <h2 id="titulo-tarjeta-politicas" className="font-titulo text-subtitulo font-semibold">
          Políticas
        </h2>
        <p className="text-texto-suave">
          Horarios, cancelación, niños y mascotas de {estado.sede?.nombre}.
        </p>
      </div>
      {enlace}
    </Tarjeta>
  );
}
