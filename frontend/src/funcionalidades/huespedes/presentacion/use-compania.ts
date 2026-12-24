import { useRef, useState } from 'react';

import type { CompaniaDelHuesped, Huesped } from '../dominio/huespedes';
import { useCasosHuespedes } from './contexto-huespedes';
import { useAccionHuesped } from './use-huespedes';

/** La que se escogió de la lista. */
export type CompaniaElegida = Pick<CompaniaDelHuesped, 'companiaId' | 'nit' | 'razonSocial'>;
interface Hecho {
  readonly texto: string;
  /** La que se quitó, para poder ponerla de nuevo. */
  readonly quitada: CompaniaDelHuesped | null;
}

/** En qué va: qué se está eligiendo y qué se acaba de hacer. */
function usePasos() {
  const refTitulo = useRef<HTMLHeadingElement>(null);
  const [eligiendo, setEligiendo] = useState(false);
  const [elegida, setElegida] = useState<CompaniaElegida | null>(null);
  const [recienAutorizo, setRecienAutorizo] = useState(false);
  const [hecho, setHecho] = useState<Hecho | null>(null);
  const aVer = () => {
    setEligiendo(false);
    setElegida(null);
    setRecienAutorizo(false);
  };
  return {
    refTitulo,
    eligiendo,
    elegida,
    recienAutorizo,
    hecho,
    setElegida,
    setRecienAutorizo,
    setHecho,
    /** A la lista. */
    aElegir: () => {
      setElegida(null);
      setEligiendo(true);
    },
    /** A la que tiene. */
    aVer,
    /** Como `aVer`, con el foco en el título: el botón que se tocó ya no está. */
    terminar: () => {
      aVer();
      refTitulo.current?.focus();
    },
  };
}

/**
 * Elegir la empresa y, si lo que autorizó no la incluye, pedirle permiso antes de guardarla. Lo elegido vive aquí: sigue
 * a la vista si falla la red o si hay que leerle el texto nuevo.
 */
export function useCompania({ huespedId, version, compania, autorizacion }: Huesped) {
  const casos = useCasosHuespedes();
  const { aElegir, aVer, terminar, setElegida, setHecho, setRecienAutorizo, ...pasos } = usePasos();
  const { elegida, hecho } = pasos;
  const accion = useAccionHuesped(
    (companiaId: string | null) => casos.asociar(huespedId, version, companiaId),
    { huespedId },
  );
  const guardar = (companiaId: string | null, logrado: Hecho) => {
    accion.mutate(companiaId, {
      onSuccess: (r) => {
        if (r.ok) {
          setHecho(logrado);
          terminar();
        } else if (r.error.tipo === 'cambio-otro') aVer();
        else if (r.error.tipo === 'compania-no-sirve') aElegir();
      },
    });
  };
  const asociar = (cual: CompaniaElegida) => {
    guardar(cual.companiaId, { texto: 'Asociamos la empresa', quitada: null });
  };
  const quitarHecho = () => {
    setHecho(null);
  };
  const asociarLaElegida = () => {
    if (elegida) asociar(elegida);
  };
  return {
    ...pasos,
    accion,
    abrir: () => {
      accion.reset();
      quitarHecho();
      aElegir();
    },
    cancelar: () => {
      accion.reset();
      terminar();
    },
    elegir: (cual: CompaniaElegida) => {
      setElegida(cual);
      if (autorizacion.cubreCompania) asociar(cual);
      else accion.reset();
    },
    autorizada: () => {
      setRecienAutorizo(true);
      asociarLaElegida();
    },
    reintentar: asociarLaElegida,
    quitar: () => {
      guardar(null, { texto: 'Quitamos la empresa', quitada: compania });
    },
    deshacer: () => {
      if (hecho?.quitada) asociar(hecho.quitada);
    },
    cerrarHecho: quitarHecho,
  };
}
