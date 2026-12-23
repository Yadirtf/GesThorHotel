import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import type { ErrorPago } from '../dominio/orden';
import { ERRORES } from './textos-pago';

export function AvisoErrorPago({
  error,
  detalle = ERRORES[error].detalle,
  children,
}: {
  readonly error: ErrorPago;
  readonly detalle?: string;
  readonly children?: ReactNode;
}) {
  return (
    <Aviso tono="peligro" titulo={ERRORES[error].titulo}>
      <p>{detalle}</p>
      {children ? <div className="mt-3">{children}</div> : null}
    </Aviso>
  );
}
