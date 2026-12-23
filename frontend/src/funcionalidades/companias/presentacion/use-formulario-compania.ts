import type { Resultado } from '@gesthor/dominio';
import type { SyntheticEvent } from 'react';

import { useCamposFormulario } from '@/compartido/ui/use-campos-formulario';

import type { Campos, Compania, ErrorCompanias } from '../dominio/companias';
import { erroresDe } from './aviso-error-companias';
import { useAccionCompanias } from './use-companias';

/** El formulario de una empresa y su envío; con errores, enfoca el primero. */
export function useFormularioCompania<E>({
  guardar,
  alGuardar,
  ...campos
}: {
  readonly inicial: () => E;
  readonly validar: (escrito: E) => Campos;
  readonly guardar: (escrito: E) => Promise<Resultado<Compania, ErrorCompanias>>;
  readonly alGuardar: (guardada: Compania) => void;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const { olvidarRevision, marcar, ...formulario } = useCamposFormulario(campos);
  const accion = useAccionCompanias(guardar);
  return {
    ...formulario,
    resultado: accion.data,
    guardando: accion.isPending,
    envio: accion.submittedAt,
    enviar: (evento: SyntheticEvent<HTMLFormElement>) => {
      evento.preventDefault();
      if (accion.isPending) return;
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
