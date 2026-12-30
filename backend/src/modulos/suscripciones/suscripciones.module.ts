import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { catalogoVigenteEn, VERSIONES } from '@gesthor/catalogo';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { CambiarDerechos } from './aplicacion/cambiar-derechos';
import { ConsultarCoberturas } from './aplicacion/consultar-coberturas';
import { ConsultarDerechos } from './aplicacion/consultar-derechos';
import { DarCortesia } from './aplicacion/dar-cortesia';
import { DerechosDePago } from './aplicacion/derechos-de-pago';
import { RetirarCortesia } from './aplicacion/retirar-cortesia';
import {
  HISTORIAL_DERECHOS,
  type HistorialDerechos,
} from './aplicacion/puertos/historial-derechos';
import { HistorialDerechosPg } from './infraestructura/historial-derechos-pg';
import { ModulosActivosDeHoteles } from './aplicacion/modulos-activos-de-hoteles';
import { ESCRITOR_DERECHOS, type EscritorDerechos } from './aplicacion/puertos/escritor-derechos';
import { LECTOR_DERECHOS, type LectorDerechos } from './aplicacion/puertos/lector-derechos';
import {
  LECTOR_DERECHOS_DE_HOTELES,
  type LectorDerechosDeHoteles,
} from './aplicacion/puertos/lector-derechos-de-hoteles';
import { PROVEEDOR_DERECHOS_DE_HOTELES } from './infraestructura/derechos-de-hoteles-pg';
import { RepositorioDerechosPg } from './infraestructura/repositorio-derechos-pg';
import { AvisosModulosController } from './presentacion/avisos-modulos.controller';
import { ModulosGuard } from './presentacion/modulos.guard';

const OPCIONALES = [
  ...new Set(
    VERSIONES.flatMap((v) => v.modulos)
      .filter((m) => m.tipo === 'opcional')
      .map((m) => m.codigo),
  ),
];

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/**
 * Composición de suscripciones (#64, ADR-0011): derechos por módulo y sede, y la guarda global que los exige.
 * CambiarDerechos no se exporta: por fuera solo se dan y retiran pruebas y regalos (DarCortesia, #74; RetirarCortesia, #112) y lo pagado (DerechosDePago, #82). Ningún módulo que
 * vaya antes de EmpresasModule en AppModule puede importar este: adelantaría la guarda (una prueba lo comprueba).
 */
@Module({
  controllers: [AvisosModulosController],
  providers: [
    {
      provide: LECTOR_DERECHOS,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): LectorDerechos =>
        ejecutor ? new RepositorioDerechosPg(ejecutor) : { leer: sinBase },
    },
    {
      provide: ESCRITOR_DERECHOS,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): EscritorDerechos =>
        ejecutor ? new RepositorioDerechosPg(ejecutor) : { cambiar: sinBase },
    },
    {
      provide: ConsultarDerechos,
      inject: [LECTOR_DERECHOS, RELOJ],
      useFactory: (derechos: LectorDerechos, reloj: Reloj) =>
        new ConsultarDerechos(derechos, reloj),
    },
    {
      provide: CambiarDerechos,
      inject: [ESCRITOR_DERECHOS],
      useFactory: (derechos: EscritorDerechos) =>
        new CambiarDerechos(derechos, { vigenteEn: catalogoVigenteEn, versiones: VERSIONES }),
    },
    {
      provide: DarCortesia,
      inject: [CambiarDerechos],
      useFactory: (derechos: CambiarDerechos) => new DarCortesia(derechos),
    },
    {
      provide: RetirarCortesia,
      inject: [CambiarDerechos],
      useFactory: (derechos: CambiarDerechos) => new RetirarCortesia(derechos),
    },
    {
      provide: HISTORIAL_DERECHOS,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): HistorialDerechos =>
        ejecutor ? new HistorialDerechosPg(ejecutor) : { ultimos: sinBase },
    },
    {
      provide: DerechosDePago,
      inject: [CambiarDerechos],
      useFactory: (derechos: CambiarDerechos) => new DerechosDePago(derechos),
    },
    {
      provide: ConsultarCoberturas,
      inject: [LECTOR_DERECHOS, RELOJ],
      useFactory: (derechos: LectorDerechos, reloj: Reloj) =>
        new ConsultarCoberturas(derechos, reloj, OPCIONALES),
    },
    PROVEEDOR_DERECHOS_DE_HOTELES,
    {
      provide: ModulosActivosDeHoteles,
      inject: [LECTOR_DERECHOS_DE_HOTELES, RELOJ],
      useFactory: (derechos: LectorDerechosDeHoteles, reloj: Reloj) =>
        new ModulosActivosDeHoteles(derechos, reloj, OPCIONALES),
    },
    { provide: APP_GUARD, useClass: ModulosGuard },
  ],
  exports: [
    ConsultarDerechos,
    ConsultarCoberturas,
    ModulosActivosDeHoteles,
    DarCortesia,
    RetirarCortesia,
    HISTORIAL_DERECHOS,
    DerechosDePago,
  ],
})
export class SuscripcionesModule {}
