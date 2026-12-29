import { useEffect, useState } from 'react';

import { type PedidoDeReparto, repartidoEn } from '../dominio/cuentas';
import { debe, type Folio, type Movimiento } from '../dominio/folio';
import { anotadoEn } from '../dominio/intento';
import type { Traslado } from '../dominio/traslado';
import { useServicioFolios } from './contexto-folios';
import { useAnotar } from './use-anotar';
import { useAnulacion } from './use-anulacion';
import { useSalida } from './use-salida';
import { useAccionesEmpresa } from './use-acciones-empresa';
import type { Cuenta } from './use-cuenta';
import type { LoDeLaEmpresa } from './use-traslados';

/**
 * Lo que se le puede hacer a la cuenta: una cosa a la vez, y el aviso es de la última. `alAbrirPago`: se llegó a registrar un pago,
 * y se avisa al abrirlo.
 */
export function useAcciones(
  cuenta: Cuenta,
  folio: Folio,
  alAbrirPago: (() => void) | null,
  deEmpresa: LoDeLaEmpresa,
) {
  const servicio = useServicioFolios();
  const consumo = useAnotar(cuenta, 'consumo', servicio.cargarConsumo, anotadoEn);
  const yaAbierto = alAbrirPago !== null && debe(folio);
  const pago = useAnotar(cuenta, 'pago', servicio.registrarPago, anotadoEn, yaAbierto);
  const devolucion = useAnotar(cuenta, 'devolucion', servicio.registrarDevolucion, anotadoEn);
  useEffect(() => {
    alAbrirPago?.();
  }, [alAbrirPago]);
  const { elegirPorAnular, ...anulacion } = useAnulacion(cuenta, folio);
  const { anular } = anulacion;
  const dividir = useAnotar<PedidoDeReparto>(cuenta, 'dividir', servicio.repartir, repartidoEn);
  const { elegirPorDeshacer, ...empresa } = useAccionesEmpresa(deEmpresa);
  const { pasar, deshacer } = empresa;
  const { hacerSalida, ...salida } = useSalida(cuenta);
  const [deAntes, setDeAntes] = useState<Movimiento | null>(null);
  const deDinero = { consumo, pago, devolucion };
  const cambios = { dividir, ...salida };
  const todas = [anular, pasar, deshacer, ...Object.values({ ...deDinero, ...cambios })];
  const olvidar = () => {
    for (const accion of todas) accion.olvidarHecho();
  };
  const abrir = (accion: { readonly abrir: () => void }) => () => {
    olvidar();
    setDeAntes(null);
    accion.abrir();
  };
  return {
    ...{ ...deDinero, ...anulacion, ...empresa, ...cambios },
    ...{ abrirConsumo: abrir(consumo), abrirPago: abrir(pago), abrirPasar: abrir(pasar) },
    ...{ abrirDevolucion: abrir(devolucion), abrirDividir: abrir(dividir) },
    abrirDeshacer: ({ id }: Pick<Traslado, 'id'>) => {
      olvidar();
      elegirPorDeshacer(id);
    },
    hacerSalida: (reservaId: string) => {
      olvidar();
      hacerSalida(reservaId);
    },
    ...{ abrirReabrir: abrir(salida.reabrir), abrirAntes: abrir(salida.antes) },
    /** Lo anulado que se está volviendo a anotar bien. */
    deAntes,
    abrirAnular: ({ id }: Movimiento) => {
      olvidar();
      elegirPorAnular(id);
    },
    /** Sin olvidar la anulación: si vuelve sin anotarlo, el atajo sigue ahí. */
    corregir: (anulado: Movimiento) => {
      for (const otra of todas) if (otra !== anular) otra.olvidarHecho();
      setDeAntes(anulado);
      deDinero[anulado.tipo].abrir();
    },
  };
}
export type Acciones = ReturnType<typeof useAcciones>;
