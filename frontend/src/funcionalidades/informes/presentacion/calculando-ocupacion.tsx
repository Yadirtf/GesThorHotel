import { Esqueleto } from '@/compartido/ui/esqueleto';

import { DemoraInforme } from './avisos-informe';

/** Con la forma de lo que viene: dos tarjetas de cifras y la de la gráfica. */
export function CalculandoOcupacion() {
  return (
    <div className="space-y-3">
      <DemoraInforme />
      <div
        aria-busy="true"
        aria-label="Calculando la ocupación…"
        role="status"
        className="space-y-4"
      >
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Esqueleto className="h-128 rounded-tarjeta lg:h-88" />
          <Esqueleto className="h-96 rounded-tarjeta lg:h-88" />
        </div>
        <Esqueleto className="h-80 rounded-tarjeta" />
      </div>
    </div>
  );
}
