import { type INestApplication, VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { VigilarTasaErrores } from '../compartido/aplicacion/observabilidad/vigilar-tasa-errores';
import type { Configuracion } from '../compartido/infraestructura/configuracion/configuracion';
import { crearConfianzaProxy } from '../compartido/infraestructura/red/confianza-proxy';
import { crearMiddlewareContexto } from '../compartido/infraestructura/observabilidad/middleware-contexto';

const LIMITE_CUERPO = '100kb';

/** Middleware y ajustes HTTP comunes. Se usa igual en producción y en las pruebas e2e. */
export function configurarAplicacion(
  app: INestApplication,
  configuracion: Configuracion,
): INestApplication {
  const express = app as NestExpressApplication;
  // Solo se confía en los proxies medidos, cada uno en su posición: lo que el cliente ponga en
  // X-Forwarded-For se ignora, así nadie elige su IP para evadir el límite de peticiones (#51).
  express.set('trust proxy', crearConfianzaProxy(configuracion.proxyDelante));
  express.disable('x-powered-by');
  app.use(crearMiddlewareContexto(app.get(VigilarTasaErrores))); // primero: id de petición y contexto de logs
  app.use(helmet()); // antes del parser, para que también los 400 y 413 lleven cabeceras
  express.useBodyParser('json', { limit: LIMITE_CUERPO });
  // Sin credentials hasta que exista la historia de sesión con cookies.
  app.enableCors({
    origin: [...configuracion.origenesCors],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    maxAge: 600,
    exposedHeaders: ['X-Request-Id'],
    allowedHeaders: ['Content-Type', 'Accept', 'X-Request-Id'],
  });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI });
  app.enableShutdownHooks();
  return app;
}
