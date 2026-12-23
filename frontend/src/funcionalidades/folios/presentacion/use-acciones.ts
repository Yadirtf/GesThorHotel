import { useState } from 'react';

import type { Folio, Movimiento, PedidoDeAnulacion } from '../dominio/folio';
import { anuladoEn } from '../dominio/intento';
import { useServicioFolios } from './contexto-folios';
import { useAnotar } from './use-anotar';
import type { Cuenta } from './use-cuenta';

/** Lo que se le puede hacer a la cuenta: una cosa a la vez, y el aviso es de la última. */
export function useAcciones(cuenta: Cuenta, folio: Folio) {
  const servicio = useServicioFolios();
  const consumo = useAnotar(cuenta, servicio.cargarConsumo);
  const pago = useAnotar(cuenta, servicio.registrarPago);
  const anular = useAnotar<PedidoDeAnulacion>(cuenta, servicio.anular, anuladoEn);
  const [anuladoId, setAnuladoId] = useState<string | null>(null);
  const [deAntes, setDeAntes] = useState<Movimiento | null>(null);
  const porAnular = folio.movimientos.find(({ id }) => id === anuladoId) ?? null;
  const olvidar = () => {
    for (const accion of [consumo, pago, anular]) accion.olvidarHecho();
  };
  const abrirConsumo = () => {
    olvidar();
    setDeAntes(null);
    consumo.abrir();
  };
  const abrirPago = () => {
    olvidar();
    setDeAntes(null);
    pago.abrir();
  };
  return {
    ...{ consumo, pago, anular, abrirConsumo, abrirPago },
    /** El renglón que se está anulando o que se acaba de anular. */
    porAnular,
    /** Lo anulado que se está volviendo a anotar bien. */
    deAntes,
    abrirAnular: ({ id }: Movimiento) => {
      olvidar();
      anular.abrir(id !== anuladoId);
      setAnuladoId(id);
    },
    /** Sin olvidar la anulación: si vuelve sin anotarlo, el atajo sigue ahí. */
    corregir: (anulado: Movimiento) => {
      const accion = anulado.tipo === 'pago' ? pago : consumo;
      for (const otra of [consumo, pago]) otra.olvidarHecho();
      setDeAntes(anulado);
      accion.abrir();
    },
  };
}
export type Acciones = ReturnType<typeof useAcciones>;
