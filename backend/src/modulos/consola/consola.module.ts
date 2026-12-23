import { Module } from '@nestjs/common';
import { BUSCADOR_HOTELES, type BuscadorHoteles, EmpresasModule } from '../empresas';
import { IdentidadModule } from '../identidad';
import { ConsultarCoberturas, DarCortesia, SuscripcionesModule } from '../suscripciones';
import { CortesiasDeHotel } from './aplicacion/cortesias-de-hotel';
import { CortesiasController } from './presentacion/cortesias.controller';

/** Composición de la consola de clientes (#74). Va de último en AppModule: no adelanta ninguna guarda global. */
@Module({
  imports: [IdentidadModule, EmpresasModule, SuscripcionesModule],
  controllers: [CortesiasController],
  providers: [
    {
      provide: CortesiasDeHotel,
      inject: [BUSCADOR_HOTELES, ConsultarCoberturas, DarCortesia],
      useFactory: (hoteles: BuscadorHoteles, coberturas: ConsultarCoberturas, dar: DarCortesia) =>
        new CortesiasDeHotel(hoteles, coberturas, dar),
    },
  ],
})
export class ConsolaModule {}
