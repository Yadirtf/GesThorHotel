import type { ReactNode } from 'react';

import { Icono } from '@/compartido/ui/iconos';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { useAcceso } from '@/funcionalidades/acceso';

/**
 * En Inicio, para quien gestiona el equipo de la sede en la que trabaja: el camino a Tu equipo. Quien no
 * lo gestiona no la ve: no hay nada que pueda hacer ahí.
 */
export function TarjetaEquipoInicio({ enlace }: { readonly enlace: ReactNode }) {
  const estado = useAcceso();
  if (estado.estado !== 'listo' || !estado.puede('equipo.gestionar')) return null;
  return (
    <Tarjeta aria-labelledby="titulo-tarjeta-equipo" className="flex flex-wrap items-center gap-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-superficie-alterna text-primario">
        <Icono nombre="equipo" className="size-5" />
      </span>
      <div className="min-w-48 flex-1">
        <h2 id="titulo-tarjeta-equipo" className="font-titulo text-subtitulo font-semibold">
          Tu equipo
        </h2>
        <p className="text-texto-suave">Invita a tu personal y decide qué hace cada quien.</p>
      </div>
      {enlace}
    </Tarjeta>
  );
}
