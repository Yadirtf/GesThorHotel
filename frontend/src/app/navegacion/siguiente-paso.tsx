import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { type EstadoAcceso, useAcceso } from '@/funcionalidades/acceso';
import { EnlaceSiguiente, type Paso, type QuienPrepara } from '@/funcionalidades/primer-dia';

/** Quién prepara el hotel, o null si no le toca (#91). */
export function quienPrepara(estado: EstadoAcceso): QuienPrepara | null {
  if (estado.estado !== 'listo' || !estado.sede) return null;
  const { sede, acceso } = estado;
  const puede = (permiso: string) => sede.permisos.some((p) => p === permiso);
  if (!puede('habitaciones.gestionar') || !puede('tarifas.gestionar')) return null;
  return {
    sede,
    miembroId: acceso.miembroId,
    esDueno: puede('sedes.gestionar') && puede('equipo.gestionar'),
  };
}

const FORMULARIO = {
  sede: '/sedes',
  habitaciones: '/habitaciones/agregar',
  precios: '/tarifas/precios',
  equipo: '/equipo/invitar',
} as const;

/** Desde Inicio, a hacer cada paso. Las habitaciones van a su pantalla, que explica los tipos y ofrece Excel. */
export function EnlaceDePaso({
  paso,
  sedeId,
  className,
  children,
}: {
  readonly paso: Paso;
  readonly sedeId: string;
  readonly className: string;
  readonly children: ReactNode;
}) {
  return paso === 'sede' ? (
    <Link to="/sedes/$sedeId" params={{ sedeId }} className={className}>
      {children}
    </Link>
  ) : (
    <Link to={paso === 'habitaciones' ? '/habitaciones' : FORMULARIO[paso]} className={className}>
      {children}
    </Link>
  );
}

/** Al terminar un paso, directo al formulario del que sigue; si no se está preparando el hotel, el enlace de siempre. */
export function SiguientePaso({
  tras,
  className,
  habitual,
  alCompletar,
}: {
  readonly tras: Paso;
  readonly className: string;
  readonly habitual: ReactNode;
  readonly alCompletar?: ReactNode;
}) {
  const quien = quienPrepara(useAcceso());
  if (!quien) return habitual;
  return (
    <EnlaceSiguiente
      {...quien}
      tras={tras}
      habitual={habitual}
      {...(alCompletar === undefined ? {} : { alCompletar })}
      enlace={(paso, texto) => (
        <Link to={FORMULARIO[paso]} className={className}>
          {texto}
        </Link>
      )}
    />
  );
}
