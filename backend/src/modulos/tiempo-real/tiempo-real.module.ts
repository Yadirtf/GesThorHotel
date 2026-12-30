import { Module } from '@nestjs/common';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../compartido/infraestructura/configuracion/configuracion';
import { ejecutarConContexto } from '../../compartido/infraestructura/observabilidad/contexto-peticion';
import { nuevoIdPeticion } from '../../compartido/infraestructura/observabilidad/id-peticion';
import { crearConfianzaProxy } from '../../compartido/infraestructura/red/confianza-proxy';
import { ipDelCliente } from '../../compartido/infraestructura/red/ip-del-cliente';
import { ConsultarAccesoASede, EmpresasModule } from '../empresas';
import { AutenticarAcceso, IdentidadModule } from '../identidad';
import { AutorizarConexion } from './aplicacion/autorizar-conexion';
import {
  AJUSTES_PUERTA,
  type AjustesPuerta,
  PuertaTiempoReal,
} from './presentacion/puerta-tiempo-real';

/** Avisa a las pantallas abiertas que algo cambió en su sede (ADR-0023). */
@Module({
  imports: [IdentidadModule, EmpresasModule],
  providers: [
    {
      provide: AutorizarConexion,
      inject: [AutenticarAcceso, ConsultarAccesoASede],
      useFactory: (autenticar: AutenticarAcceso, acceso: ConsultarAccesoASede) =>
        new AutorizarConexion(autenticar, acceso, (trabajo) =>
          ejecutarConContexto({ idPeticion: nuevoIdPeticion() }, trabajo),
        ),
    },
    {
      provide: AJUSTES_PUERTA,
      inject: [CONFIGURACION],
      useFactory: ({ origenesCors, proxyDelante }: Configuracion): AjustesPuerta => {
        const confianza = crearConfianzaProxy(proxyDelante);
        return {
          origenes: origenesCors,
          ipDe: (peticion) => ipDelCliente(peticion, confianza),
        };
      },
    },
    PuertaTiempoReal,
  ],
})
export class TiempoRealModule {}
