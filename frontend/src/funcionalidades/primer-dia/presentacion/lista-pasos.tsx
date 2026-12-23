import type { ReactNode } from 'react';

import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';

import { esOpcional, type EstadoPaso, type Paso, siguiente } from '../dominio/pasos';
import { BOTON, NOMBRE, textoHecho, textoPendiente } from './textos-pasos';

/** Lleva a la pantalla real de cada paso. `principal`: el que toca ahora. */
export type EnlaceDePaso = (paso: Paso, texto: string, principal: boolean) => ReactNode;

/** Los pasos en orden, con el que toca desplegado. Un solo botón principal. */
export function ListaPasos({
  pasos,
  enlace,
}: {
  readonly pasos: readonly EstadoPaso[];
  readonly enlace: EnlaceDePaso;
}) {
  const toca = siguiente(pasos)?.paso;
  return (
    <ol className="space-y-5">
      {pasos.map((paso, i) => (
        <li key={paso.paso} className="flex gap-3">
          <span
            aria-hidden="true"
            className={cn(
              'grid size-8 shrink-0 place-items-center rounded-full border text-detalle font-semibold tabular-nums',
              paso.hecho
                ? 'border-transparent bg-superficie-alterna text-primario'
                : 'border-borde-control text-texto-suave',
              paso.paso === toca && 'border-primario text-primario',
            )}
          >
            {paso.hecho ? <Icono nombre="check" className="size-4" /> : i + 1}
          </span>
          <DetallePaso paso={paso} toca={paso.paso === toca} enlace={enlace} />
        </li>
      ))}
    </ol>
  );
}

function DetallePaso({
  paso,
  toca,
  enlace,
}: {
  readonly paso: EstadoPaso;
  readonly toca: boolean;
  readonly enlace: EnlaceDePaso;
}) {
  const bloqueado = paso.paso === 'precios' && paso.bloqueado;
  return (
    <div className="min-w-0 flex-1 space-y-1 pt-0.5">
      <p className={cn('font-semibold', !toca && !paso.hecho && 'font-medium')}>
        {NOMBRE[paso.paso]}
        {esOpcional(paso) ? (
          <span className="font-normal text-texto-suave"> · opcional</span>
        ) : null}
        <span className="sr-only">{paso.hecho ? ': listo' : ': pendiente'}</span>
      </p>
      {paso.hecho || toca || bloqueado ? (
        <p className="break-words text-texto-suave">
          {paso.hecho ? textoHecho(paso) : textoPendiente(paso)}
        </p>
      ) : null}
      {paso.hecho || bloqueado ? null : (
        <div className={cn(toca && 'pt-2 [&>*]:w-full sm:[&>*]:w-auto')}>
          {enlace(paso.paso, BOTON[paso.paso], toca)}
        </div>
      )}
    </div>
  );
}
