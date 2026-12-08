import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { CONFIGURACION, type Configuracion } from '../configuracion/configuracion';
import { camposDeContexto, contextoActual } from '../observabilidad/contexto-peticion';
import { ignorarEnRegistro, serializarPeticion, serializarRespuesta } from './serializadores';

/**
 * Logs estructurados en JSON con lista blanca de campos (ver serializadores.ts).
 * Cada línea lleva id_peticion, y empresa_id y sede_id cuando la petición ya los conoce.
 */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [CONFIGURACION],
      useFactory: (configuracion: Configuracion) => ({
        pinoHttp: {
          level: configuracion.nivelRegistro,
          // El id lo asigna middleware-contexto.ts antes que pino; empresa y sede se leen al escribir cada log.
          genReqId: (peticion) => peticion.id,
          mixin: () => camposDeContexto(contextoActual()),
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
