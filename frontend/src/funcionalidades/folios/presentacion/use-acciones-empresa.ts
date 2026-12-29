import { useState } from 'react';

import { useAnotarEn } from '@/compartido/ui/use-anotar';
import { useIntento } from '@/funcionalidades/intentos';

import type { ErrorAnotar } from '../dominio/folio';
import {
  deshechoEn,
  pasadoEn,
  type PedidoDeDeshacer,
  type PedidoDeTraslado,
} from '../dominio/traslado';
import { useServicioFolios } from './contexto-folios';
import type { Anotar } from './use-anotar';
import type { LoDeLaEmpresa } from './use-traslados';

/** Pasarle la cuenta a la empresa que la paga, y deshacerlo (#101). */
export function useAccionesEmpresa(deEmpresa: LoDeLaEmpresa) {
  const servicio = useServicioFolios();
  const { clave, leido, alDia, refrescar, anotar } = deEmpresa;
  const donde = {
    ...{ refrescar, anotar },
    ...(alDia ? { leido, leidoEn: deEmpresa.leidoEn } : { leido: null, leidoEn: 0 }),
  };
  const pasar: Anotar<PedidoDeTraslado> = useAnotarEn(
    donde,
    useIntento<PedidoDeTraslado, ErrorAnotar>(clave, 'pasar'),
    servicio.pasarAEmpresa,
    pasadoEn,
  );
  const deshacer: Anotar<PedidoDeDeshacer> = useAnotarEn(
    donde,
    useIntento<PedidoDeDeshacer, ErrorAnotar>(clave, 'deshacer'),
    servicio.deshacerTraslado,
    deshechoEn,
  );
  const [elegido, setElegido] = useState<string | null>(null);
  // Al volver a la página, el que quedó sin saberse.
  const suId =
    deshacer.intento?.pedido.movimientoId ?? elegido ?? deshacer.hecho?.movimientoId ?? null;
  const buscar = (cual: string | null | undefined) =>
    leido?.traslados.find(({ id }) => id === cual) ?? null;
  return {
    ...{ pasar, deshacer },
    /** Sin leer lo pasado no hay con qué abrir sus diálogos: primero se vuelve a leer. */
    leerDeEmpresa: leido ? null : () => void refrescar(),
    /** Lo que se acaba de pasar, como quedó. */
    pasado: buscar(pasar.hecho?.movimientoId),
    /** El que se está deshaciendo o se acaba de deshacer. */
    porDeshacer: buscar(suId),
    elegirPorDeshacer: (id: string) => {
      // Hasta saber si quedó el anterior no se empieza otro: se retoma ese.
      deshacer.abrir(id !== suId);
      if (!deshacer.duda && !deshacer.enviando) setElegido(id);
    },
  };
}
