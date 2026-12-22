import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import type { ErrorMiPin } from '../dominio/mi-pin';

/** Lo que no es de un campo. Los errores de un campo van debajo de él. */
export function AvisoErrorPin({
  error,
  titulo,
  children,
}: {
  readonly error: ErrorMiPin | null;
  readonly titulo: string;
  readonly children?: ReactNode;
}) {
  if (error === null || error.tipo === 'campos') return null;
  const detalle =
    error.tipo === 'rechazado'
      ? error.mensaje
      : error.tipo === 'sin-conexion'
        ? 'Revisa tu internet y vuelve a intentarlo.'
        : 'Vuelve a intentarlo en un momento.';
  return (
    <Aviso tono="peligro" titulo={titulo}>
      <p>{detalle}</p>
      {children}
    </Aviso>
  );
}
