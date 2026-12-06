import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  COMPROBAR_BASE_DATOS,
  type ComprobarBaseDatos,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../compartido/infraestructura/configuracion/configuracion';
import { ConsultarSalud } from './aplicacion/consultar-salud';
import { SONDAS_DEPENDENCIAS, type SondaDependencia } from './aplicacion/puertos/sonda-dependencia';
import { SondaBaseDatos } from './infraestructura/sonda-base-datos';
import { SaludController } from './presentacion/salud.controller';

/** Composición del módulo: único archivo que conecta puertos con adaptadores. */
@Module({
  controllers: [SaludController],
  providers: [
    {
      provide: SONDAS_DEPENDENCIAS,
      inject: [COMPROBAR_BASE_DATOS],
      useFactory: (comprobar: ComprobarBaseDatos): SondaDependencia[] => [
        new SondaBaseDatos(comprobar),
      ],
    },
    {
      provide: ConsultarSalud,
      inject: [SONDAS_DEPENDENCIAS, RELOJ, CONFIGURACION],
      useFactory: (sondas: SondaDependencia[], reloj: Reloj, configuracion: Configuracion) =>
        new ConsultarSalud(sondas, reloj, configuracion.version),
    },
  ],
})
export class SaludModule {}
