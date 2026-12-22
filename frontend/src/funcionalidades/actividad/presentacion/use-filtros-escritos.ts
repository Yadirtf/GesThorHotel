import { useState } from 'react';

import { errorDeFechas, type Filtros } from '../dominio/filtros';

/**
 * Lo que hay en los campos. Los filtros viven en la dirección, que se actualiza un instante después: si los campos la
 * siguieran, una fecha a medio escribir se borraría sola. Con fechas que aún no sirven no se aplica nada.
 */
export function useFiltrosEscritos(filtros: Filtros, alCambiar: (filtros: Filtros) => void) {
  const actual = JSON.stringify(filtros);
  const [escritos, setEscritos] = useState(filtros);
  const [previo, setPrevio] = useState(actual);
  /** Lo que se envió a la dirección y todavía no llega. */
  const [enviado, setEnviado] = useState<string | null>(null);
  if (actual !== previo) {
    setPrevio(actual);
    if (enviado === null) setEscritos(filtros);
    else if (enviado === actual) setEnviado(null);
  }
  const aplicar = (nuevos: Filtros) => {
    setEscritos(nuevos);
    if (errorDeFechas(nuevos)) return;
    const texto = JSON.stringify(nuevos);
    setEnviado(texto === actual ? null : texto);
    alCambiar(nuevos);
  };
  return { escritos, aplicar };
}
