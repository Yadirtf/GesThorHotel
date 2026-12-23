import type { Resultado } from '@gesthor/dominio';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { AutorizacionDatos, ErrorHuespedes, Huesped } from '../dominio/huespedes';
import { useCasosHuespedes } from './contexto-huespedes';

const claveFicha = (huespedId: string) => ['huespedes', 'ficha', huespedId] as const;
const CLAVE_AUTORIZACION = ['huespedes', 'autorizacion'] as const;

const CLAVE_BUSCADO = ['huespedes', 'buscado'] as const;

/**
 * Datos personales: al salir de la pantalla no quedan guardados en la app. Tampoco se vuelven a pedir al regresar a la
 * pestaña: quien va a WhatsApp y vuelve encuentra todo como estaba.
 */
const SIN_GUARDAR = {
  gcTime: 0,
  refetchOnMount: 'always',
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;

/** Sin señal, lo que ya estaba en pantalla sigue ahí: quitarlo borraría lo que se está escribiendo. */
async function oLoAnterior<T>(
  pedir: () => Promise<Resultado<T, ErrorHuespedes>>,
  anterior: Resultado<T, ErrorHuespedes> | undefined,
): Promise<Resultado<T, ErrorHuespedes>> {
  const r = await pedir();
  const pasajero = !r.ok && (r.error.tipo === 'sin-conexion' || r.error.tipo === 'inesperado');
  return pasajero && anterior?.ok ? anterior : r;
}

/**
 * Lo que se buscó, para no volver a escribirlo al registrar ni al volver de una ficha. Vive en el caché de
 * consultas: se borra al cerrar sesión y a los minutos de no usarlo. Nunca va en la dirección ni en el historial.
 */
export function useNumeroBuscado() {
  const consultas = useQueryClient();
  const leer = () => consultas.getQueryData<string>(CLAVE_BUSCADO) ?? '';
  return {
    leer,
    /** Solo si fue un número: por nombre se busca en la barra (#84). */
    leerNumero: () => (/\p{N}/u.test(leer()) ? leer() : ''),
    poner: (numero: string) => {
      consultas.setQueryData(CLAVE_BUSCADO, numero);
    },
  };
}

export function useHuesped(huespedId: string) {
  const casos = useCasosHuespedes();
  const consultas = useQueryClient();
  const queryKey = claveFicha(huespedId);
  return useQuery({
    queryKey,
    queryFn: () =>
      oLoAnterior(
        () => casos.consultar(huespedId),
        consultas.getQueryData<Resultado<Huesped, ErrorHuespedes>>(queryKey),
      ),
    ...SIN_GUARDAR,
  });
}

/** El texto que se le lee hoy al huésped, con el contacto del hotel. */
export function useAutorizacion() {
  const casos = useCasosHuespedes();
  const consultas = useQueryClient();
  return useQuery({
    queryKey: CLAVE_AUTORIZACION,
    queryFn: () =>
      oLoAnterior(
        casos.autorizacion,
        consultas.getQueryData<Resultado<AutorizacionDatos, ErrorHuespedes>>(CLAVE_AUTORIZACION),
      ),
    ...SIN_GUARDAR,
  });
}

export function useDefinirContacto() {
  const casos = useCasosHuespedes();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: casos.definirContacto,
    gcTime: 0,
    onSuccess: (r) => {
      if (r.ok) consultas.setQueryData(CLAVE_AUTORIZACION, r);
    },
  });
}

/** Un cambio a una ficha: deja en pantalla lo que respondió la API, o vuelve a pedirla si la rechazó. */
export function useAccionHuesped<E>(
  accion: (entrada: E) => Promise<Resultado<Huesped, ErrorHuespedes>>,
  { huespedId, alLograr }: { readonly huespedId?: string; readonly alLograr?: () => void } = {},
) {
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: accion,
    gcTime: 0,
    onSuccess: (r) => {
      if (r.ok) {
        const clave = claveFicha(r.valor.huespedId);
        // Si la ficha ya no está abierta (o la sesión se cerró), no se deja guardada para quien entre después.
        if (consultas.getQueryState(clave)) consultas.setQueryData(clave, r);
        // Aquí y no en quien llama: al cambiar la ficha, ese componente puede ya no estar.
        alLograr?.();
      } else if (r.error.tipo === 'texto-viejo') {
        void consultas.invalidateQueries({ queryKey: CLAVE_AUTORIZACION });
      } else if (huespedId && (r.error.tipo === 'rechazado' || r.error.tipo === 'cambio-otro')) {
        void consultas.invalidateQueries({ queryKey: claveFicha(huespedId) });
      }
    },
  });
}
