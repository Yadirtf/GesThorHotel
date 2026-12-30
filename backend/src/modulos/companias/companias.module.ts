import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { CambiarCompania } from './aplicacion/cambiar-compania';
import { ConsultarCompanias } from './aplicacion/consultar-companias';
import { OfrecerCompanias } from './aplicacion/ofrecer-companias';
import { REPOSITORIO_COMPANIAS, type RepositorioCompanias } from './aplicacion/puertos/companias';
import { COMPANIAS_BREVES, type CompaniasBreves } from './aplicacion/puertos/companias-breves';
import {
  COMPANIAS_CON_CREDITO,
  type CompaniasConCredito,
} from './aplicacion/puertos/companias-con-credito';
import {
  CREDITO_DE_COMPANIA,
  type CreditoDeCompania,
} from './aplicacion/puertos/credito-de-compania';
import { NOMBRES_COMPANIAS, type NombresCompanias } from './aplicacion/puertos/nombres-companias';
import { RegistrarCompania } from './aplicacion/registrar-compania';
import { CompaniasBrevesPg } from './infraestructura/companias-breves-pg';
import { CompaniasConCreditoPg } from './infraestructura/companias-con-credito-pg';
import { CreditoDeCompaniaPg } from './infraestructura/credito-de-compania-pg';
import {
  NombresCompaniasPg,
  RepositorioCompaniasPg,
} from './infraestructura/repositorio-companias-pg';
import { CompaniasController } from './presentacion/companias.controller';
import { OpcionesCompaniasController } from './presentacion/opciones-companias.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de las empresas y agencias a las que factura el hotel (#92, ADR-0026). */
@Module({
  controllers: [CompaniasController, OpcionesCompaniasController],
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
      provide: COMPANIAS_BREVES,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): CompaniasBreves =>
        ejecutor
          ? new CompaniasBrevesPg(ejecutor)
          : { leer: sinBase, varias: sinBase, activas: sinBase },
    },
    {
      provide: COMPANIAS_CON_CREDITO,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): CompaniasConCredito =>
        ejecutor ? new CompaniasConCreditoPg(ejecutor) : { leer: sinBase },
    },
    {
      provide: CREDITO_DE_COMPANIA,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): CreditoDeCompania =>
        ejecutor ? new CreditoDeCompaniaPg(ejecutor) : { leer: sinBase, retener: sinBase },
    },
    {
      provide: OfrecerCompanias,
      inject: [COMPANIAS_BREVES],
      useFactory: (companias: CompaniasBreves) => new OfrecerCompanias(companias),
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
  exports: [NOMBRES_COMPANIAS, COMPANIAS_BREVES, COMPANIAS_CON_CREDITO, CREDITO_DE_COMPANIA],
})
export class CompaniasModule {}
