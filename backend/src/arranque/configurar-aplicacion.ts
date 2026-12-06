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
  express.set('trust proxy', 1); // Render pone un proxy delante: así req.ip es la IP real.
  express.disable('x-powered-by');
  express.useBodyParser('json', { limit: LIMITE_CUERPO });
  app.use(helmet());
  app.enableCors({
    origin: [...configuracion.origenesCors],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
    maxAge: 600,
  });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI });
  app.enableShutdownHooks();
  return app;
}
