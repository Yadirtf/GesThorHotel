import { useEffect, useRef, useState } from 'react';

import { enfocarPrimerError } from './enfocar-error';

/** Error de cada campo, por su nombre. */
export type ErroresPorCampo = Readonly<Record<string, string>>;

/** Lo que dura un toque: después ya se puede mostrar el error de un campo sin estorbar. */
const ESPERA_MS = 250;

const soloSi = (campos: ErroresPorCampo, pasa: (campo: string) => boolean): ErroresPorCampo =>
  Object.fromEntries(Object.entries(campos).filter(([campo]) => pasa(campo)));

/**
 * Los errores vistos al salir de un campo esperan un momento: un aviso que aparece mientras se toca «Guardar» mueve el
 * botón y el toque se pierde. Si en ese momento se corrige un campo, solo se olvida lo suyo.
 */
function useRevision(mostrar: (malos: ErroresPorCampo) => void) {
  const pendientes = useRef<ErroresPorCampo>({});
  const espera = useRef<number | undefined>(undefined);
  // Si se sale de la página en ese momento, ya no hay a quién avisarle.
  useEffect(
    () => () => {
      window.clearTimeout(espera.current);
    },
    [],
  );
  return {
    olvidar: (cual: (campo: string) => boolean) => {
      pendientes.current = soloSi(pendientes.current, (campo) => !cual(campo));
    },
    avisar: (malos: ErroresPorCampo) => {
      window.clearTimeout(espera.current);
      pendientes.current = { ...pendientes.current, ...malos };
      espera.current = window.setTimeout(() => {
        const listos = pendientes.current;
        pendientes.current = {};
        mostrar(listos);
      }, ESPERA_MS);
    },
  };
}

/** Lo que se llena en un formulario y sus errores. Avisa si hay cambios sin guardar, para preguntar antes de salir. */
export function useCamposFormulario<E>({
  inicial,
  validar,
  alPendiente,
}: {
  readonly inicial: () => E;
  /** Lo que se puede revisar sin la API, para avisar al salir de un campo. */
  readonly validar: (escrito: E) => ErroresPorCampo;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const refFormulario = useRef<HTMLFormElement>(null);
  const [previo] = useState(inicial);
  const [escrito, setEscrito] = useState(previo);
  const [errores, setErrores] = useState<ErroresPorCampo>({});
  const revision = useRevision((malos) => {
    setErrores((previos) => ({ ...previos, ...malos }));
  });
  const pendiente = JSON.stringify(escrito) !== JSON.stringify(previo);
  useEffect(() => {
    alPendiente(pendiente);
  }, [pendiente, alPendiente]);
  return {
    refFormulario,
    escrito,
    errores,
    /** Al corregir un campo, su error se va: ya no habla de lo que hay escrito. */
    cambiar: (siguiente: (previo: E) => E, campos: readonly string[]) => {
      revision.olvidar((campo) => campos.includes(campo));
      setEscrito(siguiente);
      setErrores((previos) => soloSi(previos, (campo) => !campos.includes(campo)));
    },
    alSalir: (campos: readonly string[]) => {
      revision.avisar(soloSi(validar(escrito), (campo) => campos.includes(campo)));
    },
    /** Al enviar manda lo que diga el envío: lo que estaba por avisarse ya no cuenta. */
    olvidarRevision: () => {
      revision.olvidar(() => true);
    },
    /** Marca los errores del envío y lleva el foco al primero. */
    marcar: (malos: ErroresPorCampo) => {
      setErrores(malos);
      if (Object.keys(malos).length > 0) enfocarPrimerError(refFormulario.current);
    },
  };
}
