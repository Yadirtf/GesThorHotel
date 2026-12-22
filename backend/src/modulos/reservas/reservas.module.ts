import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  HABITACIONES_VENDIBLES,
  HabitacionesModule,
  type HabitacionesVendibles,
} from '../habitaciones';
import { ConsultarDisponibilidad } from './aplicacion/consultar-disponibilidad';
import { OcuparHabitacion } from './aplicacion/ocupar-habitacion';
import { REPOSITORIO_ESTADIAS, type RepositorioEstadias } from './aplicacion/puertos/estadias';
import { RepositorioEstadiasPg } from './infraestructura/repositorio-estadias-pg';
import { DisponibilidadController } from './presentacion/disponibilidad.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de las reservas de la sede: por ahora, la disponibilidad sin sobreventa (#73). */
@Module({
  imports: [HabitacionesModule],
  controllers: [DisponibilidadController],
  providers: [
    {
      provide: REPOSITORIO_ESTADIAS,
      inject: [EJECUTOR_EMPRESA, HABITACIONES_VENDIBLES],
      useFactory: (
        ejecutor: EjecutorEmpresa | null,
        habitaciones: HabitacionesVendibles,
      ): RepositorioEstadias =>
        ejecutor
          ? new RepositorioEstadiasPg(ejecutor, habitaciones)
          : { leer: sinBase, cambiar: sinBase },
    },
    ...[ConsultarDisponibilidad, OcuparHabitacion].map((Caso) => ({
      provide: Caso,
      inject: [REPOSITORIO_ESTADIAS, RELOJ],
      useFactory: (estadias: RepositorioEstadias, reloj: Reloj) => new Caso(estadias, reloj),
    })),
  ],
})
export class ReservasModule {}
