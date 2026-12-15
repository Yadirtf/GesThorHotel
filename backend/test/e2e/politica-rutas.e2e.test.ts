import { Controller, Get, type INestApplication } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ModulesContainer } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RUTA_CON_SESION,
  RUTA_PUBLICA,
} from '../../src/compartido/presentacion/seguridad/con-sesion.decorador';
import { EMISORES_BORDE } from '../../src/compartido/presentacion/seguridad/firma-borde.guard';
import { configuracionPrueba, crearAppPrueba, servidor } from './app-de-prueba';

/** Un controlador nuevo que olvidó declarar su política: debe quedar cerrado. */
@Controller({ path: 'olvidada', version: '1' })
class RutaOlvidada {
  @Get()
  datos(): { secreto: string } {
    return { secreto: 'no debería verse' };
  }
}

type Politica = 'publica' | 'sesion' | 'borde' | 'sin declarar';

/** Cada ruta de la app con la política que declara su método o su clase. */
function politicas(app: INestApplication): Map<string, Politica> {
  const rutas = new Map<string, Politica>();
  for (const modulo of app.get(ModulesContainer).values()) {
    for (const { metatype } of modulo.controllers.values()) {
      if (typeof metatype !== 'function' || metatype === RutaOlvidada) continue;
      const prototipo = metatype.prototype as Record<string, unknown>;
      for (const nombre of Object.getOwnPropertyNames(prototipo)) {
        const metodo = prototipo[nombre];
        if (
          typeof metodo !== 'function' ||
          Reflect.getMetadata(METHOD_METADATA, metodo) === undefined
        )
          continue;
        const de = (clave: symbol): unknown =>
          (Reflect.getMetadata(clave, metodo) as unknown) ?? Reflect.getMetadata(clave, metatype);
        const politica: Politica = de(EMISORES_BORDE)
          ? 'borde'
          : de(RUTA_PUBLICA)
            ? 'publica'
            : de(RUTA_CON_SESION)
              ? 'sesion'
              : 'sin declarar';
        rutas.set(`${String(Reflect.getMetadata(PATH_METADATA, metatype))}#${nombre}`, politica);
      }
    }
  }
  return rutas;
}

describe('política de autenticación de las rutas (ADR-0012)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await crearAppPrueba(null, configuracionPrueba, [RutaOlvidada]);
  });
  afterAll(async () => app.close());

  it('cada ruta declara si es pública, de borde o con sesión, y las públicas son exactamente estas', () => {
    const rutas = politicas(app);
    expect([...rutas].filter(([, p]) => p === 'sin declarar')).toEqual([]);
    expect(
      [...rutas]
        .filter(([, p]) => p === 'publica')
        .map(([r]) => r)
        .sort(),
    ).toEqual([
      'empresas#registro',
      'salud#salud',
      'salud#vivo',
      'sesion#cerrarSesion',
      'sesion#entrar',
      'sesion#renovarSesion',
    ]);
  });

  it('una ruta que olvidó declararla responde 401, no sus datos', async () => {
    const r = await request(servidor(app)).get('/api/v1/olvidada').expect(401);
    expect(JSON.stringify(r.body)).not.toContain('secreto');
  });
});
