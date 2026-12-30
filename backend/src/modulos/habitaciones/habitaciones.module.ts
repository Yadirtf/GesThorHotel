import { Inject, Module, type OnModuleInit } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { RegistroManejadores } from '../../compartido/infraestructura/eventos/registro-manejadores';
import { CambiarEstadoDelDia } from './aplicacion/cambiar-estado-del-dia';
import { ConsultarEstados } from './aplicacion/consultar-estados';
import { ConsultarInventario } from './aplicacion/consultar-inventario';
import { GestionarHabitaciones } from './aplicacion/gestionar-habitaciones';
import { GestionarPisos } from './aplicacion/gestionar-pisos';
import { GestionarTipos } from './aplicacion/gestionar-tipos';
import { REPOSITORIO_ESTADOS, type RepositorioEstados } from './aplicacion/puertos/estados-del-dia';
import { ProcesarImportacion } from './aplicacion/procesar-importacion';
import {
  NOMBRES_INVENTARIO,
  type NombresInventario,
} from './aplicacion/puertos/nombres-inventario';
import { ESTADOS_PARA_LIMPIEZA } from './aplicacion/puertos/estados-para-limpieza';
import { HABITACIONES_ACTIVAS } from './aplicacion/puertos/habitaciones-activas';
import { HABITACIONES_VENDIBLES } from './aplicacion/puertos/habitaciones-vendibles';
import {
  REPOSITORIO_INVENTARIO,
  type RepositorioInventario,
} from './aplicacion/puertos/inventario';
import { EstadosDelDiaPg } from './infraestructura/estados-del-dia-pg';
import { estadosParaLimpiezaPg } from './infraestructura/estados-para-limpieza-pg';
import { PROVEEDOR_HABITACIONES_ACTIVAS } from './infraestructura/habitaciones-activas-pg';
import { manejadorImportaciones } from './infraestructura/manejador-importaciones';
import { NombresInventarioPg } from './infraestructura/nombres-inventario-pg';
import { habitacionesVendiblesPg } from './infraestructura/habitaciones-vendibles-pg';
import { PROVEEDORES_IMPORTACION } from './infraestructura/proveedores-importacion';
import { RepositorioInventarioPg } from './infraestructura/repositorio-inventario-pg';
import { EstadosController } from './presentacion/estados.controller';
import { HabitacionesController } from './presentacion/habitaciones.controller';
import { ImportacionesController } from './presentacion/importaciones.controller';
import { PisosController } from './presentacion/pisos.controller';
import { TiposHabitacionController } from './presentacion/tipos-habitacion.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición del inventario de la sede (#65): pisos, tipos de habitación y habitaciones. */
@Module({
  controllers: [
    EstadosController,
    // Antes que las rutas con :habitacionId.
    ImportacionesController,
    HabitacionesController,
    PisosController,
    TiposHabitacionController,
  ],
  providers: [
    ...PROVEEDORES_IMPORTACION,
    { provide: ESTADOS_PARA_LIMPIEZA, useValue: estadosParaLimpiezaPg },
    PROVEEDOR_HABITACIONES_ACTIVAS,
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
      provide: REPOSITORIO_ESTADOS,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioEstados =>
        ejecutor ? new EstadosDelDiaPg(ejecutor) : { leer: sinBase, cambiar: sinBase },
    },
    {
      provide: ConsultarEstados,
      inject: [REPOSITORIO_ESTADOS],
      useFactory: (estados: RepositorioEstados) => new ConsultarEstados(estados),
    },
    {
      provide: CambiarEstadoDelDia,
      inject: [REPOSITORIO_ESTADOS, RELOJ],
      useFactory: (estados: RepositorioEstados, reloj: Reloj) =>
        new CambiarEstadoDelDia(estados, reloj),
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
  exports: [
    ESTADOS_PARA_LIMPIEZA,
    HABITACIONES_ACTIVAS,
    HABITACIONES_VENDIBLES,
    NOMBRES_INVENTARIO,
  ],
})
export class HabitacionesModule implements OnModuleInit {
  constructor(
    @Inject(RegistroManejadores) private readonly manejadores: RegistroManejadores,
    @Inject(ProcesarImportacion) private readonly procesar: ProcesarImportacion,
  ) {}

  onModuleInit(): void {
    this.manejadores.registrar(manejadorImportaciones(this.procesar));
  }
}
