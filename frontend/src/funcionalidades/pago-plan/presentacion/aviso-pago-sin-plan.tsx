import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import type { PagoSinPlan as Pago } from '../dominio/mi-plan';

const TEXTOS: Readonly<Record<Pago['resultado'], { titulo: string; detalle: string }>> = {
  rechazado: {
    titulo: 'Tu último pago no se aprobó',
    detalle: 'No recibimos dinero ni se activó ningún plan. Ábrelo para intentarlo otra vez.',
  },
  devuelto: {
    titulo: 'Tu último pago se devolvió',
    detalle: 'El plan de ese pago ya no está activo. Ábrelo para ver el detalle.',
  },
  'sin-usar': {
    titulo: 'Recibimos un pago que no activó nada',
    detalle: 'Tu hotel ya tenía un plan. Ábrelo para ver qué hacer con ese dinero.',
  },
};

/** Quien cerró la página antes de saber cómo terminó su pago lo ve en Mi plan (#82). */
export function PagoSinPlan({
  resultado,
  children,
}: {
  readonly resultado: Pago['resultado'];
  readonly children: ReactNode;
}) {
  const { titulo, detalle } = TEXTOS[resultado];
  return (
    <Aviso tono="advertencia" titulo={titulo}>
      <p>{detalle}</p>
      <div className="mt-3">{children}</div>
    </Aviso>
  );
}
