import { Global, Module } from '@nestjs/common';
import { cargarConfiguracion } from './cargar-configuracion';
import { CONFIGURACION } from './configuracion';

@Global()
@Module({
  providers: [{ provide: CONFIGURACION, useFactory: () => cargarConfiguracion(process.env) }],
  exports: [CONFIGURACION],
})
export class ConfiguracionModule {}
