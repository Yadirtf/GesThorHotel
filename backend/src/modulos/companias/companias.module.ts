import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { CambiarCompania } from './aplicacion/cambiar-compania';
import { ConsultarCompanias } from './aplicacion/consultar-companias';
import { REPOSITORIO_COMPANIAS, type RepositorioCompanias } from './aplicacion/puertos/companias';
import { NOMBRES_COMPANIAS, type NombresCompanias } from './aplicacion/puertos/nombres-companias';
import { RegistrarCompania } from './aplicacion/registrar-compania';
import {
  NombresCompaniasPg,
  RepositorioCompaniasPg,
} from './infraestructura/repositorio-companias-pg';
import { CompaniasController } from './presentacion/companias.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de las empresas y agencias a las que factura el hotel (#92, ADR-0026). */
@Module({
  controllers: [CompaniasController],
  providers: [
    {
      provide: REPOSITORIO_COMPANIAS,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioCompanias =>
        ejecutor
          ? new RepositorioCompaniasPg(ejecutor)
          : { leer: sinBase, buscar: sinBase, cambiar: sinBase },
    },
    {
      provide: NOMBRES_COMPANIAS,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): NombresCompanias =>
        ejecutor ? new NombresCompaniasPg(ejecutor) : { leer: sinBase },
    },
    {
      provide: ConsultarCompanias,
      inject: [REPOSITORIO_COMPANIAS],
      useFactory: (companias: RepositorioCompanias) => new ConsultarCompanias(companias),
    },
    ...[RegistrarCompania, CambiarCompania].map((Caso) => ({
      provide: Caso,
      inject: [REPOSITORIO_COMPANIAS, RELOJ],
      useFactory: (companias: RepositorioCompanias, reloj: Reloj) => new Caso(companias, reloj),
    })),
  ],
  exports: [NOMBRES_COMPANIAS],
})
export class CompaniasModule {}
