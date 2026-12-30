import { type Medio, medioEnFrase } from '@/compartido/dominio/medios-pago';
import { Casilla } from '@/compartido/ui/casilla';

import { PUEDEN_IR_EN_CONTRA } from '../dominio/conteo';
import { Plegable } from '@/compartido/ui/plegable';

/** Raro, pero pasa: solo hubo una devolución por ese medio, y el total queda en contra. */
export function MediosEnContra({
  enContra,
  alCambiar,
}: {
  readonly enContra: ReadonlySet<Medio>;
  readonly alCambiar: (medio: Medio, contra: boolean) => void;
}) {
  return (
    <Plegable resumen="¿Devolviste más de lo que recibiste por un medio?">
      <p className="text-texto-suave">Marca cuál y escribe la diferencia en su campo, arriba.</p>
      {PUEDEN_IR_EN_CONTRA.map((medio) => (
        <Casilla
          key={medio}
          etiqueta={`Devolví más por ${medioEnFrase(medio)}`}
          checked={enContra.has(medio)}
          onChange={({ target }) => {
            alCambiar(medio, target.checked);
          }}
        />
      ))}
    </Plegable>
  );
}
