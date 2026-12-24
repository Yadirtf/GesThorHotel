import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  COMPANIAS_BREVES,
  type CompaniasBreves,
  NOMBRES_COMPANIAS,
  type NombresCompanias,
} from '../../companias';
import { SEDE_VENDIBLE, type SedeVendible } from '../../empresas';
import {
  HABITACIONES_VENDIBLES,
  type HabitacionesVendibles,
  NOMBRES_INVENTARIO,
  type NombresInventario,
} from '../../habitaciones';
import { NOMBRES_HUESPEDES, type NombresHuespedes } from '../../huespedes';
import { CotizarEstadias, NOMBRES_PLANES, type NombresPlanes } from '../../tarifas';
import { CancelarReserva } from '../aplicacion/cancelar-reserva';
import { ConsultarCalendario } from '../aplicacion/consultar-calendario';
import { ConsultarDisponibilidad } from '../aplicacion/consultar-disponibilidad';
import { ConsultarReservas } from '../aplicacion/consultar-reservas';
import { CrearReserva } from '../aplicacion/crear-reserva';
import { HistorialDeHuesped } from '../aplicacion/historial-de-huesped';
import { PrecioDeVenta } from '../aplicacion/precio-de-venta';
import {
  REPOSITORIO_CALENDARIO,
  type RepositorioCalendario,
} from '../aplicacion/puertos/calendario';
import { REPOSITORIO_ESTADIAS, type RepositorioEstadias } from '../aplicacion/puertos/estadias';
import {
  PRECIOS_DE_ESTADIA,
  type PreciosDeEstadia,
} from '../aplicacion/puertos/precios-de-estadia';
import { REPOSITORIO_RESERVAS, type RepositorioReservas } from '../aplicacion/puertos/reservas';
import { RESERVAS_NOMBRADAS } from '../aplicacion/puertos/reservas-nombradas';
import { NombrarReservas } from '../aplicacion/vista-reserva';
import { CalendarioPg } from './calendario-pg';
import { RepositorioEstadiasPg } from './repositorio-estadias-pg';
import { RepositorioReservasPg } from './repositorio-reservas-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de la venta de noches: disponibilidad con precio (#73) y reservas (#80). */
export const PROVEEDORES_RESERVAS: Provider[] = [
  {
    provide: REPOSITORIO_ESTADIAS,
    inject: [EJECUTOR_EMPRESA, HABITACIONES_VENDIBLES],
    useFactory: (
      ejecutor: EjecutorEmpresa | null,
      habitaciones: HabitacionesVendibles,
    ): RepositorioEstadias =>
      ejecutor
        ? new RepositorioEstadiasPg(ejecutor, habitaciones)
        : { leer: sinBase, ocupaciones: sinBase },
  },
  {
    provide: REPOSITORIO_RESERVAS,
    inject: [EJECUTOR_EMPRESA, HABITACIONES_VENDIBLES, SEDE_VENDIBLE],
    useFactory: (
      ejecutor: EjecutorEmpresa | null,
      habitaciones: HabitacionesVendibles,
      sede: SedeVendible,
    ): RepositorioReservas =>
      ejecutor
        ? new RepositorioReservasPg(ejecutor, habitaciones, sede)
        : {
            ultimas: sinBase,
            porNumero: sinBase,
            porId: sinBase,
            varias: sinBase,
            deHuesped: sinBase,
            paraCancelar: sinBase,
            cambiar: sinBase,
          },
  },
  {
    provide: REPOSITORIO_CALENDARIO,
    inject: [EJECUTOR_EMPRESA, HABITACIONES_VENDIBLES],
    useFactory: (
      ejecutor: EjecutorEmpresa | null,
      habitaciones: HabitacionesVendibles,
    ): RepositorioCalendario =>
      ejecutor ? new CalendarioPg(ejecutor, habitaciones) : { leer: sinBase },
  },
  {
    provide: ConsultarCalendario,
    inject: [REPOSITORIO_CALENDARIO, NOMBRES_HUESPEDES, NOMBRES_COMPANIAS, RELOJ],
    useFactory: (
      calendario: RepositorioCalendario,
      huespedes: NombresHuespedes,
      companias: NombresCompanias,
      reloj: Reloj,
    ) => new ConsultarCalendario(calendario, huespedes, companias, reloj),
  },
  { provide: PRECIOS_DE_ESTADIA, useExisting: CotizarEstadias },
  {
    provide: ConsultarDisponibilidad,
    inject: [REPOSITORIO_ESTADIAS, PRECIOS_DE_ESTADIA, COMPANIAS_BREVES, RELOJ],
    useFactory: (
      estadias: RepositorioEstadias,
      precios: PreciosDeEstadia,
      companias: CompaniasBreves,
      reloj: Reloj,
    ) =>
      new ConsultarDisponibilidad(estadias, precios, (ctx, id) => companias.leer(ctx, id), reloj),
  },
  {
    provide: NombrarReservas,
    inject: [NOMBRES_INVENTARIO, NOMBRES_HUESPEDES, NOMBRES_PLANES, NOMBRES_COMPANIAS, RELOJ],
    useFactory: (
      inventario: NombresInventario,
      huespedes: NombresHuespedes,
      planes: NombresPlanes,
      companias: NombresCompanias,
      reloj: Reloj,
    ) => new NombrarReservas(inventario, huespedes, planes, companias, reloj),
  },
  {
    provide: ConsultarReservas,
    inject: [REPOSITORIO_RESERVAS, NombrarReservas, RELOJ],
    useFactory: (reservas: RepositorioReservas, nombrar: NombrarReservas, reloj: Reloj) =>
      new ConsultarReservas(reservas, nombrar, reloj),
  },
  { provide: RESERVAS_NOMBRADAS, useExisting: ConsultarReservas },
  {
    provide: HistorialDeHuesped,
    inject: [REPOSITORIO_RESERVAS, NOMBRES_INVENTARIO, NOMBRES_HUESPEDES],
    useFactory: (
      reservas: RepositorioReservas,
      inventario: NombresInventario,
      huespedes: NombresHuespedes,
    ) => new HistorialDeHuesped(reservas, inventario, huespedes),
  },
  {
    provide: CancelarReserva,
    inject: [REPOSITORIO_RESERVAS, NombrarReservas, RELOJ],
    useFactory: (reservas: RepositorioReservas, nombrar: NombrarReservas, reloj: Reloj) =>
      new CancelarReserva(reservas, nombrar, reloj),
  },
  {
    provide: CrearReserva,
    inject: [REPOSITORIO_RESERVAS, PrecioDeVenta, NombrarReservas, RELOJ],
    useFactory: (
      reservas: RepositorioReservas,
      precio: PrecioDeVenta,
      nombrar: NombrarReservas,
      reloj: Reloj,
    ) => new CrearReserva(reservas, precio, nombrar, reloj),
  },
  {
    provide: PrecioDeVenta,
    inject: [REPOSITORIO_ESTADIAS, PRECIOS_DE_ESTADIA, NOMBRES_HUESPEDES, COMPANIAS_BREVES],
    useFactory: (
      estadias: RepositorioEstadias,
      precios: PreciosDeEstadia,
      huespedes: NombresHuespedes,
      companias: CompaniasBreves,
    ) => new PrecioDeVenta(estadias, precios, huespedes, (ctx, id) => companias.leer(ctx, id)),
  },
];
