import { Global, Module } from '@nestjs/common';
import { RegistroNoncesEnMemoria } from '@gesthor/firma-borde';
import { NONCES_BORDE, SECRETOS_BORDE, type SecretosBorde } from '../../aplicacion/puertos/borde';
import { CONFIGURACION, type Configuracion } from '../configuracion/configuracion';

/**
 * Secretos y registro de nonces para verificar a los Workers de borde (ADR-0010). Los nonces viven en
 * memoria: la API corre en una sola instancia. Al escalar a varias se cambia por uno en Redis aquí.
 */
@Global()
@Module({
  providers: [
    {
      provide: SECRETOS_BORDE,
      inject: [CONFIGURACION],
      useFactory: (configuracion: Configuracion): SecretosBorde => ({
        vigentes: configuracion.secretosBorde,
      }),
    },
    { provide: NONCES_BORDE, useValue: new RegistroNoncesEnMemoria() },
  ],
  exports: [SECRETOS_BORDE, NONCES_BORDE],
})
export class BordeModule {}
