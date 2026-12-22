import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { ConsultarInventario } from './aplicacion/consultar-inventario';
import { GestionarHabitaciones } from './aplicacion/gestionar-habitaciones';
import { GestionarPisos } from './aplicacion/gestionar-pisos';
import { GestionarTipos } from './aplicacion/gestionar-tipos';
import {
  NOMBRES_INVENTARIO,
  type NombresInventario,
} from './aplicacion/puertos/nombres-inventario';
import { HABITACIONES_VENDIBLES } from './aplicacion/puertos/habitaciones-vendibles';
import {
  REPOSITORIO_INVENTARIO,
  type RepositorioInventario,
} from './aplicacion/puertos/inventario';
import { NombresInventarioPg } from './infraestructura/nombres-inventario-pg';
import { habitacionesVendiblesPg } from './infraestructura/habitaciones-vendibles-pg';
import { RepositorioInventarioPg } from './infraestructura/repositorio-inventario-pg';
import { HabitacionesController } from './presentacion/habitaciones.controller';
import { PisosController } from './presentacion/pisos.controller';
import { TiposHabitacionController } from './presentacion/tipos-habitacion.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición del inventario de la sede (#65): pisos, tipos de habitación y habitaciones. */
@Module({
  controllers: [HabitacionesController, PisosController, TiposHabitacionController],
  providers: [
    { provide: HABITACIONES_VENDIBLES, useValue: habitacionesVendiblesPg },
    {
      provide: NOMBRES_INVENTARIO,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): NombresInventario =>
        ejecutor ? new NombresInventarioPg(ejecutor) : { leer: sinBase },
    },
    {
      provide: REPOSITORIO_INVENTARIO,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioInventario =>
        ejecutor ? new RepositorioInventarioPg(ejecutor) : { leer: sinBase, cambiar: sinBase },
    },
    {
      provide: ConsultarInventario,
      inject: [REPOSITORIO_INVENTARIO],
      useFactory: (inventario: RepositorioInventario) => new ConsultarInventario(inventario),
    },
    ...[GestionarHabitaciones, GestionarPisos, GestionarTipos].map((Caso) => ({
      provide: Caso,
      inject: [REPOSITORIO_INVENTARIO, RELOJ],
      useFactory: (inventario: RepositorioInventario, reloj: Reloj) => new Caso(inventario, reloj),
    })),
  ],
  exports: [HABITACIONES_VENDIBLES, NOMBRES_INVENTARIO],
})
export class HabitacionesModule {}
