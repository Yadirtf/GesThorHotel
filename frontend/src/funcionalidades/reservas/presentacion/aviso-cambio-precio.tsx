import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { CambioDePrecio } from './use-precio-dicho';

/** El precio cambió mientras se hablaba: nadie reserva con uno que el huésped no ha oído. */
export function AvisoCambioPrecio({
  cambio: { antes, ahora },
  antesDe = 'reservar',
  alDecirlo,
}: {
  readonly cambio: CambioDePrecio;
  readonly antesDe?: string;
  readonly alDecirlo: () => void;
}) {
  return (
    <div data-invalido="" tabIndex={-1} className="rounded-tarjeta">
      <Aviso tono="advertencia" titulo="El precio acaba de cambiar">
        <p>
          Antes {textoDinero(antes)}, ahora {textoDinero(ahora)}. Díselo antes de {antesDe}.
        </p>
        <Boton variante="secundario" className="mt-3" onClick={alDecirlo}>
          Ya se lo dije
        </Boton>
      </Aviso>
    </div>
  );
}
