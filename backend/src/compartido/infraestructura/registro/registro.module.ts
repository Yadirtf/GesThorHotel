import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { CONFIGURACION, type Configuracion } from '../configuracion/configuracion';
import { CAMPOS_OCULTOS } from './campos-ocultos';

/** Logs estructurados en JSON. Nunca registra cabeceras de autenticación, cookies ni cuerpos. */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [CONFIGURACION],
      useFactory: (configuracion: Configuracion) => ({
        pinoHttp: {
          level: configuracion.nivelRegistro,
          redact: { paths: [...CAMPOS_OCULTOS], censor: '[oculto]' },
          autoLogging: { ignore: (peticion) => peticion.url?.startsWith('/api/v1/salud') ?? false },
          transport:
            configuracion.entorno === 'development' ? { target: 'pino-pretty' } : undefined,
        },
      }),
    }),
  ],
})
export class RegistroModule {}
