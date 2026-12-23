import type { ReactNode } from 'react';

import { textoDia } from '@/compartido/dominio/textos-tiempo';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { PlanContratado } from '../dominio/mi-plan';
import { Linea, nombrarModulos, SedesContratadas, type SedesHotel } from './detalle-contratado';

/** El plan del hotel, vigente o terminado, con sus fechas y lo que cubre. */
export function TarjetaMiPlan({
  plan: { nombre, estado, desde, ultimoDia, total, sedes },
  hotel,
  hoy,
  accion,
}: {
  readonly plan: PlanContratado;
  readonly hotel: SedesHotel;
  readonly hoy: string;
  /** Solo cuando el plan ya terminó. */
  readonly accion: ReactNode;
}) {
  const vigente = estado === 'vigente';
  const modulos = [...new Set(sedes.flatMap((s) => s.modulos))];
  return (
    <Tarjeta aria-labelledby="mi-plan" className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="mi-plan" className="min-w-0 font-titulo text-subtitulo font-semibold break-words">
          Plan {nombre}
        </h2>
        {vigente ? (
          <InsigniaEstado tono="exito">Activo hasta el {textoDia(ultimoDia, hoy)}</InsigniaEstado>
        ) : (
          <InsigniaEstado tono="neutro" icono="reloj">
            Terminó el {textoDia(ultimoDia, hoy)}
          </InsigniaEstado>
        )}
      </div>
      <dl className="space-y-1">
        <Linea nombre="Desde" valor={textoDia(desde, hoy)} />
        <Linea nombre="Pagaste" valor={`${textoDinero(total)} por un mes`} />
      </dl>
      <div className="border-t border-borde pt-3">
        <SedesContratadas sedes={sedes} hotel={hotel} />
      </div>
      {vigente ? (
        <p className="text-texto-suave">
          No se renueva solo ni se cobra sin que tú lo pagues. Cuando termine, podrás pagar otro mes
          aquí.
        </p>
      ) : (
        <div className="space-y-2 text-texto-suave">
          <p>Puedes seguir usando habitaciones, precios, reservas, huéspedes y limpieza.</p>
          {modulos.length > 0 ? (
            <p>Lo que registraste en {nombrarModulos(modulos)} se puede ver, pero no cambiar.</p>
          ) : null}
        </div>
      )}
      {vigente ? null : accion}
    </Tarjeta>
  );
}
