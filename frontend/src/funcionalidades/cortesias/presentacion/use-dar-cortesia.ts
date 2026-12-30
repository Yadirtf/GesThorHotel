import { useMutation } from '@tanstack/react-query';
import { type SyntheticEvent, useRef, useState } from 'react';

import { useCamposFormulario } from '@/compartido/ui/use-campos-formulario';

import {
  conLoQueNecesita,
  type CortesiaEscrita,
  type Hotel,
  revisarCortesia,
} from '../dominio/cortesia';
import { useCortesias } from './contexto-cortesias';

const vacia = ({ sedes }: Hotel): CortesiaEscrita => ({
  sedeId: sedes.length === 1 ? (sedes[0]?.sedeId ?? '') : '',
  modulo: '',
  origen: 'prueba',
  dias: 15,
  motivo: '',
});

/** Repetir lo mismo usa la misma solicitud: si la primera sí quedó, no se da dos veces. */
function useSolicitud() {
  const ultima = useRef({ de: '', id: '' });
  return (cortesia: CortesiaEscrita): string => {
    const de = JSON.stringify(cortesia);
    if (ultima.current.de !== de) ultima.current = { de, id: crypto.randomUUID() };
    return ultima.current.id;
  };
}

export function useDarCortesia({
  hotel,
  alDar,
  alPendiente,
}: {
  readonly hotel: Hotel;
  readonly alDar: (hotel: Hotel, dada: CortesiaEscrita) => void;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const { dar } = useCortesias();
  const solicitudDe = useSolicitud();
  const [confirmando, setConfirmando] = useState(false);
  const { olvidarRevision, marcar, ...formulario } = useCamposFormulario({
    inicial: () => vacia(hotel),
    validar: revisarCortesia,
    alPendiente,
  });
  const { escrito } = formulario;
  const accion = useMutation({
    mutationFn: () => {
      const { modulo, ...resto } = escrito;
      return dar({
        ...resto,
        hotelId: hotel.hotelId,
        modulos: conLoQueNecesita(modulo),
        solicitudId: solicitudDe(escrito),
      });
    },
    onSuccess: () => {
      setConfirmando(false);
    },
  });
  return {
    ...formulario,
    confirmando,
    enviando: accion.isPending,
    error: accion.data && !accion.data.ok ? accion.data.error : null,
    intento: accion.submittedAt,
    revisar: (evento: SyntheticEvent<HTMLFormElement>) => {
      evento.preventDefault();
      olvidarRevision();
      const malos = revisarCortesia(escrito);
      marcar(malos);
      if (Object.keys(malos).length === 0) setConfirmando(true);
    },
    cancelar: () => {
      setConfirmando(false);
    },
    confirmar: () => {
      // Aquí y no en useMutation: si ya se fue a otra pantalla, la respuesta no hace nada en ella.
      accion.mutate(undefined, {
        onSuccess: (r) => {
          if (r.ok) alDar(r.valor, escrito);
        },
      });
    },
  };
}
