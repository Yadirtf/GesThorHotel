import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { generarOpenApi } from '../../src/arranque/generar-openapi';
import { esquemaErrorApi } from '../../src/compartido/presentacion/contrato/esquema-error-api';
import {
  esquemaRespuestaSalud,
  esquemaRespuestaVivo,
} from '../../src/modulos/salud/presentacion/respuesta-salud';
import { conexionCaida, crearAppPrueba, servidor } from './app-de-prueba';

const CONTRATO = resolve(__dirname, '../../openapi.json');

describe('Contrato OpenAPI', () => {
  let app: INestApplication | undefined;
  afterEach(async () => app?.close());

  it('openapi.json está al día con los controladores (si falla: pnpm build && pnpm contrato:generar)', async () => {
    const generado = await generarOpenApi();
    expect(generado).toBe(await readFile(CONTRATO, 'utf8'));
  });

  it('documenta las rutas de salud con sus esquemas', async () => {
    const contrato = JSON.parse(await generarOpenApi()) as {
      paths: Record<string, { get: { responses: Record<string, unknown> } }>;
      components: { schemas: Record<string, unknown> };
    };
    expect(Object.keys(contrato.paths['/api/v1/salud']?.get.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '429', '500', '503']),
    );
    expect(Object.keys(contrato.components.schemas)).toEqual(
      expect.arrayContaining(['SaludInforme', 'SaludVivo', 'ErrorApi']),
    );
  });

  it('no referencia esquemas externos (el generador del frontend los descargaría)', async () => {
    expect(await generarOpenApi()).not.toMatch(/"\$ref":\s*"(?!#\/)/);
  });

  it('las respuestas reales cumplen el contrato (200, 503, 404)', async () => {
    app = await crearAppPrueba(null);
    const vivo = await request(servidor(app)).get('/api/v1/salud/vivo').expect(200);
    expect(esquemaRespuestaVivo.safeParse(vivo.body).success).toBe(true);
    const salud = await request(servidor(app)).get('/api/v1/salud').expect(200);
    expect(esquemaRespuestaSalud.safeParse(salud.body).success).toBe(true);
    const noExiste = await request(servidor(app)).get('/api/v1/nada').expect(404);
    expect(esquemaErrorApi.safeParse(noExiste.body).success).toBe(true);
    await app.close();
    app = await crearAppPrueba(conexionCaida);
    const degradado = await request(servidor(app)).get('/api/v1/salud').expect(503);
    expect(esquemaRespuestaSalud.safeParse(degradado.body).success).toBe(true);
  });

  it('la API no publica la documentación interactiva', async () => {
    app = await crearAppPrueba(null);
    for (const ruta of ['/api/docs', '/api', '/docs', '/api-json', '/api/openapi.json']) {
      await request(servidor(app)).get(ruta).expect(404);
    }
  });
});
