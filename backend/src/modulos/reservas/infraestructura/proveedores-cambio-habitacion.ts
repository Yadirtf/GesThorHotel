import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { HABITACIONES_VENDIBLES, type HabitacionesVendibles } from '../../habitaciones';
import { CambiarHabitacion } from '../aplicacion/cambiar-habitacion';
import { PrepararCambioHabitacion } from '../aplicacion/preparar-cambio-habitacion';
import {
  REPOSITORIO_CAMBIO_HABITACION,
  type RepositorioCambioHabitacion,
} from '../aplicacion/puertos/cambio-de-habitacion';
import { REPOSITORIO_LLEGADAS, type RepositorioLlegadas } from '../aplicacion/puertos/llegadas';
import { NombrarReservas } from '../aplicacion/vista-reserva';
import { RepositorioCambioHabitacionPg } from './repositorio-cambio-habitacion-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de cambiar de habitación con el huésped adentro (#103). */
export const PROVEEDORES_CAMBIO_HABITACION: Provider[] = [
  {
    provide: REPOSITORIO_CAMBIO_HABITACION,
    inject: [EJECUTOR_EMPRESA, HABITACIONES_VENDIBLES],
    useFactory: (
      ejecutor: EjecutorEmpresa | null,
      habitaciones: HabitacionesVendibles,
    ): RepositorioCambioHabitacion =>
      ejecutor ? new RepositorioCambioHabitacionPg(ejecutor, habitaciones) : { cambiar: sinBase },
  },
  {
    provide: CambiarHabitacion,
    inject: [REPOSITORIO_CAMBIO_HABITACION, NombrarReservas, RELOJ],
    useFactory: (cambios: RepositorioCambioHabitacion, nombrar: NombrarReservas, reloj: Reloj) =>
      new CambiarHabitacion(cambios, nombrar, reloj),
  },
  {
    provide: PrepararCambioHabitacion,
    inject: [REPOSITORIO_LLEGADAS, NombrarReservas, RELOJ],
    useFactory: (llegadas: RepositorioLlegadas, nombrar: NombrarReservas, reloj: Reloj) =>
      new PrepararCambioHabitacion(llegadas, nombrar, reloj),
  },
];
