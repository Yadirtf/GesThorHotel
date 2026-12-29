import { useEffect, useState } from 'react';

import { type PedidoDeReparto, repartidoEn } from '../dominio/cuentas';
import { debe, type Folio, type Movimiento, type PedidoDeAnulacion } from '../dominio/folio';
import { anotadoEn, anuladoEn } from '../dominio/intento';
import { useServicioFolios } from './contexto-folios';
import { useAnotar } from './use-anotar';
import type { Cuenta } from './use-cuenta';

/**
 * Lo que se le puede hacer a la cuenta: una cosa a la vez, y el aviso es de la última. `alAbrirPago`: se llegó a registrar un pago,
 * y se avisa al abrirlo.
 */
export function useAcciones(cuenta: Cuenta, folio: Folio, alAbrirPago: (() => void) | null) {
  const servicio = useServicioFolios();
  const consumo = useAnotar(cuenta, 'consumo', servicio.cargarConsumo, anotadoEn);
  const pago = useAnotar(
    cuenta,
    'pago',
    servicio.registrarPago,
    anotadoEn,
    alAbrirPago !== null && debe(folio),
  );
  const devolucion = useAnotar(cuenta, 'devolucion', servicio.registrarDevolucion, anotadoEn);
  useEffect(() => {
    alAbrirPago?.();
  }, [alAbrirPago]);
  const anular = useAnotar<PedidoDeAnulacion>(cuenta, 'anular', servicio.anular, anuladoEn);
  const dividir = useAnotar<PedidoDeReparto>(cuenta, 'dividir', servicio.repartir, repartidoEn);
  const [anuladoId, setAnuladoId] = useState<string | null>(null);
  const [deAntes, setDeAntes] = useState<Movimiento | null>(null);
  // Al volver a la página, el que quedó sin saberse.
  const suId = anular.intento?.pedido.movimientoId ?? anuladoId ?? anular.hecho?.movimientoId;
  const porAnular = folio.movimientos.find(({ id }) => id === suId) ?? null;
  const olvidar = () => {
    for (const accion of [consumo, pago, devolucion, anular, dividir]) accion.olvidarHecho();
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
  const abrirDevolucion = () => {
    olvidar();
    setDeAntes(null);
    devolucion.abrir();
  };
  return {
    ...{ devolucion, abrirDevolucion },
    ...{ consumo, pago, anular, dividir, abrirConsumo, abrirPago },
    abrirDividir: () => {
      olvidar();
      dividir.abrir();
    },
    /** El renglón que se está anulando o que se acaba de anular. */
    porAnular,
    /** Lo anulado que se está volviendo a anotar bien. */
    deAntes,
    abrirAnular: ({ id }: Movimiento) => {
      olvidar();
      // Hasta saber si quedó la anterior no se empieza otra: se retoma esa.
      anular.abrir(id !== suId);
      if (!anular.duda && !anular.enviando) setAnuladoId(id);
    },
    /** Sin olvidar la anulación: si vuelve sin anotarlo, el atajo sigue ahí. */
    corregir: (anulado: Movimiento) => {
      const accion = { consumo, pago, devolucion }[anulado.tipo];
      for (const otra of [consumo, pago, devolucion, dividir]) otra.olvidarHecho();
      setDeAntes(anulado);
      accion.abrir();
    },
  };
}
export type Acciones = ReturnType<typeof useAcciones>;
