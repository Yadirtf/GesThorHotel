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
import { GestionarPoliticas } from './aplicacion/gestionar-politicas';
import { OcuparHabitacion } from './aplicacion/ocupar-habitacion';
import { REPOSITORIO_ESTADIAS, type RepositorioEstadias } from './aplicacion/puertos/estadias';
import { REPOSITORIO_POLITICAS, type RepositorioPoliticas } from './aplicacion/puertos/politicas';
import { RepositorioPoliticasPg } from './infraestructura/politicas-pg';
import { RepositorioEstadiasPg } from './infraestructura/repositorio-estadias-pg';
import { DisponibilidadController } from './presentacion/disponibilidad.controller';
import { PoliticasController } from './presentacion/politicas.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de las reservas de la sede: la disponibilidad sin sobreventa (#73) y sus políticas (#70). */
@Module({
  imports: [HabitacionesModule],
  controllers: [DisponibilidadController, PoliticasController],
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
    {
      provide: REPOSITORIO_POLITICAS,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioPoliticas =>
        ejecutor ? new RepositorioPoliticasPg(ejecutor) : { leer: sinBase, cambiar: sinBase },
    },
    {
      provide: GestionarPoliticas,
      inject: [REPOSITORIO_POLITICAS, RELOJ],
      useFactory: (politicas: RepositorioPoliticas, reloj: Reloj) =>
        new GestionarPoliticas(politicas, reloj),
    },
  ],
})
export class ReservasModule {}
