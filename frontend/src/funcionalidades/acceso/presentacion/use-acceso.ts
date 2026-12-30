import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { Permiso } from '@/compartido/dominio/roles';
import { useSesion } from '@/funcionalidades/sesion';
import { useVisita } from '@/funcionalidades/soporte';
import { exito, type Resultado } from '@gesthor/dominio';

import type { AccesoCargado } from '../aplicacion/casos-acceso';
import { puedeEn, type ErrorAcceso, type MiAcceso, type SedeAcceso } from '../dominio/acceso';
import { useCasosAcceso } from './contexto-acceso';

/**
 * - sin-sesion: nadie ha entrado en esta pestaña.
 * - cargando / error: se recupera la sesión o se consulta a qué sedes entra.
 * - listo: `sede` es en la que trabaja; null si entra a varias y aún no eligió.
 */
export type EstadoAcceso =
  | { readonly estado: 'sin-sesion' }
  | { readonly estado: 'cargando' }
  | { readonly estado: 'error'; readonly error: ErrorAcceso; readonly reintentar: () => void }
  | {
      readonly estado: 'listo';
      readonly acceso: MiAcceso;
      readonly sede: SedeAcceso | null;
      readonly elegir: (sedeId: string) => void;
      readonly puede: (permiso: Permiso) => boolean;
    };

/** Por persona y empresa: el caché nunca le da a quien entra el acceso de quien salió. */
const PREFIJO_ACCESO = 'acceso';
export const claveAcceso = (empresaId: string, quien: string) =>
  [PREFIJO_ACCESO, empresaId, quien] as const;

/**
 * Para otra funcionalidad que cambia las sedes (#63): vuelve a pedir el acceso, así el selector y los permisos
 * dejan de ofrecer una sede desactivada y muestran una nueva.
 */
export function useRefrescarAcceso(): () => Promise<void> {
  const consultas = useQueryClient();
  return () => consultas.invalidateQueries({ queryKey: [PREFIJO_ACCESO] });
}

/** A qué sedes entra quien tiene la sesión y en cuál trabaja ahora. Una sola consulta para toda la app. */
export function useAcceso(): EstadoAcceso {
  const { sesion } = useSesion();
  const casos = useCasosAcceso();
  const consultas = useQueryClient();
  const visita = useVisita();
  const perfil = sesion.estado === 'activa' ? sesion.perfil : null;
  // Dando soporte es el acceso a ese hotel, no el propio (#118).
  const empresaId = perfil ? (visita?.hotelId ?? perfil.empresaId) : '';
  const quien = perfil ? (visita?.accesoId ?? perfil.correo) : '';
  const queryKey = claveAcceso(empresaId, quien);
  const consulta = useQuery({
    queryKey,
    queryFn: async () => {
      const r = await casos.cargar();
      // Sin señal sigue el que ya tenía: quitarlo cerraría la pantalla y borraría lo que se está haciendo.
      const anterior = consultas.getQueryData<typeof r>(queryKey);
      return !r.ok && r.error.tipo === 'sin-conexion' && anterior?.ok ? anterior : r;
    },
    enabled: empresaId !== '',
  });
  const datos = consulta.data;
  const elegir = useCallback(
    (sedeId: string) => {
      if (!datos?.ok || !casos.elegir(datos.valor.acceso, sedeId)) return;
      consultas.setQueryData<Resultado<AccesoCargado, ErrorAcceso>>(
        claveAcceso(empresaId, quien),
        exito({ ...datos.valor, sedeActiva: sedeId }),
      );
    },
    [casos, consultas, datos, empresaId, quien],
  );

  if (sesion.estado === 'comprobando') return { estado: 'cargando' };
  if (empresaId === '') return { estado: 'sin-sesion' };
  if (!datos) return { estado: 'cargando' };
  if (!datos.ok) {
    return { estado: 'error', error: datos.error, reintentar: () => void consulta.refetch() };
  }
  const { acceso, sedeActiva } = datos.valor;
  const sede = acceso.sedes.find((s) => s.sedeId === sedeActiva) ?? null;
  return { estado: 'listo', acceso, sede, elegir, puede: (permiso) => puedeEn(sede, permiso) };
}
