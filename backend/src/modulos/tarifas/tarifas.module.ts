import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { COMPANIAS_BREVES, type CompaniasBreves, CompaniasModule } from '../companias';
import { CambiarTarifasBase } from './aplicacion/cambiar-tarifas-base';
import { ConsultarTarifas } from './aplicacion/consultar-tarifas';
import { CotizarEstadias } from './aplicacion/cotizar-estadias';
import { GestionarConvenios } from './aplicacion/gestionar-convenios';
import { GestionarPlanes } from './aplicacion/gestionar-planes';
import { GestionarTemporadas } from './aplicacion/gestionar-temporadas';
import { NOMBRES_PLANES, type NombresPlanes } from './aplicacion/puertos/nombres-planes';
import { REPOSITORIO_TARIFAS, type RepositorioTarifas } from './aplicacion/puertos/tarifario';
import { NombresPlanesPg } from './infraestructura/nombres-planes-pg';
import { RepositorioTarifasPg } from './infraestructura/repositorio-tarifas-pg';
import { ConveniosController } from './presentacion/convenios.controller';
import { PlanesController } from './presentacion/planes.controller';
import { TarifasController } from './presentacion/tarifas.controller';
import { TemporadasController } from './presentacion/temporadas.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de las tarifas de la sede (#71): precio base por tipo, temporadas, planes (#79) y convenios (#92). */
@Module({
  imports: [CompaniasModule],
  controllers: [TarifasController, TemporadasController, PlanesController, ConveniosController],
  providers: [
    {
      provide: REPOSITORIO_TARIFAS,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioTarifas =>
        ejecutor ? new RepositorioTarifasPg(ejecutor) : { leer: sinBase, cambiar: sinBase },
    },
    {
      provide: NOMBRES_PLANES,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): NombresPlanes =>
        ejecutor ? new NombresPlanesPg(ejecutor) : { leer: sinBase },
    },
    ...[ConsultarTarifas, CambiarTarifasBase, GestionarTemporadas, GestionarPlanes].map((Caso) => ({
      provide: Caso,
      inject: [REPOSITORIO_TARIFAS, RELOJ],
      useFactory: (tarifas: RepositorioTarifas, reloj: Reloj) => new Caso(tarifas, reloj),
    })),
    {
      provide: GestionarConvenios,
      inject: [REPOSITORIO_TARIFAS, COMPANIAS_BREVES, RELOJ],
      useFactory: (tarifas: RepositorioTarifas, companias: CompaniasBreves, reloj: Reloj) =>
        new GestionarConvenios(tarifas, (c, id) => companias.leer(c, id), reloj),
    },
    {
      provide: CotizarEstadias,
      inject: [REPOSITORIO_TARIFAS],
      useFactory: (tarifas: RepositorioTarifas) => new CotizarEstadias(tarifas),
    },
  ],
  exports: [CotizarEstadias, NOMBRES_PLANES],
})
export class TarifasModule {}
