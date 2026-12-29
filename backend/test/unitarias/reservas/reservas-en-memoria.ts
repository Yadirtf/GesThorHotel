import { Dinero, fallo, errorDominio, type Fecha } from '@gesthor/dominio';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import { CancelarReserva } from '../../../src/modulos/reservas/aplicacion/cancelar-reserva';
import { ConsultarDisponibilidad } from '../../../src/modulos/reservas/aplicacion/consultar-disponibilidad';
import { ConsultarReservas } from '../../../src/modulos/reservas/aplicacion/consultar-reservas';
import { CrearReserva } from '../../../src/modulos/reservas/aplicacion/crear-reserva';
import { HistorialDeHuesped } from '../../../src/modulos/reservas/aplicacion/historial-de-huesped';
import type { RepositorioEstadias } from '../../../src/modulos/reservas/aplicacion/puertos/estadias';
import { PrecioDeVenta } from '../../../src/modulos/reservas/aplicacion/precio-de-venta';
import type {
  RepositorioReservas,
  ReservaNueva,
} from '../../../src/modulos/reservas/aplicacion/puertos/reservas';
import type { Grupo } from '../../../src/modulos/reservas/dominio/grupo';
import { NombrarReservas } from '../../../src/modulos/reservas/aplicacion/vista-reserva';
import type { Condiciones } from '../../../src/modulos/reservas/dominio/cancelacion';
import type { TipoConHabitaciones } from '../../../src/modulos/reservas/dominio/disponibilidad';
import {
  nochesSinServicio,
  tocaSinServicio,
} from '../../../src/modulos/reservas/dominio/fuera-de-servicio';
import type { Noches } from '../../../src/modulos/reservas/dominio/noches';
import type { Ocupacion } from '../../../src/modulos/reservas/dominio/otras-fechas';
import type { Reserva } from '../../../src/modulos/reservas/dominio/reserva';
import { CotizarEstadias } from '../../../src/modulos/tarifas/aplicacion/cotizar-estadias';
import type { RepositorioTarifas } from '../../../src/modulos/tarifas/aplicacion/puertos/tarifario';
import type { Plan, PrecioTipo, Temporada } from '../../../src/modulos/tarifas/dominio/tarifario';

import { aQuienEnMemoria, uuid } from './a-quien-en-memoria';

export { ANA, ANDINOS, RETIRADO, uuid } from './a-quien-en-memoria';
export const quien = {
  empresaId: uuid(90),
  cuentaId: uuid(91),
  acceso: { sedeActivaId: uuid(92), sedes: [{ sedeId: uuid(92) }] },
} as unknown as Solicitante;

/** Doble para 2 con dos habitaciones, Suite para 4 con una, y Nueva sin precio. */
export const TIPOS: readonly TipoConHabitaciones[] = [
  { tipoId: uuid(1), nombre: 'Doble', capacidad: 2, habitaciones: [uuid(101), uuid(102)] },
  { tipoId: uuid(2), nombre: 'Suite', capacidad: 4, habitaciones: [uuid(201)] },
  { tipoId: uuid(3), nombre: 'Nueva', capacidad: 2, habitaciones: [uuid(301)] },
];
const precio = (tipo: number, pesos: bigint): PrecioTipo => ({
  tipoId: uuid(tipo),
  precio: Dinero.dePesos(pesos),
  porPersonas: null,
});

