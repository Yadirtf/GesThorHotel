import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { SEDE_VENDIBLE, type SedeVendible } from '../../empresas';
import { HABITACIONES_VENDIBLES, type HabitacionesVendibles } from '../../habitaciones';
import { NOMBRES_HUESPEDES, type NombresHuespedes } from '../../huespedes';
import { HabitacionesParaHoy } from '../aplicacion/habitaciones-para-hoy';
import { PrecioDeVenta } from '../aplicacion/precio-de-venta';
import { REPOSITORIO_LLEGADAS, type RepositorioLlegadas } from '../aplicacion/puertos/llegadas';
import {
  REPOSITORIO_SIN_RESERVA,
  type RepositorioSinReserva,
} from '../aplicacion/puertos/sin-reserva';
import { RecibirSinReserva } from '../aplicacion/recibir-sin-reserva';
import { NombrarReservas } from '../aplicacion/vista-reserva';
import { RepositorioSinReservaPg } from './repositorio-sin-reserva-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de quien llega sin reserva (#103). */
export const PROVEEDORES_SIN_RESERVA: Provider[] = [
  {
    provide: REPOSITORIO_SIN_RESERVA,
    inject: [EJECUTOR_EMPRESA, HABITACIONES_VENDIBLES, SEDE_VENDIBLE],
    useFactory: (
      ejecutor: EjecutorEmpresa | null,
      habitaciones: HabitacionesVendibles,
      sede: SedeVendible,
    ): RepositorioSinReserva =>
      ejecutor ? new RepositorioSinReservaPg(ejecutor, habitaciones, sede) : { recibir: sinBase },
  },
  {
    provide: RecibirSinReserva,
    inject: [REPOSITORIO_SIN_RESERVA, PrecioDeVenta, NOMBRES_HUESPEDES, NombrarReservas, RELOJ],
    useFactory: (
      recepcion: RepositorioSinReserva,
      precio: PrecioDeVenta,
      huespedes: NombresHuespedes,
      nombrar: NombrarReservas,
      reloj: Reloj,
    ) => new RecibirSinReserva(recepcion, precio, huespedes, nombrar, reloj),
  },
  {
    provide: HabitacionesParaHoy,
    inject: [REPOSITORIO_LLEGADAS, RELOJ],
    useFactory: (llegadas: RepositorioLlegadas, reloj: Reloj) =>
      new HabitacionesParaHoy(llegadas, reloj),
  },
];
