import 'reflect-metadata';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from '../app.module';
import { configurarRutas } from './configurar-rutas';

/** Destino del contrato: backend/openapi.json, que se sube al repositorio. */
const DESTINO = resolve(__dirname, '../../openapi.json');

/**
 * Genera el contrato OpenAPI sin conectarse a nada: el modo preview arma el grafo de módulos sin
 * instanciar proveedores (ni base de datos, ni configuración). Corre en el build del CI
 * (`pnpm contrato:generar` tras `pnpm build`), no en el de Render. Por eso ningún módulo debe tener
 * efectos al importarse (conexiones, Sentry.init): se harían aquí.
 * La documentación nunca se publica desde la API: no hay /docs en producción.
 */
export async function generarOpenApi(): Promise<string> {
  const app = await NestFactory.create(AppModule, { preview: true, logger: false });
  configurarRutas(app);
  const configuracion = new DocumentBuilder()
    .setTitle('API de GesThorHotel')
    .setDescription('Contrato del núcleo PMS. Lo consume el frontend con un cliente generado.')
    .setVersion('1')
    // Token de acceso de la sesión (ADR-0012): lo exigen las rutas que no son públicas.
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'bearer')
    .build();
  const documento = SwaggerModule.createDocument(app, configuracion);
  await app.close();
  return `${JSON.stringify(documento, null, 2)}\n`;
}

if (require.main === module) {
  generarOpenApi()
    .then((contrato) => writeFile(DESTINO, contrato))
    .catch((error: unknown) => {
      process.stderr.write(`No se pudo generar openapi.json: ${String(error)}\n`);
      process.exitCode = 1;
    });
}
