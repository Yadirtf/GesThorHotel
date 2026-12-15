import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { VigilarTasaErrores } from '../compartido/aplicacion/observabilidad/vigilar-tasa-errores';
import type { Configuracion } from '../compartido/infraestructura/configuracion/configuracion';
import { crearConfianzaProxy } from '../compartido/infraestructura/red/confianza-proxy';
import { crearMiddlewareContexto } from '../compartido/infraestructura/observabilidad/middleware-contexto';
import { configurarRutas } from './configurar-rutas';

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
  // Con credentials para la cookie de sesión (#59): solo los orígenes exactos de la app, nunca '*'.
  app.enableCors({
    origin: [...configuracion.origenesCors],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    maxAge: 600,
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    allowedHeaders: [
      'Content-Type',
      'Accept',
      'X-Request-Id',
      'Authorization',
      'X-Gesthor-Csrf',
      'X-Gesthor-Sede',
    ],
  });
  configurarRutas(app);
  app.enableShutdownHooks();
  return app;
}
