import type { ReactNode } from 'react';

import { Icono } from '@/compartido/ui/iconos';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { useAcceso } from '@/funcionalidades/acceso';

/** En Inicio, para quien recibe huéspedes. */
export function TarjetaHuespedesInicio({ enlace }: { readonly enlace: ReactNode }) {
  const estado = useAcceso();
  if (estado.estado !== 'listo' || !estado.puede('huespedes.gestionar')) return null;
  return (
    <Tarjeta
      aria-labelledby="titulo-tarjeta-huespedes"
      className="flex flex-wrap items-center gap-4"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-superficie-alterna text-primario">
        <Icono nombre="usuario" className="size-5" />
      </span>
      <div className="min-w-48 flex-1">
        <h2 id="titulo-tarjeta-huespedes" className="font-titulo text-subtitulo font-semibold">
          Huéspedes
        </h2>
        <p className="text-texto-suave">
          Busca o registra a quien llega. Sirve para todas tus sedes.
        </p>
      </div>
      {enlace}
    </Tarjeta>
  );
}
