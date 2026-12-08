import { type INestApplication, VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import type { Configuracion } from '../compartido/infraestructura/configuracion/configuracion';

const LIMITE_CUERPO = '100kb';

/** Middleware y ajustes HTTP comunes. Se usa igual en producción y en las pruebas e2e. */
export function configurarAplicacion(
  app: INestApplication,
  configuracion: Configuracion,
): INestApplication {
  const express = app as NestExpressApplication;
  // Solo se confía en los últimos N saltos de X-Forwarded-For: lo que el cliente ponga a la
  // izquierda se ignora, así nadie elige su IP para evadir el límite de peticiones (#51).
  express.set('trust proxy', configuracion.saltosProxy);
  express.disable('x-powered-by');
  app.use(helmet()); // antes del parser, para que también los 400 y 413 lleven cabeceras
  express.useBodyParser('json', { limit: LIMITE_CUERPO });
  // Sin credentials hasta que exista la historia de sesión con cookies.
  app.enableCors({
    origin: [...configuracion.origenesCors],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    maxAge: 600,
  });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI });
  app.enableShutdownHooks();
  return app;
}
