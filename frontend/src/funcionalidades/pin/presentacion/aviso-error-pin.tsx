import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorMiPin } from '../dominio/mi-pin';

/** Lo que no es de un campo. Los errores de un campo van debajo de él. */
export function AvisoErrorPin({
  error,
  titulo,
  enfocado = false,
  children,
}: {
  readonly error: ErrorMiPin | null;
  readonly titulo: string;
  /** Responde a un botón: toma el foco, porque en el celular puede quedar fuera de la vista. */
  readonly enfocado?: boolean;
  readonly children?: ReactNode;
}) {
  if (error === null || error.tipo === 'campos') return null;
  const detalle =
    error.tipo === 'rechazado'
      ? error.mensaje
      : error.tipo === 'sin-conexion'
        ? 'Revisa tu internet y vuelve a intentarlo.'
        : 'Vuelve a intentarlo en un momento.';
  const aviso = (
    <Aviso tono="peligro" titulo={titulo}>
      <p>{detalle}</p>
      {children}
    </Aviso>
  );
  return enfocado ? <ZonaEnfocada>{aviso}</ZonaEnfocada> : aviso;
}
