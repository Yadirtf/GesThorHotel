import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { CONFIGURACION, type Configuracion } from '../configuracion/configuracion';
import { ignorarEnRegistro, serializarPeticion, serializarRespuesta } from './serializadores';

/** Logs estructurados en JSON con lista blanca de campos (ver serializadores.ts). */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [CONFIGURACION],
      useFactory: (configuracion: Configuracion) => ({
        pinoHttp: {
          level: configuracion.nivelRegistro,
          serializers: { req: serializarPeticion, res: serializarRespuesta },
          autoLogging: { ignore: ignorarEnRegistro },
          transport:
            configuracion.entorno === 'development' ? { target: 'pino-pretty' } : undefined,
        },
      }),
    }),
  ],
})
export class RegistroModule {}
