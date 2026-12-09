import { type INestApplication, VersioningType } from '@nestjs/common';

/** Prefijo y versión de las rutas: los usa la app y también el generador de openapi.json. */
export function configurarRutas(app: INestApplication): INestApplication {
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI });
  return app;
}
