import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { catalogoVigenteEn, VERSIONES } from '@gesthor/catalogo';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { CambiarDerechos } from './aplicacion/cambiar-derechos';
import { ConsultarDerechos } from './aplicacion/consultar-derechos';
import { REPOSITORIO_DERECHOS, type RepositorioDerechos } from './aplicacion/puertos/derechos';
import { RepositorioDerechosPg } from './infraestructura/repositorio-derechos-pg';
import { ModulosGuard } from './presentacion/modulos.guard';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/**
 * Composición de suscripciones (#64, ADR-0011): derechos por módulo y sede, y la guarda global que los exige.
 * CambiarDerechos no se exporta: aún no hay camino que encienda módulos (llega con #82 y #112). Ningún módulo que
 * vaya antes de EmpresasModule en AppModule puede importar este: adelantaría la guarda (una prueba lo comprueba).
 */
@Module({
  providers: [
    {
      provide: REPOSITORIO_DERECHOS,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioDerechos =>
        ejecutor ? new RepositorioDerechosPg(ejecutor) : { leer: sinBase, cambiar: sinBase },
    },
    {
      provide: ConsultarDerechos,
      inject: [REPOSITORIO_DERECHOS, RELOJ],
      useFactory: (derechos: RepositorioDerechos, reloj: Reloj) =>
        new ConsultarDerechos(derechos, reloj),
    },
    {
      provide: CambiarDerechos,
      inject: [REPOSITORIO_DERECHOS],
      useFactory: (derechos: RepositorioDerechos) =>
        new CambiarDerechos(derechos, { vigenteEn: catalogoVigenteEn, versiones: VERSIONES }),
    },
    { provide: APP_GUARD, useClass: ModulosGuard },
  ],
  exports: [ConsultarDerechos],
})
export class SuscripcionesModule {}
