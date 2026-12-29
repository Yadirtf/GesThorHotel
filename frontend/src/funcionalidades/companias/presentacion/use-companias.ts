import { exito, type Resultado } from '@gesthor/dominio';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { Busqueda, ErrorCompanias, Opciones } from '../dominio/companias';
import { useCasosCompanias } from './contexto-companias';

/** Son de todo el hotel: no cambian con la sede en la que se trabaja. */
const CLAVE = ['companias'] as const;

export type Cuales = 'activas' | 'te-deben' | 'archivadas';
interface Vista {
  readonly texto: string;
  readonly cuales: Cuales;
}

/**
 * Lo que se estaba viendo, para encontrarlo igual al volver de una empresa. Vive en el caché de consultas: se borra al
 * cerrar sesión y a los minutos de no usarlo. Nunca va en la dirección.
 */
export function useVistaCompanias() {
  const consultas = useQueryClient();
  const clave = [...CLAVE, 'vista'];
  const [vista, setVista] = useState<Vista>(
    () => consultas.getQueryData<Vista>(clave) ?? { texto: '', cuales: 'activas' },
  );
  return {
    ...vista,
    ver: (nueva: Vista) => {
      setVista(nueva);
      consultas.setQueryData(clave, nueva);
    },
  };
}

/** Mientras llega lo nuevo se sigue viendo lo anterior: la lista no parpadea al escribir. */
export function useBuscarCompanias({ texto, archivadas }: Busqueda) {
  const casos = useCasosCompanias();
  return useQuery({
    queryKey: [...CLAVE, 'lista', archivadas, texto],
    queryFn: () => casos.buscar({ texto, archivadas }),
    placeholderData: keepPreviousData,
  });
}

/** Las que pagan después. La lista corta no dice cuáles son: solo la ve quien maneja las empresas. */
async function conPlazo(
  casos: ReturnType<typeof useCasosCompanias>,
  texto: string,
): Promise<Resultado<Opciones, ErrorCompanias>> {
  const r = await casos.buscar({ texto, archivadas: false });
  if (!r.ok) return r;
  const { companias, hayMas } = r.valor;
  return exito({ companias: companias.filter((c) => c.credito !== null), hayMas });
}

/** Siempre recién leídas: una archivada hace un momento ya no se puede elegir. */
export function useOpcionesCompanias(texto: string, soloConPlazo = false) {
  const casos = useCasosCompanias();
  return useQuery({
    queryKey: [...CLAVE, 'opciones', soloConPlazo, texto],
    queryFn: () => (soloConPlazo ? conPlazo(casos, texto) : casos.opciones(texto)),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
  });
}

/** Siempre recién leída: un formulario sobre datos viejos solo sirve para chocar al guardar. */
export function useCompania(companiaId: string) {
  const casos = useCasosCompanias();
  return useQuery({
    queryKey: [...CLAVE, 'una', companiaId],
    queryFn: () => casos.leer(companiaId),
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/** Una acción sobre las empresas. Si sale bien, lo que se vea de ellas se vuelve a pedir. */
export function useAccionCompanias<E, T>(
  accion: (entrada: E) => Promise<Resultado<T, ErrorCompanias>>,
) {
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: accion,
    onSuccess: (r) => {
      if (r.ok) void consultas.invalidateQueries({ queryKey: [...CLAVE, 'lista'] });
    },
  });
}

/** Para decir de cuál se trata en otra pantalla. */
export function useNombreCompania(companiaId: string): string {
  const { data } = useCompania(companiaId);
  return data?.ok ? data.valor.razonSocial : 'Empresa';
}
