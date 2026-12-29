import { useState } from 'react';

import type { Folio, PedidoDeAnulacion } from '../dominio/folio';
import { anuladoEn } from '../dominio/intento';
import { useServicioFolios } from './contexto-folios';
import { useAnotar } from './use-anotar';
import type { Cuenta } from './use-cuenta';

/** Anular un renglón: cuál, y retomarlo si no se supo si quedó (#87). */
export function useAnulacion(cuenta: Cuenta, folio: Folio) {
  const servicio = useServicioFolios();
  const anular = useAnotar<PedidoDeAnulacion>(cuenta, 'anular', servicio.anular, anuladoEn);
  const [elegido, setElegido] = useState<string | null>(null);
  // Al volver a la página, el que quedó sin saberse.
  const suId = anular.intento?.pedido.movimientoId ?? elegido ?? anular.hecho?.movimientoId;
  return {
    anular,
    /** El renglón que se está anulando o que se acaba de anular. */
    porAnular: folio.movimientos.find(({ id }) => id === suId) ?? null,
    elegirPorAnular: (id: string) => {
      // Hasta saber si quedó la anterior no se empieza otra: se retoma esa.
      anular.abrir(id !== suId);
      if (!anular.duda && !anular.enviando) setElegido(id);
    },
  };
}
