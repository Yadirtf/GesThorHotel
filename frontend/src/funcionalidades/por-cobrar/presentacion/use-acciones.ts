import { useState } from 'react';

import { type Anotar, type Pedido, useAnotarEn } from '@/compartido/ui/use-anotar';
import { useIntento } from '@/funcionalidades/intentos';

import type { LoPagado } from '../dominio/estado-de-cuenta';
import {
  anotadoEn,
  anuladoEn,
  type Clase,
  type ErrorAnotar,
  pagoDe,
  type PedidoDeAnulacion,
  type PedidoDePago,
} from '../dominio/pago-de-empresa';
import { useServicioPorCobrar } from './contexto-por-cobrar';
import type { EstadoLeido } from './use-estado-de-cuenta';

/** Registrar lo que pagó o retuvo, y anularlo: una cosa a la vez, y el aviso es de la última. */
export function useAcciones(estado: EstadoLeido) {
  const servicio = useServicioPorCobrar();
  const pago: Anotar<PedidoDePago, ErrorAnotar> = useAnotarEn(
    estado,
    useIntento<PedidoDePago, ErrorAnotar>(estado.clave, 'pago'),
    servicio.registrar,
    anotadoEn,
  );
  const retencion: Anotar<PedidoDePago, ErrorAnotar> = useAnotarEn(
    estado,
    useIntento<PedidoDePago, ErrorAnotar>(estado.clave, 'retencion'),
    servicio.registrar,
    anotadoEn,
  );
  const anular: Anotar<PedidoDeAnulacion, ErrorAnotar> = useAnotarEn(
    estado,
    useIntento<PedidoDeAnulacion, ErrorAnotar>(estado.clave, 'anular'),
    servicio.anular,
    anuladoEn,
  );
  const [elegido, setElegido] = useState<LoPagado | null>(null);
  const [deAntes, setDeAntes] = useState<LoPagado | null>(null);
  /** Lo hecho se sigue viendo hasta que se manda otra cosa: abrir y volver no lo borra. */
  const alEnviar = <P extends Pedido>(accion: Anotar<P, ErrorAnotar>): Anotar<P, ErrorAnotar> => ({
    ...accion,
    enviar: (pedido) => {
      for (const otra of [pago, retencion, anular]) otra.olvidarHecho();
      accion.enviar(pedido);
    },
  });
  // Al volver a la página, el que quedó sin saberse.
  const suId = anular.intento?.pedido.movimientoId ?? elegido?.id ?? anular.hecho?.movimientoId;
  return {
    ...{ pago: alEnviar(pago), retencion: alEnviar(retencion), anular: alEnviar(anular) },
    /** El que se está anulando o que se acaba de anular, como está ahora. */
    porAnular:
      (estado.leido && suId !== undefined ? pagoDe(estado.leido, suId) : null) ??
      (elegido?.id === suId ? elegido : null),
    /** Lo anulado que se está volviendo a registrar bien. */
    deAntes,
    abrir: (clase: Clase) => {
      setDeAntes(null);
      (clase === 'pago' ? pago : retencion).abrir();
    },
    abrirAnular: (cual: LoPagado) => {
      // Hasta saber si quedó la anterior no se empieza otra: se retoma esa.
      anular.abrir(cual.id !== suId);
      if (!anular.duda && !anular.enviando) setElegido(cual);
    },
    /** Sin olvidar la anulación: si vuelve sin registrarlo, el atajo sigue ahí. */
    corregir: (anulado: LoPagado) => {
      setDeAntes(anulado);
      (anulado.clase === 'pago' ? pago : retencion).abrir();
    },
  };
}
export type Acciones = ReturnType<typeof useAcciones>;
