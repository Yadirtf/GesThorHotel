import { Module } from '@nestjs/common';
import { CobrosModule, PlanesDeHoteles } from '../cobros';
import {
  BUSCADOR_HOTELES,
  type BuscadorHoteles,
  EmpresasModule,
  LISTA_HOTELES,
  type ListaHoteles,
} from '../empresas';
import { IdentidadModule } from '../identidad';
import {
  ConsultarCoberturas,
  DarCortesia,
  HISTORIAL_DERECHOS,
  type HistorialDerechos,
  ModulosActivosDeHoteles,
  RetirarCortesia,
  SuscripcionesModule,
} from '../suscripciones';
import { CortesiasDeHotel } from './aplicacion/cortesias-de-hotel';
import { ListarClientes } from './aplicacion/listar-clientes';
import { VerFicha } from './aplicacion/ver-ficha';
import { ClientesController } from './presentacion/clientes.controller';
import { CortesiasController } from './presentacion/cortesias.controller';

/** Composición de la consola de clientes (#74, #112). Va de último en AppModule: no adelanta ninguna guarda global. */
@Module({
  imports: [IdentidadModule, EmpresasModule, SuscripcionesModule, CobrosModule],
  controllers: [CortesiasController, ClientesController],
  providers: [
    {
      provide: CortesiasDeHotel,
      inject: [BUSCADOR_HOTELES, ConsultarCoberturas, DarCortesia, RetirarCortesia],
      useFactory: (
        hoteles: BuscadorHoteles,
        coberturas: ConsultarCoberturas,
        dar: DarCortesia,
        quitar: RetirarCortesia,
      ) => new CortesiasDeHotel(hoteles, coberturas, dar, quitar),
    },
    {
      provide: VerFicha,
      inject: [BUSCADOR_HOTELES, ConsultarCoberturas, PlanesDeHoteles, HISTORIAL_DERECHOS],
      useFactory: (
        hoteles: BuscadorHoteles,
        coberturas: ConsultarCoberturas,
        planes: PlanesDeHoteles,
        historial: HistorialDerechos,
      ) => new VerFicha(hoteles, coberturas, planes, historial),
    },
    {
      provide: ListarClientes,
      inject: [LISTA_HOTELES, PlanesDeHoteles, ModulosActivosDeHoteles],
      useFactory: (
        hoteles: ListaHoteles,
        planes: PlanesDeHoteles,
        modulos: ModulosActivosDeHoteles,
      ) => new ListarClientes(hoteles, planes, modulos),
    },
  ],
})
export class ConsolaModule {}
