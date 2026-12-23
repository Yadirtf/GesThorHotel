import { CATALOGO_VIGENTE } from '@gesthor/catalogo';
import { Module } from '@nestjs/common';
import {
  EJECUTOR_IDENTIDAD,
  type EjecutorIdentidad,
} from '../../compartido/infraestructura/base-datos/ejecutor-identidad';
import { IdentidadModule } from '../identidad';
import { ConsultarOferta } from './aplicacion/consultar-oferta';
import { EditarOferta } from './aplicacion/editar-oferta';
import { REPOSITORIO_OFERTAS, type RepositorioOfertas } from './aplicacion/puertos/ofertas';
import { OfertasPg } from './infraestructura/ofertas-pg';
import { ConsolaOfertaController } from './presentacion/consola-oferta.controller';
import { OfertaController } from './presentacion/oferta.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de la oferta de planes (#219, ADR-0020). Importa identidad por su verificador de operadores. */
@Module({
  imports: [IdentidadModule],
  controllers: [OfertaController, ConsolaOfertaController],
  providers: [
    {
      provide: REPOSITORIO_OFERTAS,
      inject: [EJECUTOR_IDENTIDAD],
      useFactory: (ejecutor: EjecutorIdentidad | null): RepositorioOfertas =>
        ejecutor
          ? new OfertasPg(ejecutor)
          : { vigente: sinBase, paraEditar: sinBase, guardar: sinBase, publicar: sinBase },
    },
    {
      provide: ConsultarOferta,
      inject: [REPOSITORIO_OFERTAS],
      useFactory: (ofertas: RepositorioOfertas) => new ConsultarOferta(ofertas),
    },
    {
      provide: EditarOferta,
      inject: [REPOSITORIO_OFERTAS],
      useFactory: (ofertas: RepositorioOfertas) => new EditarOferta(ofertas, CATALOGO_VIGENTE),
    },
  ],
  exports: [ConsultarOferta],
})
export class OfertaModule {}
