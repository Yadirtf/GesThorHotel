import type { Resultado } from '@gesthor/dominio';
import { type SyntheticEvent, useEffect, useRef, useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import type { Campos, ErrorTarifas } from '../dominio/tarifas';
import { erroresDe } from './aviso-error-tarifas';
import { useAccionTarifas } from './use-tarifas';

/** Lo que dura un toque: después ya se puede mostrar el error de un campo sin estorbar. */
const ESPERA_MS = 250;

const soloSi = (campos: Campos, pasa: (campo: string) => boolean): Campos =>
  Object.fromEntries(Object.entries(campos).filter(([campo]) => pasa(campo)));

/**
 * Los errores vistos al salir de un campo esperan un momento: un aviso que aparece mientras se toca «Guardar» mueve el
 * botón y el toque se pierde. Si en ese momento se corrige un campo, solo se olvida lo suyo.
 */
function useRevision(mostrar: (malos: Campos) => void) {
  const pendientes = useRef<Campos>({});
  const espera = useRef<number | undefined>(undefined);
  return {
    olvidar: (cual: (campo: string) => boolean) => {
      pendientes.current = soloSi(pendientes.current, (campo) => !cual(campo));
    },
    avisar: (malos: Campos) => {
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

/**
 * Lo que se llena en un formulario de tarifas y su envío. Avisa si hay cambios sin guardar, para preguntar antes
 * de salir; con errores, enfoca el primero.
 */
export function useFormularioTarifas<E, T>({
  sedeId,
  inicial,
  validar,
  guardar,
  alGuardar,
  alPendiente,
}: {
  readonly sedeId: string;
  readonly inicial: () => E;
  /** Lo que se puede revisar sin la API, para avisar al salir de un campo. */
  readonly validar: (escrito: E) => Campos;
  readonly guardar: (escrito: E) => Promise<Resultado<T, ErrorTarifas>>;
  readonly alGuardar: (valor: T) => void;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const refFormulario = useRef<HTMLFormElement>(null);
  const [previo] = useState(inicial);
  const [escrito, setEscrito] = useState(previo);
  const [errores, setErrores] = useState<Campos>({});
  const revision = useRevision((malos) => {
    setErrores((previos) => ({ ...previos, ...malos }));
  });
  const accion = useAccionTarifas(sedeId, guardar);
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
    resultado: accion.data,
    guardando: accion.isPending,
    envio: accion.submittedAt,
    enviar: (evento: SyntheticEvent<HTMLFormElement>) => {
      evento.preventDefault();
      revision.olvidar(() => true);
      accion.mutate(escrito, {
        onSuccess: (r) => {
          setErrores(erroresDe(r));
          if (r.ok) alGuardar(r.valor);
          else enfocarPrimerError(refFormulario.current);
        },
      });
    },
  };
}

export type FormularioVivo = Pick<
  ReturnType<typeof useFormularioTarifas<unknown, unknown>>,
  'refFormulario' | 'resultado' | 'guardando' | 'envio' | 'enviar'
>;
