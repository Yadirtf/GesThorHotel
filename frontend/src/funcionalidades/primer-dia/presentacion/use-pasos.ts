import type { Resultado } from '@gesthor/dominio';
import { useMiembros, usePendientes } from '@/funcionalidades/equipo';
import { useInventario } from '@/funcionalidades/habitaciones';
import { useSedes } from '@/funcionalidades/sedes';
import { useTarifas } from '@/funcionalidades/tarifas';

import { type EstadoPaso, pasosDe } from '../dominio/pasos';

export type LecturaPasos =
  | { readonly estado: 'cargando' }
  | {
      readonly estado: 'fallo';
      readonly sinConexion: boolean;
      readonly reintentando: boolean;
      readonly reintentar: () => void;
    }
  | { readonly estado: 'listo'; readonly pasos: readonly EstadoPaso[] };

interface Consulta {
  readonly data: Resultado<unknown, { readonly tipo: string }> | undefined;
  readonly isFetching: boolean;
  readonly refetch: () => Promise<unknown>;
}

/** Si una falla, fallan todas: nunca se dice que falta algo que no se pudo leer. */
function loQueFalta(consultas: readonly Consulta[]): Exclude<LecturaPasos, { estado: 'listo' }> {
  const fallidas = consultas.filter(({ data }) => data && !data.ok);
  if (fallidas.length === 0) return { estado: 'cargando' };
  return {
    estado: 'fallo',
    sinConexion: fallidas.some(
      ({ data }) => data && !data.ok && data.error.tipo === 'sin-conexion',
    ),
    reintentando: fallidas.some((c) => c.isFetching),
    reintentar: () => {
      for (const consulta of fallidas) void consulta.refetch();
    },
  };
}

/** Los del administrador: habitaciones y precios de su sede. */
export function usePasosDeSede(sedeId: string): LecturaPasos {
  const inventario = useInventario(sedeId);
  const tarifas = useTarifas(sedeId);
  if (!inventario.data?.ok || !tarifas.data?.ok) return loQueFalta([inventario, tarifas]);
  const { habitaciones } = inventario.data.valor;
  const conPrecio = tarifas.data.valor.base;
  return {
    estado: 'listo',
    pasos: pasosDe({ sedeId, habitaciones, conPrecio, dueno: null }),
  };
}

/** Los del dueño: además, la sede y su equipo. */
export function usePasosDelDueno(sedeId: string, miembroId: string | null): LecturaPasos {
  const inventario = useInventario(sedeId);
  const tarifas = useTarifas(sedeId);
  const sedes = useSedes();
  const miembros = useMiembros(sedeId);
  const pendientes = usePendientes(sedeId, true);
  if (
    !inventario.data?.ok ||
    !tarifas.data?.ok ||
    !sedes.data?.ok ||
    !miembros.data?.ok ||
    !pendientes.data?.ok
  ) {
    return loQueFalta([inventario, tarifas, sedes, miembros, pendientes]);
  }
  return {
    estado: 'listo',
    pasos: pasosDe({
      sedeId,
      habitaciones: inventario.data.valor.habitaciones,
      conPrecio: tarifas.data.valor.base,
      dueno: {
        municipio: sedes.data.valor.find((s) => s.sedeId === sedeId)?.municipio?.nombre ?? null,
        miembroId,
        personas: miembros.data.valor,
        invitaciones: pendientes.data.valor,
      },
    }),
  };
}
