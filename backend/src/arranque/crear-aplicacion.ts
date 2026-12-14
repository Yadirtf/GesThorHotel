import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { AppModule } from '../app.module';
import {
  CONFIGURACION,
  type Configuracion,
} from '../compartido/infraestructura/configuracion/configuracion';
import { configurarAplicacion } from './configurar-aplicacion';

/** Crea la aplicación lista para escuchar, con logs estructurados desde el primer mensaje. */
export async function crearAplicacion(): Promise<{
  app: NestExpressApplication;
  configuracion: Configuracion;
}> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    bodyParser: false,
    // El cuerpo crudo es lo que firman los Workers de borde (ADR-0010).
    rawBody: true,
  });
  app.useLogger(app.get(Logger));
  const configuracion = app.get<Configuracion>(CONFIGURACION);
  configurarAplicacion(app, configuracion);
  return { app, configuracion };
}
