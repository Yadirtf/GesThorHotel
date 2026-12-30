import { useState } from 'react';

import { errorDeFechas, type Informe, type PeriodoPedido } from '../dominio/periodo';
import { useEspera } from './use-espera';

/**
 * Lo que hay en los campos. El periodo vive en la dirección, que se actualiza un instante después: si los campos la
 * siguieran, una fecha a medio escribir se borraría sola. Con fechas que aún no sirven no se aplica nada.
 * Al escribir se espera a que se detenga: cada fecha del camino pediría un informe, y son caros.
 */
export function usePeriodoEscrito(
  pedido: PeriodoPedido,
  informe: Informe,
  alCambiar: (pedido: PeriodoPedido) => void,
) {
  const actual = JSON.stringify(pedido);
  const [escrito, setEscrito] = useState(pedido);
  const [previo, setPrevio] = useState(actual);
  /** Lo que se envió a la dirección y todavía no llega. */
  const [enviado, setEnviado] = useState<string | null>(null);
  if (actual !== previo) {
    setPrevio(actual);
    if (enviado === null) setEscrito(pedido);
    else if (enviado === actual) setEnviado(null);
  }
  const espera = useEspera();
  const aplicar = (nuevo: PeriodoPedido, esperaMs = 0) => {
    setEscrito(nuevo);
    espera.cancelar();
    if (errorDeFechas(nuevo, informe)) return;
    if (esperaMs > 0) {
      espera.programar(() => {
        enviar(nuevo);
      }, esperaMs);
    } else enviar(nuevo);
  };
  const enviar = (nuevo: PeriodoPedido) => {
    const texto = JSON.stringify(nuevo);
    setEnviado(texto === actual ? null : texto);
    alCambiar(nuevo);
  };
  return { escrito, aplicar, aplicarYa: espera.yaMismo };
}
