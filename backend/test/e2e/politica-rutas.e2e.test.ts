import { Controller, Get, type INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ModulesContainer } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RUTA_CON_SESION,
  RUTA_PUBLICA,
} from '../../src/compartido/presentacion/seguridad/con-sesion.decorador';
import { EMISORES_BORDE } from '../../src/compartido/presentacion/seguridad/firma-borde.guard';
import {
  RUTA_PERMISO,
  RUTA_SOLO_SESION,
} from '../../src/compartido/presentacion/seguridad/autorizacion.decorador';
import {
  RUTA_EN_SOLO_LECTURA,
  RUTA_MODULO,
} from '../../src/compartido/presentacion/seguridad/requiere-modulo.decorador';
import { RUTA_OPERADOR } from '../../src/compartido/presentacion/seguridad/operador.decorador';
import { RUTA_SIN_CONTAR_USO } from '../../src/compartido/presentacion/seguridad/sin-contar-uso.decorador';
import { configuracionPrueba, crearAppPrueba, servidor } from './app-de-prueba';

/** Un controlador nuevo que olvidó declarar su política: debe quedar cerrado. */
@Controller({ path: 'olvidada', version: '1' })
class RutaOlvidada {
  @Get()
  datos(): { secreto: string } {
    return { secreto: 'no debería verse' };
  }
}

type Politica =
  | 'publica'
  | 'permiso'
  | 'operador'
  | 'solo-sesion'
  | 'sesion sin permiso'
  | 'borde'
  | 'sin declarar';

/** La dirección completa de una ruta, la escriba en la clase, en el método o en los dos. */
function caminos(clase: object, metodo: object): string[] {
  const partes = (de: object) =>
    [Reflect.getMetadata(PATH_METADATA, de) as string | string[] | undefined].flat();
  return partes(clase).flatMap((base) =>
    partes(metodo).map((resto) =>
      `${base ?? ''}/${resto ?? ''}`.split('/').filter(Boolean).join('/'),
    ),
  );
}

/** Cada ruta de la app con la política que declara su método o su clase, y si depende de un módulo opcional. */
function politicas(
  app: INestApplication,
  deModulo = new Set<string>(),
  sinContarUso = new Set<string>(),
  sinOperador = new Set<string>(),
): Map<string, Politica> {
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
            : de(RUTA_PERMISO)
              ? 'permiso'
              : de(RUTA_OPERADOR)
                ? 'operador'
                : de(RUTA_SOLO_SESION)
                  ? 'solo-sesion'
                  : de(RUTA_CON_SESION)
                    ? 'sesion sin permiso'
                    : 'sin declarar';
        const ruta = `${String(Reflect.getMetadata(PATH_METADATA, metatype))}#${nombre}`;
        rutas.set(ruta, politica);
        if (politica !== 'operador') {
          for (const camino of caminos(metatype, metodo)) {
            if (/^consola(\/|$)/.test(camino)) sinOperador.add(camino);
          }
        }
        if (de(RUTA_MODULO) ?? de(RUTA_EN_SOLO_LECTURA)) deModulo.add(ruta);
        const verbo = RequestMethod[Reflect.getMetadata(METHOD_METADATA, metodo) as RequestMethod];
        if (de(RUTA_SIN_CONTAR_USO)) sinContarUso.add(`${verbo} ${ruta}`);
      }
    }
  }
  return rutas;
}

it('la dirección de una ruta se reconoce en la clase, en el método o en una lista', () => {
  class Suelta {
    @Get('/consola/x')
    ver(): void {}
  }
  class ConLista {
    @Get()
    ver(): void {}
  }
  Controller({ version: '1' })(Suelta);
  Controller({ path: ['otra', '/consola/y'] })(ConLista);
  expect(caminos(Suelta, Suelta.prototype.ver)).toEqual(['consola/x']);
  expect(caminos(ConLista, ConLista.prototype.ver)).toEqual(['otra', 'consola/y']);
});