/** La sede entera en memoria: inventario, tarifas, huéspedes y reservas. */
export function sedeEnMemoria(tipos = TIPOS, ahora = '2026-12-22T15:00:00Z') {
  const ocupaciones: Ocupacion[] = [];
  const reservas: Reserva[] = [];
  const grupos: Grupo[] = [];
  const eventos: EventoDominio[] = [];
  const tarifas = {
    base: [precio(1, 180_000n), precio(2, 400_000n)],
    temporadas: [] as Temporada[],
    planes: [] as Plan[],
  };
  /** Qué plan tiene cada empresa. */
  const convenios = new Map<string, string>();
  const cerradas: string[] = [];
  const { huespedes, nombresCompanias, leerCompania, ...aQuien } = aQuienEnMemoria();
  const estado = { ahora, sedeActiva: true, lecturasDeTarifas: 0 };
  const condiciones: { -readonly [K in keyof Condiciones]: Condiciones[K] } = {
    horaEntrada: '15:00',
    diasCancelacionGratis: 1,
    noReembolsableDesde: null,
  };
  const ocupadas = (noches: Noches, hoy: Fecha) =>
    new Set([
      ...(tocaSinServicio(noches, hoy) ? cerradas : []),
      ...ocupaciones
        .filter((o) => o.salida > noches.entrada && o.entrada < noches.salida)
        .map((o) => o.habitacionId),
    ]);
  const estadias: RepositorioEstadias = {
    leer: (_, noches, hoy) => Promise.resolve({ tipos, ocupadas: ocupadas(noches, hoy) }),
    ocupaciones: (_, __, hoy) =>
      Promise.resolve([
        ...ocupaciones,
        ...cerradas.map((habitacionId) => ({ habitacionId, ...nochesSinServicio(hoy) })),
      ]),
  };
  const paraCancelar = (id: string) => {
    const reserva = reservas.find((r) => r.reservaId === id);
    return Promise.resolve(
      reserva ? { reserva, politica: 1, condiciones: { ...condiciones } } : null,
    );
  };
  const guardarReservas = (nuevas: readonly ReservaNueva[], grupoId: string | null) => {
    const numeros = new Map<string, number>();
    const grupo = grupos.find((g) => g.grupoId === grupoId) ?? null;
    for (const { habitacionId, noches, noReembolsableDesde, ...datos } of nuevas) {
      const numero = 1001 + reservas.length;
      const total = noches.reduce((t, n) => t.sumar(n.precio), Dinero.cero());
      ocupaciones.push({ habitacionId, entrada: datos.entrada, salida: datos.salida });
      const noReembolsable = noReembolsableDesde !== null;
      reservas.push({
        ...datos,
        numero,
        total,
        noReembolsable,
        grupo,
        cancelacion: null,
        llegada: null,
        cierre: null,
      });
      condiciones.noReembolsableDesde = noReembolsableDesde;
      numeros.set(datos.reservaId, numero);
    }
    return Promise.resolve({ numeros, politica: 1 });
  };
  const repositorio: RepositorioReservas = {
    porNumero: (_, numero) => Promise.resolve(reservas.find((r) => r.numero === numero) ?? null),
    porId: (_, id) => Promise.resolve(reservas.find((r) => r.reservaId === id) ?? null),
    varias: (_, ids) => Promise.resolve(reservas.filter((r) => ids.includes(r.reservaId))),
    paraCancelar: (_, id) => paraCancelar(id),
    ultimas: (_, antesDe, maximo) =>
      Promise.resolve(
        reservas
          .filter((r) => antesDe === null || r.numero < antesDe)
          .sort((a, b) => b.numero - a.numero)
          .slice(0, maximo),
      ),
    deHuesped: ({ sedeActivaId, sedesPermitidas }, id, maximo) =>
      Promise.resolve(
        reservas
          .filter((r) => r.huespedId === id && sedesPermitidas.includes(sedeActivaId))
          .sort((a, b) => b.entrada.localeCompare(a.entrada))
          .slice(0, maximo)
          .map((r) => ({ ...r, sedeId: sedeActivaId })),
      ),
    cambiar: (_, trabajo) =>
      trabajo({
        leer: (id) => Promise.resolve(reservas.find((r) => r.reservaId === id) ?? null),
        habitacionDe: (id) =>
          Promise.resolve(
            ocupaciones[reservas.findIndex((r) => r.reservaId === id)]?.habitacionId ?? null,
          ),
        paraCancelar,
        cancelar: (id, cancelacion) => {
          const i = reservas.findIndex((r) => r.reservaId === id);
          reservas[i] = { ...reservas[i]!, cancelacion };
          // Las ocupaciones van en el mismo orden que las reservas.
          ocupaciones[i] = { ...ocupaciones[i]!, habitacionId: 'libre' };
          return Promise.resolve();
        },
        retenerSede: () => Promise.resolve(estado.sedeActiva),
        retenerActivas: (tipoId) =>
          Promise.resolve(tipos.find((t) => t.tipoId === tipoId)?.habitaciones ?? []),
        ocupadas: (noches, hoy) => Promise.resolve(ocupadas(noches, hoy)),
        fueraDeServicio: () => Promise.resolve(new Set(cerradas)),
        crear: guardarReservas,
        registrar: (evento) => Promise.resolve(void eventos.push(evento)),
      }),
  };
  const precios = new CotizarEstadias({
    leer: (_contexto: unknown, compania?: string | null) => {
      estado.lecturasDeTarifas += 1;
      return Promise.resolve({ ...tarifas, convenio: convenios.get(compania ?? '') ?? null });
    },
    cambiar: () => Promise.resolve(fallo(errorDominio('x', 'x'))),
  } as unknown as RepositorioTarifas);
  const reloj = { ahora: () => new Date(estado.ahora) };
  const inventario = {
    leer: () => Promise.resolve(new Map(tipos.map((t) => [t.tipoId, t.nombre]))),
  };
  const precioDeVenta = new PrecioDeVenta(estadias, precios, huespedes, leerCompania);
  const nombrar = new NombrarReservas(
    inventario,
    huespedes,
    { leer: () => Promise.resolve(new Map(tarifas.planes.map((p) => [p.planId, p]))) },
    nombresCompanias,
    reloj,
  );
  return {
    cerradas,
    convenios,
    ...{ ...aQuien, nombresCompanias, leerCompania },
    ocupaciones,
    reservas,
    eventos,
    tarifas,
    estado,
    estadias,
    condiciones,
    precios,
    nombrar,
    cotizar: new ConsultarDisponibilidad(estadias, precios, leerCompania, reloj),
    crear: new CrearReserva(repositorio, precioDeVenta, nombrar, reloj),
    ventas: repositorio,
    // Lo que usan los grupos en memoria (#93).
    ...{ grupos, tipos, inventario, huespedes, reloj, precioDeVenta, ocupadas, guardarReservas },
    ultimas: new ConsultarReservas(repositorio, nombrar, reloj),
    cancelar: new CancelarReserva(repositorio, nombrar, reloj),
    historial: new HistorialDeHuesped(repositorio, inventario, huespedes),
  };
}
