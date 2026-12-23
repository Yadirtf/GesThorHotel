import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';
import { FichaBoton } from '@/compartido/ui/rejilla-fichas';
import { estilosTono } from '@/compartido/ui/tonos';

import type { EstadoLimpieza, HabitacionTablero } from '../dominio/estado-limpieza';
import { ASPECTO } from './textos-limpieza';

export const idFicha = (habitacionId: string) => `habitacion-${habitacionId}`;

export function MarcaEstado({
  estado,
  compacta = false,
}: {
  readonly estado: EstadoLimpieza;
  readonly compacta?: boolean;
}) {
  const { icono, texto } = ASPECTO[estado];
  return (
    <span className={cn('flex items-start gap-1.5 font-medium', compacta && 'text-detalle')}>
      <Icono nombre={icono} className="mt-[0.125em]" />
      <span className="min-w-0">{texto}</span>
    </span>
  );
}

/** Toda la ficha toma el color de su estado: de un vistazo se ve cómo va el piso. */
export function FichaLimpieza({
  habitacion,
  quien,
  guardando,
  sinGuardar,
  alAbrir,
}: {
  readonly habitacion: HabitacionTablero;
  /** Quién la limpia hoy, o que nadie la tiene; sin reparto, nada. */
  readonly quien?: string | undefined;
  readonly guardando: boolean;
  /** Su último cambio no llegó: sigue como estaba. */
  readonly sinGuardar: boolean;
  readonly alAbrir: (habitacion: HabitacionTablero) => void;
}) {
  const { habitacionId, numero, estado } = habitacion;
  const { texto, tono } = ASPECTO[estado];
  return (
    <FichaBoton
      id={idFicha(habitacionId)}
      titulo={numero}
      aria-label={`${numero}, ${guardando ? 'guardando' : texto}${quien ? `, ${quien}` : ''}${sinGuardar ? ', cambio sin guardar' : ''}`}
      aria-haspopup="dialog"
      aria-disabled={guardando || undefined}
      insignia={
        guardando ? (
          <span className="flex items-center gap-1.5 font-medium">
            <Icono nombre="cargando" className="motion-safe:animate-spin" />
            Guardando…
          </span>
        ) : (
          <>
            <MarcaEstado estado={estado} compacta />
            {quien ? <span className="text-detalle break-words">{quien}</span> : null}
            {sinGuardar ? (
              <span className="flex items-center gap-1.5 text-detalle font-semibold text-peligro-texto">
                <Icono nombre="alerta" />
                Sin guardar
              </span>
            ) : null}
          </>
        )
      }
      className={cn(estilosTono[tono].clases, 'min-h-20 border-current/25')}
      onClick={() => {
        if (!guardando) alAbrir(habitacion);
      }}
    />
  );
}
