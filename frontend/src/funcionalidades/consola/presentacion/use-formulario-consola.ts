import { useMutation } from '@tanstack/react-query';
import { type SyntheticEvent, useState } from 'react';

import { type ErroresPorCampo, useCamposFormulario } from '@/compartido/ui/use-campos-formulario';

import type { EstadoOferta, Respuesta } from '../dominio/oferta-editable';
import { errorDe } from './aviso-error';

/**
 * Un formulario sobre el borrador. Guarda contra la revisión que había al abrirlo; si otra pestaña lo cambió, no pisa
 * nada y ofrece poner sobre lo último solo lo que se tocó aquí.
 */
export function useFormularioConsola<E>({
  estado,
  guardar,
  guardarEncima,
  alGuardar,
  ...campos
}: {
  readonly estado: EstadoOferta;
  readonly inicial: () => E;
  readonly validar: (escrito: E) => ErroresPorCampo;
  readonly guardar: (alAbrir: EstadoOferta, escrito: E) => Respuesta<void>;
  readonly guardarEncima: (alAbrir: EstadoOferta, escrito: E) => Respuesta<void>;
  readonly alGuardar: (escrito: E) => void;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const [alAbrir] = useState(estado);
  const { olvidarRevision, marcar, ...formulario } = useCamposFormulario(campos);
  const { escrito } = formulario;
  const accion = useMutation({
    mutationFn: (encima: boolean) => (encima ? guardarEncima : guardar)(alAbrir, escrito),
    onSuccess: (r) => {
      marcar(!r.ok && r.error.tipo === 'datos' ? r.error.campos : {});
    },
  });
  const enviar = (encima: boolean) => {
    if (accion.isPending) return;
    // Aquí y no en useMutation: si ya se fue a otra pantalla, la respuesta no lo saca de ella.
    accion.mutate(encima, {
      onSuccess: (r) => {
        if (r.ok) alGuardar(escrito);
      },
    });
  };
  return {
    ...formulario,
    error: errorDe(accion.data),
    intento: accion.submittedAt,
    guardando: accion.isPending,
    guardarEncima: () => {
      enviar(true);
    },
    enviar: (evento: SyntheticEvent<HTMLFormElement>) => {
      evento.preventDefault();
      olvidarRevision();
      enviar(false);
    },
  };
}

export type FormularioConsola<E> = ReturnType<typeof useFormularioConsola<E>>;
