import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { CambiarTarifasBase } from './aplicacion/cambiar-tarifas-base';
import { ConsultarTarifas } from './aplicacion/consultar-tarifas';
import { CotizarEstadias } from './aplicacion/cotizar-estadias';
import { GestionarTemporadas } from './aplicacion/gestionar-temporadas';
import { REPOSITORIO_TARIFAS, type RepositorioTarifas } from './aplicacion/puertos/tarifario';
import { RepositorioTarifasPg } from './infraestructura/repositorio-tarifas-pg';
import { TarifasController } from './presentacion/tarifas.controller';
import { TemporadasController } from './presentacion/temporadas.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de las tarifas de la sede (#71): precio base por tipo y temporadas. */
@Module({
  controllers: [TarifasController, TemporadasController],
  providers: [
    {
      provide: REPOSITORIO_TARIFAS,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioTarifas =>
        ejecutor ? new RepositorioTarifasPg(ejecutor) : { leer: sinBase, cambiar: sinBase },
    },
    ...[ConsultarTarifas, CambiarTarifasBase, GestionarTemporadas].map((Caso) => ({
      provide: Caso,
      inject: [REPOSITORIO_TARIFAS, RELOJ],
      useFactory: (tarifas: RepositorioTarifas, reloj: Reloj) => new Caso(tarifas, reloj),
    })),
    {
      provide: CotizarEstadias,
      inject: [REPOSITORIO_TARIFAS],
      useFactory: (tarifas: RepositorioTarifas) => new CotizarEstadias(tarifas),
    },
  ],
  exports: [CotizarEstadias],
})
export class TarifasModule {}
