import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { CompaniasModule } from '../companias';
import { EmpresasModule } from '../empresas';
import { HabitacionesModule } from '../habitaciones';
import { HuespedesModule } from '../huespedes';
import { TarifasModule } from '../tarifas';
import { GestionarPoliticas } from './aplicacion/gestionar-politicas';
import { CIERRE_DE_ESTADIA } from './aplicacion/puertos/cierre-de-estadia';
import { CUENTA_DE_RESERVA } from './aplicacion/puertos/cuenta-de-reserva';
import { NOCHES_VENDIDAS } from './aplicacion/puertos/noches-vendidas';
import { NUMEROS_DE_RESERVA } from './aplicacion/puertos/numeros-de-reserva';
import { OCUPACION_DEL_DIA } from './aplicacion/puertos/ocupacion-del-dia';
import { PENDIENTES_DEL_DIA } from './aplicacion/puertos/pendientes-del-dia';
import { REPOSITORIO_POLITICAS, type RepositorioPoliticas } from './aplicacion/puertos/politicas';
import { RESERVAS_NOMBRADAS } from './aplicacion/puertos/reservas-nombradas';
import { PROVEEDOR_CIERRE_DE_ESTADIA } from './infraestructura/cierre-de-estadia-pg';
import { PROVEEDOR_CUENTA_DE_RESERVA } from './infraestructura/cuenta-de-reserva-pg';
import { PROVEEDOR_NOCHES_VENDIDAS } from './infraestructura/noches-vendidas-pg';
import { PROVEEDOR_NUMEROS_DE_RESERVA } from './infraestructura/numeros-de-reserva-pg';
import { PROVEEDOR_OCUPACION_DEL_DIA } from './infraestructura/ocupacion-del-dia-pg';
import { PROVEEDOR_PENDIENTES_DEL_DIA } from './infraestructura/pendientes-del-dia-pg';
import { RepositorioPoliticasPg } from './infraestructura/politicas-pg';
import { PROVEEDORES_BLOQUEOS } from './infraestructura/proveedores-bloqueos';
import { PROVEEDORES_CAMBIO_HABITACION } from './infraestructura/proveedores-cambio-habitacion';
import { PROVEEDORES_CAMBIOS } from './infraestructura/proveedores-cambios';
import { PROVEEDORES_FIRMAS } from './infraestructura/proveedores-firmas';
import { PROVEEDORES_GRUPOS } from './infraestructura/proveedores-grupos';
import { PROVEEDORES_LLEGADAS } from './infraestructura/proveedores-llegadas';
import { PROVEEDORES_RESERVAS } from './infraestructura/proveedores-reservas';
import { PROVEEDORES_SIN_RESERVA } from './infraestructura/proveedores-sin-reserva';
import { BloqueosController } from './presentacion/bloqueos.controller';
import { CalendarioController } from './presentacion/calendario.controller';
import { CambiosController } from './presentacion/cambios.controller';
import { CambioHabitacionController } from './presentacion/cambio-habitacion.controller';
import { CancelacionesController } from './presentacion/cancelaciones.controller';
import { DisponibilidadController } from './presentacion/disponibilidad.controller';
import { FirmasLlegadaController } from './presentacion/firmas-llegada.controller';
import { GruposController } from './presentacion/grupos.controller';
import { HistorialController } from './presentacion/historial.controller';
import { LlegadasController } from './presentacion/llegadas.controller';
import { PoliticasController } from './presentacion/politicas.controller';
import { ReservasController } from './presentacion/reservas.controller';
import { SinReservaController } from './presentacion/sin-reserva.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de las reservas de la sede: disponibilidad (#73), reservas (#80, #95), grupos (#93), calendario (#85) y políticas (#70). */
@Module({
  imports: [EmpresasModule, HabitacionesModule, HuespedesModule, TarifasModule, CompaniasModule],
  controllers: [
    DisponibilidadController,
    // Antes que las de una reserva: «con-llegada» no es un id.
    SinReservaController,
    ReservasController,
    GruposController,
    BloqueosController,
    CancelacionesController,
    CambiosController,
    CambioHabitacionController,
    LlegadasController,
    FirmasLlegadaController,
    CalendarioController,
    HistorialController,
    PoliticasController,
  ],
  providers: [
    ...PROVEEDORES_RESERVAS,
    ...PROVEEDORES_CAMBIOS,
    ...PROVEEDORES_CAMBIO_HABITACION,
    ...PROVEEDORES_LLEGADAS,
    ...PROVEEDORES_SIN_RESERVA,
    ...PROVEEDORES_FIRMAS,
    ...PROVEEDORES_GRUPOS,
    ...PROVEEDORES_BLOQUEOS,
    PROVEEDOR_CUENTA_DE_RESERVA,
    PROVEEDOR_CIERRE_DE_ESTADIA,
    PROVEEDOR_OCUPACION_DEL_DIA,
    PROVEEDOR_NUMEROS_DE_RESERVA,
    PROVEEDOR_NOCHES_VENDIDAS,
    PROVEEDOR_PENDIENTES_DEL_DIA,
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
  exports: [
    ...[CUENTA_DE_RESERVA, CIERRE_DE_ESTADIA, NUMEROS_DE_RESERVA],
    ...[OCUPACION_DEL_DIA, PENDIENTES_DEL_DIA, RESERVAS_NOMBRADAS, NOCHES_VENDIDAS],
  ],
})
export class ReservasModule {}
