import { CampoBase } from './campo-base';
import type { AbrirCaja } from './use-abrir-caja';

/** Dentro de otro formulario: sin caja abierta no se registra dinero, y se abre ahí mismo. */
export function SeccionAbrirCaja({
  abrir,
  antesDe,
}: {
  readonly abrir: AbrirCaja;
  /** «recibir este pago». */
  readonly antesDe: string;
}) {
  return (
    <div className="space-y-5 rounded-tarjeta border border-borde bg-superficie-alterna p-4">
      <CampoBase
        abrir={abrir}
        ayuda={`Lo que había en el cajón antes de ${antesDe}. Si no había nada, escribe 0. Al terminar el turno la cierras en Caja.`}
      />
    </div>
  );
}
