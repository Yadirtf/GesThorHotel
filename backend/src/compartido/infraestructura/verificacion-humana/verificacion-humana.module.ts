import { Global, Logger, Module } from '@nestjs/common';
import {
  VERIFICADOR_HUMANO,
  type VerificadorHumano,
} from '../../aplicacion/puertos/verificador-humano';
import { CONFIGURACION, type Configuracion } from '../configuracion/configuracion';
import { VerificadorSinTurnstile, VerificadorTurnstile } from './verificador-turnstile';

/** Verificación humana con Cloudflare Turnstile (#153) para registro e inicio de sesión. */
@Global()
@Module({
  providers: [
    {
      provide: VERIFICADOR_HUMANO,
      inject: [CONFIGURACION],
      useFactory: (configuracion: Configuracion): VerificadorHumano | null => {
        const { secretoTurnstile, origenesCors, entorno } = configuracion;
        if (!secretoTurnstile)
          return entorno === 'production' ? null : new VerificadorSinTurnstile();
        return new VerificadorTurnstile({
          secreto: secretoTurnstile,
          hosts: origenesCors.map((origen) => new URL(origen).hostname),
          avisos: new Logger('Turnstile'),
        });
      },
    },
  ],
  exports: [VERIFICADOR_HUMANO],
})
export class VerificacionHumanaModule {}
