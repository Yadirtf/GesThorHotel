import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  CONEXION_BASE_DATOS,
  type ConexionBaseDatos,
} from '../../compartido/infraestructura/base-datos/conexion-base-datos';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../compartido/infraestructura/configuracion/configuracion';
import { RelojSistema } from '../../compartido/infraestructura/reloj/reloj-sistema';
import { ConsultarSalud } from './aplicacion/consultar-salud';
import { SONDAS_DEPENDENCIAS, type SondaDependencia } from './aplicacion/puertos/sonda-dependencia';
import { SondaBaseDatos } from './infraestructura/sonda-base-datos';
import { SaludController } from './presentacion/salud.controller';

/** Composición del módulo: único archivo que conecta puertos con adaptadores. */
@Module({
  controllers: [SaludController],
  providers: [
    { provide: RELOJ, useClass: RelojSistema },
    {
      provide: SONDAS_DEPENDENCIAS,
      inject: [CONEXION_BASE_DATOS],
      useFactory: (conexion: ConexionBaseDatos | null): SondaDependencia[] => [
        new SondaBaseDatos(conexion),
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
