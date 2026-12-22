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
  const revision = useRef<number | undefined>(undefined);
  const [errores, setErrores] = useState<Campos>({});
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
      window.clearTimeout(revision.current);
      setEscrito(siguiente);
      setErrores((previos) => soloSi(previos, (campo) => !campos.includes(campo)));
    },
    alSalir: (campos: readonly string[]) => {
      const malos = soloSi(validar(escrito), (campo) => campos.includes(campo));
      // Un aviso que aparece mientras se toca «Guardar» mueve el botón y el toque se pierde.
      window.clearTimeout(revision.current);
      revision.current = window.setTimeout(() => {
        setErrores((previos) => ({ ...previos, ...malos }));
      }, ESPERA_MS);
    },
    resultado: accion.data,
    guardando: accion.isPending,
    envio: accion.submittedAt,
    enviar: (evento: SyntheticEvent<HTMLFormElement>) => {
      evento.preventDefault();
      window.clearTimeout(revision.current);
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
