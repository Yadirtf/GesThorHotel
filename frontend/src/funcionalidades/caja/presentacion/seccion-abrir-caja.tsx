import { useEffect, useRef } from 'react';

import { CampoBase } from './campo-base';
import type { AbrirCaja } from './use-abrir-caja';

/** Dentro de otro formulario: sin caja abierta no se registra dinero, y se abre ahí mismo. */
export function SeccionAbrirCaja({
  abrir,
  ayuda,
  pendiente,
}: {
  readonly abrir: AbrirCaja;
  readonly ayuda: string;
  readonly pendiente: string;
}) {
  const seccion = useRef<HTMLDivElement>(null);
  // Es lo único que falta: se puede escribir de una vez.
  useEffect(() => {
    seccion.current?.querySelector('input')?.focus();
  }, []);
  return (
    <div
      ref={seccion}
      className="space-y-5 rounded-tarjeta border border-borde bg-superficie-alterna p-4"
    >
      <CampoBase
        {...{ abrir, pendiente }}
        ayuda={`${ayuda} Al terminar el turno la cierras en Caja.`}
      />
    </div>
  );
}
