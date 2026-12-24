import type { Fecha } from '@gesthor/dominio';
import type { RepositorioBloqueos } from '../../../src/modulos/reservas/aplicacion/puertos/bloqueos';
import type { GrupoConReservas } from '../../../src/modulos/reservas/aplicacion/puertos/grupos';
import {
  type BloqueoConHabitaciones,
  sigueVivo,
  sinConfirmar,
} from '../../../src/modulos/reservas/dominio/bloqueo';
import type { sedeEnMemoria } from './reservas-en-memoria';

/** Lo apartado para los grupos sobre la sede en memoria (#93). */
export function bloqueosEnMemoria(
  sede: ReturnType<typeof sedeEnMemoria>,
  leerGrupo: (id: string) => Promise<GrupoConReservas | null>,
) {
  const bloqueos: BloqueoConHabitaciones[] = [];
  const vivos = (hoy: Fecha) => bloqueos.filter((b) => sigueVivo(b, hoy));
  const repositorioBloqueos: RepositorioBloqueos = {
    responsableDe: async (_, id) => {
      const grupoId = bloqueos.find((b) => b.bloqueoId === id)?.grupoId;
      return (grupoId && (await leerGrupo(grupoId))?.responsableId) ?? null;
    },
    vivosDe: (_, grupoId, hoy) => Promise.resolve(vivos(hoy).filter((b) => b.grupoId === grupoId)),
    cambiar: (_, trabajo) =>
      trabajo({
        leer: async (id) => {
          const grupo = await leerGrupo(id);
          return grupo && { ...grupo, enPie: grupo.reservas.length };
        },
        leerBloqueo: (id) => Promise.resolve(bloqueos.find((b) => b.bloqueoId === id) ?? null),
        contarVivos: (grupoId, hoy) =>
          Promise.resolve({
            enSede: vivos(hoy).length,
            enGrupo: vivos(hoy).filter((b) => b.grupoId === grupoId).length,
          }),
        retenerSede: () => Promise.resolve(sede.estado.sedeActiva),
        retenerActivas: (ids) =>
          Promise.resolve(
            new Map(
              sede.tipos
                .filter((t) => ids.includes(t.tipoId))
                .map((t) => [t.tipoId, t.habitaciones]),
            ),
          ),
        ocupadas: (noches, hoy) =>
          Promise.resolve(
            new Set([
              ...sede.ocupadas(noches, hoy),
              ...vivos(hoy)
                .filter((b) => b.salida > noches.entrada && b.entrada < noches.salida)
                .flatMap((b) => sinConfirmar(b.habitaciones).map((h) => h.habitacionId)),
            ]),
          ),
        fueraDeServicio: () => Promise.resolve(new Set(sede.cerradas)),
        crearGrupo: (nuevo) => {
          const grupo = { ...nuevo, numero: sede.grupos.length + 1 };
          sede.grupos.push(grupo);
          return Promise.resolve(grupo);
        },
        crear: (bloqueo, habitaciones) =>
          Promise.resolve(
            void bloqueos.push({
              ...{ ...bloqueo, soltado: false },
              habitaciones: habitaciones.map((h) => ({ ...h, confirmada: false })),
            }),
          ),
        cambiar: (id, cambio) => {
          const i = bloqueos.findIndex((b) => b.bloqueoId === id);
          bloqueos[i] = { ...bloqueos[i]!, ...cambio };
          return Promise.resolve();
        },
        registrar: (eventos) => Promise.resolve(void sede.eventos.push(...eventos)),
      }),
  };
  return { bloqueos, repositorioBloqueos };
}