describe('política de autenticación y autorización de las rutas (ADR-0012, ADR-0013)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await crearAppPrueba(null, configuracionPrueba, [RutaOlvidada]);
  });
  afterAll(async () => app.close());

  it('cada ruta declara si es pública, de borde o con sesión, y las públicas son exactamente estas', () => {
    const rutas = politicas(app);
    expect([...rutas].filter(([, p]) => p === 'sin declarar')).toEqual([]);
    // ADR-0013: toda ruta con sesión pide un permiso o declara que solo necesita la sesión.
    expect([...rutas].filter(([, p]) => p === 'sesion sin permiso')).toEqual([]);
    // ADR-0020: la consola de la plataforma. Ningún rol de un hotel alcanza.
    expect(
      [...rutas]
        .filter(([, p]) => p === 'operador')
        .map(([r]) => r)
        .sort(),
    ).toEqual([
      'consola#consultar',
      'consola#otorgar',
      'consola#retirar',
      'consola/conversion#ver',
      'consola/hoteles#lista',
      'consola/hoteles#ver',
      'consola/oferta#guardar',
      'consola/oferta#publicar',
      'consola/oferta#ver',
    ]);
    // Una ruta nueva de la consola que olvide exigirlo no pasa de aquí (#112).
    const sinOperador = new Set<string>();
    politicas(app, undefined, undefined, sinOperador);
    expect([...sinOperador]).toEqual([]);
    expect(
      [...rutas]
        .filter(([, p]) => p === 'solo-sesion')
        .map(([r]) => r)
        .sort(),
    ).toEqual([
      // Gestionar la verificación propia (#176): lo que cambia algo pide contraseña y código otra vez.
      'cuenta/pin#definir',
      'cuenta/pin#estado',
      'cuenta/pin#quitar',
      'cuenta/segundo-factor#confirmarCambio',
      'cuenta/segundo-factor#estado',
      'cuenta/segundo-factor#iniciarCambio',
      'cuenta/segundo-factor#regenerarCodigos',
      'mi-acceso#miAcceso',
      // No lee ni devuelve nada: la guarda anota que el token nuevo llegó (ADR-0040).
      'sesion#confirmar',
      'sesion#yo',
    ]);
    expect(
      [...rutas]
        .filter(([, p]) => p === 'publica')
        .map(([r]) => r)
        .sort(),
    ).toEqual([
      // Suma uno a un paso del armador (#83), sin saber de quién.
      'conversion/pasos#recibir',
      'empresas#registro',
      'invitaciones#aceptar',
      'invitaciones#consultar',
      // Los planes publicados (#219): sin cuenta, y nunca el borrador.
      'oferta#vigente',
      'salud#salud',
      'salud#vivo',
      'sesion#cerrarSesion',
      'sesion#entrar',
      'sesion#renovarSesion',
      // Cambiar de persona (#66): las protege la cookie del dispositivo compartido.
      'sesion/pin#conPin',
      'sesion/pin#personas',
      // Segundo paso de entrar (#62): las protege el desafío de un solo uso.
      'sesion/segundo-factor#activarApp',
      'sesion/segundo-factor#verificarCodigo',
    ]);
  });

  it('una ruta de módulo opcional siempre pide un permiso: sin sede no se sabe si está encendido (ADR-0011)', () => {
    const deModulo = new Set<string>();
    const rutas = politicas(app, deModulo);
    expect([...deModulo].filter((ruta) => rutas.get(ruta) !== 'permiso')).toEqual([]);
  });

  it('solo no cuentan como uso las consultas que la app repite sola (ADR-0012, ADR-0018)', () => {
    const sinContarUso = new Set<string>();
    politicas(app, undefined, sinContarUso);
    expect([...sinContarUso].sort()).toEqual([
      'GET calendario#ver',
      'GET disponibilidad#disponibilidad',
      'GET habitaciones#tablero',
      'GET habitaciones/importaciones#ultima',
      'GET habitaciones/importaciones#ver',
      'GET limpieza/mis-tareas#ver',
      'GET limpieza/reparto#ver',
      'POST sesion#confirmar',
    ]);
  });

  it('una ruta que olvidó declararla responde 401, no sus datos', async () => {
    const r = await request(servidor(app)).get('/api/v1/olvidada').expect(401);
    expect(JSON.stringify(r.body)).not.toContain('secreto');
  });
});
