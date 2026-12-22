import type { Resultado } from '@gesthor/dominio';
import { type SyntheticEvent, useEffect, useRef, useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import type { ErrorTarifas } from '../dominio/tarifas';
import { erroresDe } from './aviso-error-tarifas';
import { useAccionTarifas } from './use-tarifas';

/**
 * Lo que se llena en un formulario de tarifas y su envío. Avisa si hay cambios sin guardar, para preguntar antes
 * de salir; con errores, enfoca el primero.
 */
export function useFormularioTarifas<E, T>({
  sedeId,
  inicial,
  guardar,
  alGuardar,
  alPendiente,
}: {
  readonly sedeId: string;
  readonly inicial: () => E;
  readonly guardar: (escrito: E) => Promise<Resultado<T, ErrorTarifas>>;
  readonly alGuardar: (valor: T) => void;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const refFormulario = useRef<HTMLFormElement>(null);
  const [previo] = useState(inicial);
  const [escrito, setEscrito] = useState(previo);
  const accion = useAccionTarifas(sedeId, guardar);
  const pendiente = JSON.stringify(escrito) !== JSON.stringify(previo);
  useEffect(() => {
    alPendiente(pendiente);
  }, [pendiente, alPendiente]);
  return {
    refFormulario,
    escrito,
    setEscrito,
    errores: erroresDe(accion.data),
    resultado: accion.data,
    guardando: accion.isPending,
    envio: accion.submittedAt,
    enviar: (evento: SyntheticEvent<HTMLFormElement>) => {
      evento.preventDefault();
      accion.mutate(escrito, {
        onSuccess: (r) => {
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
