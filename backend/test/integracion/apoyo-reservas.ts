import { randomUUID } from 'node:crypto';
import { fechaEn, sumarDias } from '@gesthor/dominio';
import { beforeAll, expect } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { sedeVendiblePg } from '../../src/modulos/empresas/infraestructura/sede-vendible-pg';
import { CompaniasBrevesPg } from '../../src/modulos/companias/infraestructura/companias-breves-pg';
import { NombresCompaniasPg } from '../../src/modulos/companias/infraestructura/repositorio-companias-pg';
import { NombresHuespedesPg } from '../../src/modulos/huespedes/infraestructura/nombres-huespedes-pg';
import { NombresInventarioPg } from '../../src/modulos/habitaciones/infraestructura/nombres-inventario-pg';
import { habitacionesVendiblesPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg';
import { ApartarHabitaciones } from '../../src/modulos/reservas/aplicacion/apartar-habitaciones';
import { CambiarApartadas } from '../../src/modulos/reservas/aplicacion/cambiar-apartadas';
import { RepositorioBloqueosPg } from '../../src/modulos/reservas/infraestructura/repositorio-bloqueos-pg';
import { CancelarReserva } from '../../src/modulos/reservas/aplicacion/cancelar-reserva';
import { ConsultarDisponibilidad } from '../../src/modulos/reservas/aplicacion/consultar-disponibilidad';
import { ConsultarReservas } from '../../src/modulos/reservas/aplicacion/consultar-reservas';
import { ConsultarGrupos } from '../../src/modulos/reservas/aplicacion/consultar-grupos';
import { PrecioDeVenta } from '../../src/modulos/reservas/aplicacion/precio-de-venta';
import { QuienResponde } from '../../src/modulos/reservas/aplicacion/quien-responde';
import { VenderGrupo } from '../../src/modulos/reservas/aplicacion/vender-grupo';
import { RepositorioGruposPg } from '../../src/modulos/reservas/infraestructura/repositorio-grupos-pg';
import { CrearReserva } from '../../src/modulos/reservas/aplicacion/crear-reserva';
import { NombrarReservas } from '../../src/modulos/reservas/aplicacion/vista-reserva';
import { RepositorioEstadiasPg } from '../../src/modulos/reservas/infraestructura/repositorio-estadias-pg';
import { RepositorioReservasPg } from '../../src/modulos/reservas/infraestructura/repositorio-reservas-pg';
import { CotizarEstadias } from '../../src/modulos/tarifas/aplicacion/cotizar-estadias';
import type { LeerCompania } from '../../src/modulos/reservas/aplicacion/puertos/nombres';
import { NombresPlanesPg } from '../../src/modulos/tarifas/infraestructura/nombres-planes-pg';
import { RepositorioTarifasPg } from '../../src/modulos/tarifas/infraestructura/repositorio-tarifas-pg';
import { SEMBRAR_ESTADIA } from './rls/sembrar-estadia';
import {
  codigo,
  habitaciones,
  type Hotel,
  hotelNuevo,
  lote,
  s,
  tipoNuevo,
  tipos,
} from './apoyo-habitaciones';

/** Casos de uso de reservas (#73, #80) sobre la base real, con un hotel nuevo por archivo de prueba. */
/** Los turnos en memoria van por ejecutor: con otro, solo la base ordena, como entre dos procesos de la API. */
export const otroEjecutor = (): EjecutorEmpresa => ({
  ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t),
});
export const ejecutor = otroEjecutor();
const reloj = { ahora: () => new Date() };
const HOY = fechaEn(new Date(), ZONA_HOTEL);
export const dia = (n: number) => sumarDias(HOY, n);
const estadias = new RepositorioEstadiasPg(ejecutor, habitacionesVendiblesPg);
export const precios = new CotizarEstadias(new RepositorioTarifasPg(ejecutor));
const huespedes = new NombresHuespedesPg(ejecutor);
const leerCompania: LeerCompania = (ctx, id) => new CompaniasBrevesPg(ejecutor).leer(ctx, id);
export const precioDeVenta = new PrecioDeVenta(estadias, precios, huespedes, leerCompania);
export const nombrar = new NombrarReservas(
  new NombresInventarioPg(ejecutor),
  huespedes,
  new NombresPlanesPg(ejecutor),
  new NombresCompaniasPg(ejecutor),
  reloj,
);
export const reservas = () =>
  new RepositorioReservasPg(otroEjecutor(), habitacionesVendiblesPg, sedeVendiblePg);
