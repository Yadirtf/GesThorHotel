import type { Resultado } from '@gesthor/dominio';
import type { SyntheticEvent } from 'react';

import { useCamposFormulario } from '@/compartido/ui/use-campos-formulario';

import type { Campos, ErrorTarifas } from '../dominio/tarifas';
import { erroresDe } from './aviso-error-tarifas';
import { useAccionTarifas } from './use-tarifas';

/** Un formulario de tarifas y su envío; con errores, enfoca el primero. */
export function useFormularioTarifas<E, T>({
  sedeId,
  guardar,
  alGuardar,
  ...campos
}: {
  readonly sedeId: string;
  readonly inicial: () => E;
  /** Lo que se puede revisar sin la API, para avisar al salir de un campo. */
  readonly validar: (escrito: E) => Campos;
  readonly guardar: (escrito: E) => Promise<Resultado<T, ErrorTarifas>>;
  readonly alGuardar: (valor: T) => void;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const { olvidarRevision, marcar, ...formulario } = useCamposFormulario(campos);
  const accion = useAccionTarifas(sedeId, guardar);
  return {
    ...formulario,
    resultado: accion.data,
    guardando: accion.isPending,
    envio: accion.submittedAt,
    enviar: (evento: SyntheticEvent<HTMLFormElement>) => {
      evento.preventDefault();
      olvidarRevision();
      accion.mutate(formulario.escrito, {
        onSuccess: (r) => {
          marcar(erroresDe(r));
          if (r.ok) alGuardar(r.valor);
        },
      });
    },
  };
}

export type FormularioVivo = Pick<
  ReturnType<typeof useFormularioTarifas<unknown, unknown>>,
  'refFormulario' | 'resultado' | 'guardando' | 'envio' | 'enviar'
>;
