import { Module } from '@nestjs/common';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  VERIFICADOR_HUMANO,
  type VerificadorHumano,
} from '../../compartido/aplicacion/puertos/verificador-humano';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../compartido/infraestructura/configuracion/configuracion';
import { IdentidadModule, PrepararCuenta } from '../identidad';
import { RegistrarEmpresa } from './aplicacion/registrar-empresa';
import { RepositorioRegistroPg } from './infraestructura/repositorio-registro-pg';
import { REGISTRAR_EMPRESA, RegistroController } from './presentacion/registro.controller';

/** Composición del módulo de empresas: empresas, sedes y miembros (#58, ADR-0012). */
@Module({
  imports: [IdentidadModule],
  controllers: [RegistroController],
  providers: [
    {
      provide: REGISTRAR_EMPRESA,
      inject: [CONFIGURACION, EJECUTOR_EMPRESA, PrepararCuenta, VERIFICADOR_HUMANO],
      useFactory: (
        configuracion: Configuracion,
        ejecutor: EjecutorEmpresa | null,
        prepararCuenta: PrepararCuenta,
        verificador: VerificadorHumano | null,
      ): RegistrarEmpresa | null =>
        configuracion.registroAbierto && ejecutor !== null
          ? new RegistrarEmpresa(prepararCuenta, new RepositorioRegistroPg(ejecutor), verificador)
          : null,
    },
  ],
})
export class EmpresasModule {}
