import { leerTelefono, type Resultado } from '@gesthor/dominio';
import { useMutation } from '@tanstack/react-query';
import { type SyntheticEvent, useRef, useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import type { DocumentoLeido } from '../dominio/documento-leido';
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
  alFaltar,
}: {
  /** Apareció uno solo y sin dudas. */
  readonly alEncontrar: (huesped: Encontrado) => void;
  /** Si al que apareció se le puede elegir solo; si no, se muestra. */
  readonly sirve?: (huesped: Encontrado) => boolean;
  /** El documento que se leyó no es de nadie registrado. */
  readonly alFaltar?: (leida: DocumentoLeido) => void;
}) {
  const casos = useCasosHuespedes();
  const buscado = useNumeroBuscado();
  const refFormulario = useRef<HTMLFormElement>(null);
  // Al volver de una ficha que no era, el número sigue escrito.
  const [texto, setTexto] = useState(buscado.leerNumero);
  // Lo leído vale mientras no se escriba otro número: reintentar no obliga a leerla de nuevo.
  const [leida, setLeida] = useState<DocumentoLeido | null>(null);
  const { data, mutate, reset, isPending, submittedAt } = useMutation({
    mutationFn: casos.buscar,
    gcTime: 0,
  });
  // Quien leyó el documento no miró el número: se le muestra a quién encontró antes de elegirlo.
  const elegible = (r: Resultado<Encontrados, ErrorHuespedes>, leido: DocumentoLeido | null) => {
    const huesped = leido ? undefined : unico(texto, r);
    return huesped && sirve(huesped) ? huesped : undefined;
  };
  const buscar = (numero: string, leido: DocumentoLeido | null) => {
    mutate(numero, {
      onSuccess: (r) => {
        const huesped = elegible(r, leido);
        buscado.poner(r.ok ? numero.trim() : '');
        if (huesped) alEncontrar(huesped);
        else if (!r.ok) enfocarPrimerError(refFormulario.current);
        else if (leido && r.valor.huespedes.length === 0) alFaltar?.(leido);
      },
    });
  };
  return {
    refFormulario,
    texto,
    leida,
    resultado: data,
    buscando: isPending,
    envio: submittedAt,
    /** Lo que se muestra aquí: si es uno solo, ya se eligió. */
    encontrados: data?.ok && !elegible(data, leida) ? data.valor : null,
    escribir: (nuevo: string) => {
      setTexto(nuevo);
      setLeida(null);
      // Lo que se estaba buscando ya no es lo que dice el campo.
      if (data || isPending) reset();
    },
    buscar: (evento: SyntheticEvent<HTMLFormElement>) => {
      evento.preventDefault();
      buscar(texto, leida);
    },
    buscarLeido: (leido: DocumentoLeido) => {
      setTexto(leido.numero);
      setLeida(leido);
      buscar(leido.numero, leido);
    },
  };
}
