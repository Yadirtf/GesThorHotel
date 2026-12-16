import type { ReactNode } from 'react';

import { Icono } from '@/compartido/ui/iconos';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { useAcceso } from '@/funcionalidades/acceso';

/** En Inicio, solo para el dueño: el camino a Tus sedes. Quien no las gestiona no la ve. */
export function TarjetaSedesInicio({ enlace }: { readonly enlace: ReactNode }) {
  const estado = useAcceso();
  if (estado.estado !== 'listo' || !estado.puede('sedes.gestionar')) return null;
  return (
    <Tarjeta aria-labelledby="titulo-tarjeta-sedes" className="flex flex-wrap items-center gap-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-superficie-alterna text-primario">
        <Icono nombre="sede" className="size-5" />
      </span>
      <div className="min-w-48 flex-1">
        <h2 id="titulo-tarjeta-sedes" className="font-titulo text-subtitulo font-semibold">
          Tus sedes
        </h2>
        <p className="text-texto-suave">Agrega una sede o completa su municipio y su RNT.</p>
      </div>
      {enlace}
    </Tarjeta>
  );
}
