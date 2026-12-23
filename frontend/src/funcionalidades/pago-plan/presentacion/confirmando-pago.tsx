import type { ReactNode } from 'react';

import { EstadoEnVivo } from '@/compartido/ui/estado-en-vivo';

import type { OrdenViva } from './use-orden';

/** La espera después de pagar: dice si se sigue preguntando y qué hacer si tarda. */
export function ConfirmandoPago({
  vivo: { pausada, atrasada, tarda, consultando, revisar },
  sinPago,
  enlaceOtraVez,
}: {
  readonly vivo: OrdenViva;
  /** Wompi todavía no conoce ningún pago: quizá no se terminó. */
  readonly sinPago: boolean;
  readonly enlaceOtraVez: ReactNode;
}) {
  const texto = atrasada
    ? pausada
      ? 'No pudimos revisar. Mira tu internet.'
      : 'Sin conexión. Seguimos intentando.'
    : pausada
      ? 'Dejamos de revisar solos.'
      : 'Revisando con Wompi…';
  return (
    <div className="space-y-2">
      <EstadoEnVivo
        situacion={atrasada ? 'atrasado' : pausada ? 'pausa' : 'cargando'}
        texto={texto}
        {...(pausada
          ? { accion: { texto: consultando ? 'Revisando…' : 'Revisar ahora', alTocar: revisar } }
          : {})}
      />
      <p className="text-texto-suave">
        Puedes cerrar esta página. Para ver cómo quedó, guarda este enlace y ábrelo después. Con PSE
        puede tardar más.
      </p>
      {tarda && sinPago ? <p>¿No terminaste de pagar? {enlaceOtraVez}</p> : null}
    </div>
  );
}
