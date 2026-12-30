import { randomBytes } from 'node:crypto';
import { catalogoVigenteEn } from '@gesthor/catalogo';
import { fechaEn } from '@gesthor/dominio';
import { Inject, Module, type OnModuleInit } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  REPORTADOR_ERRORES,
  type ReportadorErrores,
} from '../../compartido/aplicacion/puertos/reportador-errores';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../compartido/infraestructura/configuracion/configuracion';
import {
  EJECUTOR_IDENTIDAD,
  type EjecutorIdentidad,
} from '../../compartido/infraestructura/base-datos/ejecutor-identidad';
import { RegistroManejadores } from '../../compartido/infraestructura/eventos/registro-manejadores';
import { ConsultarOferta, OfertaModule } from '../oferta';
import { SuscripcionesModule } from '../suscripciones';
import { ActivarPlan } from './aplicacion/activar-plan';
import { AbrirPago } from './aplicacion/abrir-pago';
import { AplicarTransaccion } from './aplicacion/aplicar-transaccion';
import { AtenderAviso } from './aplicacion/atender-aviso';
import { ConfirmarPago } from './aplicacion/confirmar-pago';
import { CrearOrden } from './aplicacion/crear-orden';
import { PlanesDeHoteles } from './aplicacion/planes-de-hoteles';
import { REPOSITORIO_ORDENES, type RepositorioOrdenes } from './aplicacion/puertos/ordenes';
import {
  PAGOS_POR_REFERENCIA,
  type PagosPorReferencia,
} from './aplicacion/puertos/pagos-por-referencia';
import { PASARELA, type Pasarela } from './aplicacion/puertos/pasarela';
import { VENTA, type Venta } from './aplicacion/puertos/venta';
import { crearPasarela } from './infraestructura/crear-pasarela';
import { PREFIJO_REFERENCIA } from './dominio/pago';
import { manejadorActivacion } from './infraestructura/manejador-activacion';
import { PROVEEDOR_LECTOR_PLANES_DE_HOTELES } from './infraestructura/planes-de-hoteles-pg';
import { PagosPorReferenciaPg } from './infraestructura/pagos-por-referencia-pg';
import { RepositorioOrdenesPg } from './infraestructura/repositorio-ordenes-pg';
import { VentaDeOferta } from './infraestructura/venta-de-oferta';
import { AvisosWompiController } from './presentacion/avisos-wompi.controller';
import { MiPlanController } from './presentacion/mi-plan.controller';
import { PROVEEDORES_PLAN } from './infraestructura/proveedores-plan';
import { OrdenesPlanController } from './presentacion/ordenes-plan.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));
const nuevaReferencia = (): string => `${PREFIJO_REFERENCIA}${randomBytes(16).toString('hex')}`;

/**
 * Composición de los cobros del plan (#75, #76, #82, ADR-0021). Importa la oferta, para saber qué se vende hoy, y las suscripciones, para encender
 * lo pagado.
 */
@Module({
  imports: [OfertaModule, SuscripcionesModule],
  controllers: [OrdenesPlanController, MiPlanController, AvisosWompiController],
  providers: [
    ...PROVEEDORES_PLAN,
    PROVEEDOR_LECTOR_PLANES_DE_HOTELES,
    {
      provide: PASARELA,
      inject: [CONFIGURACION, REPORTADOR_ERRORES],
      useFactory: ({ wompi }: Configuracion, reportador: ReportadorErrores): Pasarela | null =>
        crearPasarela(wompi, reportador),
    },
    {
      provide: REPOSITORIO_ORDENES,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioOrdenes =>
        ejecutor
          ? new RepositorioOrdenesPg(ejecutor)
          : { crear: sinBase, leer: sinBase, cambiar: sinBase },
    },
    {
      provide: VENTA,
      inject: [ConsultarOferta, RELOJ],
      useFactory: (oferta: ConsultarOferta, reloj: Reloj): Venta =>
        new VentaDeOferta(oferta, () =>
          catalogoVigenteEn(fechaEn(reloj.ahora(), 'America/Bogota')),
        ),
    },
    {
      provide: CrearOrden,
      inject: [REPOSITORIO_ORDENES, VENTA, PASARELA],
      useFactory: (ordenes: RepositorioOrdenes, venta: Venta, pasarela: Pasarela | null) =>
        new CrearOrden(ordenes, venta, pasarela),
    },
    {
      provide: AbrirPago,
      inject: [REPOSITORIO_ORDENES, VENTA, PASARELA, RELOJ],
      useFactory: (
        ordenes: RepositorioOrdenes,
        venta: Venta,
        pasarela: Pasarela | null,
        reloj: Reloj,
      ) => new AbrirPago(ordenes, venta, pasarela, reloj, nuevaReferencia),
    },
    {
      provide: PAGOS_POR_REFERENCIA,
      inject: [EJECUTOR_IDENTIDAD],
      useFactory: (ejecutor: EjecutorIdentidad | null): PagosPorReferencia =>
        ejecutor ? new PagosPorReferenciaPg(ejecutor) : { ubicar: sinBase },
    },
    {
      provide: AplicarTransaccion,
      inject: [REPOSITORIO_ORDENES, REPORTADOR_ERRORES, RELOJ],
      useFactory: (ordenes: RepositorioOrdenes, reportador: ReportadorErrores, reloj: Reloj) =>
        new AplicarTransaccion(ordenes, reportador, reloj),
    },
    {
      provide: ConfirmarPago,
      inject: [REPOSITORIO_ORDENES, PASARELA, AplicarTransaccion, REPORTADOR_ERRORES],
      useFactory: (
        ordenes: RepositorioOrdenes,
        pasarela: Pasarela | null,
        aplicar: AplicarTransaccion,
        reportador: ReportadorErrores,
      ) => new ConfirmarPago(ordenes, pasarela, aplicar, reportador),
    },
    {
      provide: AtenderAviso,
      inject: [PAGOS_POR_REFERENCIA, PASARELA, AplicarTransaccion, REPORTADOR_ERRORES],
      useFactory: (
        pagos: PagosPorReferencia,
        pasarela: Pasarela | null,
        aplicar: AplicarTransaccion,
        reportador: ReportadorErrores,
      ) => new AtenderAviso(pagos, pasarela, aplicar, reportador),
    },
  ],
  exports: [PlanesDeHoteles],
})
export class CobrosModule implements OnModuleInit {
  constructor(
    @Inject(RegistroManejadores) private readonly manejadores: RegistroManejadores,
    @Inject(ActivarPlan) private readonly activar: ActivarPlan,
  ) {}

  onModuleInit(): void {
    this.manejadores.registrar(manejadorActivacion(this.activar));
  }
}
