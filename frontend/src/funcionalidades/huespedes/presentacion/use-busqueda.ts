import { leerTelefono, type Resultado } from '@gesthor/dominio';
import { useMutation } from '@tanstack/react-query';
import { type SyntheticEvent, useRef, useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import type { Encontrado, Encontrados, ErrorHuespedes } from '../dominio/huespedes';
import { useCasosHuespedes } from './contexto-huespedes';
import { useNumeroBuscado } from './use-huespedes';

/** Un documento que es de una sola persona no deja dudas; un celular puede ser de varias de la familia. */
const unico = (texto: string, r: Resultado<Encontrados, ErrorHuespedes>): Encontrado | undefined =>
  r.ok && r.valor.huespedes.length === 1 && !leerTelefono(texto) ? r.valor.huespedes[0] : undefined;

/** Buscar a un huésped por su documento o su celular completos. */
export function useBusqueda({
  alEncontrar,
  sirve = () => true,
}: {
  /** Apareció uno solo y sin dudas. */
  readonly alEncontrar: (huesped: Encontrado) => void;
  /** Si al que apareció se le puede elegir solo; si no, se muestra. */
  readonly sirve?: (huesped: Encontrado) => boolean;
}) {
  const casos = useCasosHuespedes();
  const buscado = useNumeroBuscado();
  const refFormulario = useRef<HTMLFormElement>(null);
  // Al volver de una ficha que no era, el número sigue escrito.
  const [texto, setTexto] = useState(buscado.leerNumero);
  const { data, mutate, reset, isPending, submittedAt } = useMutation({
    mutationFn: casos.buscar,
    gcTime: 0,
  });
  const elegible = (r: Resultado<Encontrados, ErrorHuespedes>) => {
    const huesped = unico(texto, r);
    return huesped && sirve(huesped) ? huesped : undefined;
  };
  return {
    refFormulario,
    texto,
    resultado: data,
    buscando: isPending,
    envio: submittedAt,
    /** Lo que se muestra aquí: si es uno solo, ya se eligió. */
    encontrados: data?.ok && !elegible(data) ? data.valor : null,
    escribir: (nuevo: string) => {
      setTexto(nuevo);
      if (data) reset();
    },
    buscar: (evento: SyntheticEvent<HTMLFormElement>) => {
      evento.preventDefault();
      mutate(texto, {
        onSuccess: (r) => {
          const huesped = elegible(r);
          buscado.poner(r.ok ? texto.trim() : '');
          if (huesped) alEncontrar(huesped);
          else if (!r.ok) enfocarPrimerError(refFormulario.current);
        },
      });
    },
  };
}
