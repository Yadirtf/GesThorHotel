import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  COMPANIAS_CON_CREDITO,
  type CompaniasConCredito,
  CompaniasModule,
  CREDITO_DE_COMPANIA,
  type CreditoDeCompania,
} from '../companias';
import { EmpresasModule, SEDE_VENDIBLE, type SedeVendible } from '../empresas';
import { HuespedesModule } from '../huespedes';
import {
  CIERRE_DE_ESTADIA,
  type CierreDeEstadia,
  CUENTA_DE_RESERVA,
  type CuentaDeReserva,
  RESERVAS_NOMBRADAS,
  type ReservasNombradas,
  ReservasModule,
} from '../reservas';
import { AnularMovimiento } from './aplicacion/anular-movimiento';
import { CargarConsumo } from './aplicacion/cargar-consumo';
import { ConsultarFolio } from './aplicacion/consultar-folio';
import { ConsultarSinGarantia } from './aplicacion/consultar-sin-garantia';
import { CUENTAS_PARA_EL_CIERRE } from './aplicacion/puertos/cuentas-para-el-cierre';
import { LECTOR_GARANTIAS, type LectorDeGarantias } from './aplicacion/puertos/garantias';
import { REPOSITORIO_FOLIOS, type RepositorioFolios } from './aplicacion/puertos/folios';
import {
  PROVEEDOR_FACTURACION,
  type ProveedorFacturacion,
} from './aplicacion/puertos/proveedor-facturacion';
import { RegistrarDevolucion } from './aplicacion/registrar-devolucion';
import { RegistrarPago } from './aplicacion/registrar-pago';
import { RepartirCuenta } from './aplicacion/repartir-cuenta';
import { PROVEEDOR_CUENTAS_PARA_EL_CIERRE } from './infraestructura/cuentas-para-el-cierre-pg';
import { FACTURACION_PENDIENTE } from './infraestructura/facturacion-pendiente';
import { LectorGarantiasPg } from './infraestructura/lector-garantias-pg';
import { PROVEEDORES_CAJA } from './infraestructura/proveedores-caja';
import { PROVEEDORES_CARTERA } from './infraestructura/proveedores-cartera';
import { PROVEEDORES_PAGOS_COMPANIA } from './infraestructura/proveedores-pagos-compania';
import { PROVEEDORES_SALIDAS } from './infraestructura/proveedores-salidas';
import { RepositorioFoliosPg } from './infraestructura/repositorio-folios-pg';
import { AnulacionesController } from './presentacion/anulaciones.controller';
import { CajaController } from './presentacion/caja.controller';
import { CarteraController } from './presentacion/cartera.controller';
import { DevolucionesController } from './presentacion/devoluciones.controller';
import { FoliosController } from './presentacion/folios.controller';
import { GarantiasController } from './presentacion/garantias.controller';
import { InformeCajaController } from './presentacion/informe-caja.controller';
import { PagosCompaniaController } from './presentacion/pagos-compania.controller';
import { RepartosController } from './presentacion/repartos.controller';
import { SalidasController } from './presentacion/salidas.controller';
import { TrasladosController } from './presentacion/traslados.controller';
import { TurnosCajaController } from './presentacion/turnos-caja.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de la cuenta de cada reserva: consumos, pagos y lo que falta por pagar (#86), y la caja de cada turno (#97). */
@Module({
  imports: [ReservasModule, CompaniasModule, EmpresasModule, HuespedesModule],
  controllers: [
    FoliosController,
    DevolucionesController,
    AnulacionesController,
    GarantiasController,
    RepartosController,
    CajaController,
    TurnosCajaController,
    InformeCajaController,
    TrasladosController,
    CarteraController,
    PagosCompaniaController,
    SalidasController,
  ],
  providers: [
    ...PROVEEDORES_CAJA,
    ...PROVEEDORES_CARTERA,
    ...PROVEEDORES_PAGOS_COMPANIA,
    ...PROVEEDORES_SALIDAS,
    PROVEEDOR_CUENTAS_PARA_EL_CIERRE,
    { provide: PROVEEDOR_FACTURACION, useValue: FACTURACION_PENDIENTE },
    {
      provide: REPOSITORIO_FOLIOS,
      inject: [
        ...[EJECUTOR_EMPRESA, CUENTA_DE_RESERVA, CREDITO_DE_COMPANIA],
        ...[SEDE_VENDIBLE, CIERRE_DE_ESTADIA, PROVEEDOR_FACTURACION],
      ],
      useFactory: (
        ejecutor: EjecutorEmpresa | null,
        reservas: CuentaDeReserva,
        companias: CreditoDeCompania,
        sede: SedeVendible,
        cierres: CierreDeEstadia,
        facturacion: ProveedorFacturacion,
      ): RepositorioFolios =>
        ejecutor
          ? new RepositorioFoliosPg(ejecutor, reservas, companias, sede, cierres, facturacion)
          : { leer: sinBase, cambiar: sinBase },
    },
    {
      provide: AnularMovimiento,
      inject: [REPOSITORIO_FOLIOS, RELOJ],
      useFactory: (folios: RepositorioFolios, reloj: Reloj) =>
        new AnularMovimiento(folios, reloj, randomUUID),
    },
    {
      provide: LECTOR_GARANTIAS,
      inject: [EJECUTOR_EMPRESA, CUENTA_DE_RESERVA],
      useFactory: (
        ejecutor: EjecutorEmpresa | null,
        cuentas: CuentaDeReserva,
      ): LectorDeGarantias =>
        ejecutor ? new LectorGarantiasPg(ejecutor, cuentas) : { leer: sinBase },
    },
    {
      provide: ConsultarSinGarantia,
      inject: [LECTOR_GARANTIAS, COMPANIAS_CON_CREDITO, RESERVAS_NOMBRADAS, RELOJ],
      useFactory: (
        garantias: LectorDeGarantias,
        companias: CompaniasConCredito,
        reservas: ReservasNombradas,
        reloj: Reloj,
      ) => new ConsultarSinGarantia(garantias, companias, reservas, reloj),
    },
    ...[ConsultarFolio, CargarConsumo, RegistrarPago, RegistrarDevolucion, RepartirCuenta].map(
      (Caso) => ({
        provide: Caso,
        inject: [REPOSITORIO_FOLIOS, RELOJ],
        useFactory: (folios: RepositorioFolios, reloj: Reloj) => new Caso(folios, reloj),
      }),
    ),
  ],
  exports: [CUENTAS_PARA_EL_CIERRE],
})
export class FoliosModule {}