/** Cada una tiene sus propios turnos en memoria, como dos procesos de la API. */
const instancia = () => new CrearReserva(reservas(), precioDeVenta, nombrar, reloj);
const repositorioGrupos = () =>
  new RepositorioGruposPg(otroEjecutor(), habitacionesVendiblesPg, sedeVendiblePg);
const repositorioBloqueos = () =>
  new RepositorioBloqueosPg(otroEjecutor(), habitacionesVendiblesPg, sedeVendiblePg);
/** Con sus propios turnos, como otro proceso de la API. */
export const vendedorDeGrupos = () => new VenderGrupo(repositorioGrupos(), precioDeVenta, reloj);
export const consultarGrupos = new ConsultarGrupos(
  repositorioGrupos(),
  repositorioBloqueos(),
  new NombresInventarioPg(ejecutor),
  huespedes,
  new NombresCompaniasPg(ejecutor),
  leerCompania,
  nombrar,
  reloj,
);
const quienResponde = new QuienResponde(huespedes, leerCompania);
export const apartador = () =>
  new ApartarHabitaciones(
    repositorioBloqueos(),
    repositorioGrupos(),
    estadias,
    precios,
    quienResponde,
    reloj,
  );
export const cambiarApartadas = new CambiarApartadas(repositorioBloqueos(), quienResponde, reloj);
export const crear = instancia();
export const otraInstancia = instancia();
export const cotizar = new ConsultarDisponibilidad(estadias, precios, leerCompania, reloj);
export const ultimas = new ConsultarReservas(reservas(), nombrar, reloj);
export const cancelar = new CancelarReserva(reservas(), nombrar, reloj);
/** La misma, con el reloj donde haga falta. */
export const cancelarEn = (ahora: Date) =>
  new CancelarReserva(reservas(), nombrar, { ahora: () => ahora });

export let hotel: Hotel;
beforeAll(async () => {
  hotel = await hotelNuevo();
});

/** Un tipo para dos, a $ 120.000 la noche, con sus habitaciones; ids en orden de número. */
export async function tipoCon(cuantas: number, en: Solicitante = hotel.centro) {
  const t = tipoNuevo();
  expect(codigo(await tipos.crear(en, t))).toBe('ok');
  const prefijo = randomUUID().slice(0, 6);
  const numeros = Array.from({ length: cuantas }, (_, i) => `${prefijo}-${10 + i}`);
  const l = lote(t.tipoId, numeros);
  expect(codigo(await habitaciones.agregar(en, l))).toBe('ok');
  await s.admin.pool.query(
    'INSERT INTO tarifas_base (empresa_id, sede_id, tipo_id, precio) VALUES ($1, $2, $3, 120000)',
    [en.empresaId, en.acceso.sedeActivaId, t.tipoId],
  );
  return { ...t, ids: l.habitaciones.map((h) => h.habitacionId) };
}
export const pedido = (tipoId: string, desde = 10, hasta = 12) => ({
  reservaId: randomUUID() as string,
  tipoId,
  entrada: dia(desde) as string,
  salida: dia(hasta) as string,
  personas: 2,
  huespedId: null as string | null,
  planId: null as string | null,
  companiaId: null as string | null,
  habitacionId: null as string | null,
  totalVisto: `${(hasta - desde) * 120_000}.00`,
});
export const cotizacion = async (
  desde = 10,
  hasta = 12,
  quien = hotel.centro,
  personas = 2,
  companiaId: string | null = null,
) => {
  const fechas = { entrada: dia(desde), salida: dia(hasta) };
  const r = await cotizar.ejecutar(quien, { fechas, personas, companiaId });
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
};
export const libres = async (tipoId: string, desde = 10, hasta = 12, quien = hotel.centro) =>
  (await cotizacion(desde, hasta, quien)).tipos.find((t) => t.tipoId === tipoId)?.libres;
export const insertar = (
  habitacionId: string,
  desde: string,
  hasta: string,
  empresaId = hotel.empresaId,
) => s.admin.pool.query(SEMBRAR_ESTADIA, [empresaId, habitacionId, desde, hasta]);
export const estadiasDe = async (ids: readonly string[]) =>
  (
    await s.admin.pool.query<{ habitacion_id: string }>(
      'SELECT habitacion_id FROM estadias WHERE habitacion_id = ANY($1)',
      [ids],
    )
  ).rows.map((e) => e.habitacion_id);
