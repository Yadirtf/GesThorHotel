import type { Fecha } from '@gesthor/dominio';
import { ApartarHabitaciones } from '../../../src/modulos/reservas/aplicacion/apartar-habitaciones';
import { CambiarApartadas } from '../../../src/modulos/reservas/aplicacion/cambiar-apartadas';
import { ConsultarGrupos } from '../../../src/modulos/reservas/aplicacion/consultar-grupos';
import type { RepositorioGrupos } from '../../../src/modulos/reservas/aplicacion/puertos/grupos';
import {
  type PedidoDeGrupo,
  VenderGrupo,
} from '../../../src/modulos/reservas/aplicacion/vender-grupo';
import { bloqueosEnMemoria } from './bloqueos-en-memoria';
import { ANA, sedeEnMemoria, uuid } from './reservas-en-memoria';

/** Dos Dobles por dos noches, a $ 180.000. */
export const pedidoGrupo = (cambios: Partial<PedidoDeGrupo> = {}): PedidoDeGrupo => ({
  grupoId: uuid(700),
  responsableId: ANA,
  companiaId: null,
  entrada: '2027-01-10',
  salida: '2027-01-12',
  planId: null,
  habitaciones: [
    { reservaId: uuid(801), tipoId: uuid(1), personas: 2 },
    { reservaId: uuid(802), tipoId: uuid(1), personas: 1 },
  ],
  totalVisto: '720000.00',
  ...cambios,
});

/** Los grupos sobre la sede en memoria. */
export function gruposEnMemoria(sede = sedeEnMemoria()) {
  const leer = (grupoId: string) => {
    const grupo = sede.grupos.find((g) => g.grupoId === grupoId);
    const reservas = sede.reservas.filter((r) => r.grupo?.grupoId === grupoId);
    return Promise.resolve(grupo ? { ...grupo, reservas } : null);
  };
  const repositorio: RepositorioGrupos = {
    leer: (_, id) => leer(id),
    vigentes: (_, hoy, maximo) =>
      Promise.resolve(
        sede.grupos
          .flatMap((g) => {
            const enPie = sede.reservas.filter(
              (r) => r.grupo?.grupoId === g.grupoId && !r.cancelacion && r.salida >= hoy,
            );
            const [entrada] = enPie.map((r) => r.entrada).sort();
            const salida = enPie
              .map((r) => r.salida)
              .sort()
              .at(-1);
            return entrada && salida
              ? [{ ...g, entrada, salida, habitaciones: enPie.length, apartadas: 0 }]
              : ([] as never[]);
          })
          .sort((a, b) => a.entrada.localeCompare(b.entrada))
          .slice(0, maximo),
      ),
    cambiar: (_, trabajo) =>
      trabajo({
        leer: async (id) => {
          const grupo = await leer(id);
          return grupo && { ...grupo, enPie: grupo.reservas.filter((r) => !r.cancelacion).length };
        },
        leerBloqueo: (id) =>
          Promise.resolve(bloqueos.bloqueos.find((b) => b.bloqueoId === id) ?? null),
        confirmarApartadas: (id, tomadas, todas) => {
          const i = bloqueos.bloqueos.findIndex((b) => b.bloqueoId === id);
          const bloqueo = bloqueos.bloqueos[i]!;
          const habitaciones = bloqueo.habitaciones.map((h) =>
            tomadas.includes(h.habitacionId) ? { ...h, confirmada: true } : h,
          );
          bloqueos.bloqueos[i] = { ...bloqueo, soltado: todas, habitaciones };
          return Promise.resolve();
        },
        leerReservas: (ids) =>
          Promise.resolve(sede.reservas.filter((r) => ids.includes(r.reservaId))),
        retenerSede: () => Promise.resolve(sede.estado.sedeActiva),
        retenerActivas: (ids) =>
          Promise.resolve(
            new Map(
              sede.tipos
                .filter((t) => ids.includes(t.tipoId))
                .map((t) => [t.tipoId, t.habitaciones]),
            ),
          ),
        ocupadas: (noches, hoy: Fecha) => Promise.resolve(sede.ocupadas(noches, hoy)),
        fueraDeServicio: () => Promise.resolve(new Set(sede.cerradas)),
        crearGrupo: (nuevo) => {
          const grupo = { ...nuevo, numero: sede.grupos.length + 1 };
          sede.grupos.push(grupo);
          return Promise.resolve(grupo);
        },
        crear: sede.guardarReservas,
        registrar: (eventos) => Promise.resolve(void sede.eventos.push(...eventos)),
      }),
  };
  const bloqueos = bloqueosEnMemoria(sede, leer);
  return {
    ...sede,
    ...bloqueos,
    sueltas: sede.crear,
    repositorioGrupos: repositorio,
    vender: new VenderGrupo(repositorio, sede.precioDeVenta, sede.reloj),
    consultar: new ConsultarGrupos(
      repositorio,
      bloqueos.repositorioBloqueos,
      sede.inventario,
      sede.huespedes,
      sede.nombresCompanias,
      sede.leerCompania,
      sede.nombrar,
      sede.reloj,
    ),
    apartar: new ApartarHabitaciones(
      bloqueos.repositorioBloqueos,
      repositorio,
      sede.estadias,
      sede.precios,
      sede.quienResponde,
      sede.reloj,
    ),
    cambiarApartadas: new CambiarApartadas(
      bloqueos.repositorioBloqueos,
      sede.quienResponde,
      sede.reloj,
    ),
  };
}
