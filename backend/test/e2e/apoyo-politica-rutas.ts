import { type INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ModulesContainer } from '@nestjs/core';
import {
  RUTA_CON_SESION,
  RUTA_PUBLICA,
} from '../../src/compartido/presentacion/seguridad/con-sesion.decorador';
import { EMISORES_BORDE } from '../../src/compartido/presentacion/seguridad/firma-borde.guard';
import {
  RUTA_A_SOPORTE,
  RUTA_PERMISO,
  RUTA_SOLO_SESION,
} from '../../src/compartido/presentacion/seguridad/autorizacion.decorador';
import {
  RUTA_EN_SOLO_LECTURA,
  RUTA_MODULO,
} from '../../src/compartido/presentacion/seguridad/requiere-modulo.decorador';
import { RUTA_OPERADOR } from '../../src/compartido/presentacion/seguridad/operador.decorador';
import { RUTA_SIN_CONTAR_USO } from '../../src/compartido/presentacion/seguridad/sin-contar-uso.decorador';

/** El controlador de prueba que olvida declarar su política se reconoce por su dirección. */
export const OLVIDADA = 'olvidada';

type Politica =
  | 'publica'
  | 'permiso'
  | 'operador'
  | 'solo-sesion'
  | 'sesion sin permiso'
  | 'borde'
  | 'sin declarar';

/** La dirección completa de una ruta, la escriba en la clase, en el método o en los dos. */
export function caminos(clase: object, metodo: object): string[] {
  const partes = (de: object) =>
    [Reflect.getMetadata(PATH_METADATA, de) as string | string[] | undefined].flat();
  return partes(clase).flatMap((base) =>
    partes(metodo).map((resto) =>
      `${base ?? ''}/${resto ?? ''}`.split('/').filter(Boolean).join('/'),
    ),
  );
}

/** Cada ruta de la app con la política que declara su método o su clase, y si depende de un módulo opcional. */
export function politicas(
  app: INestApplication,
  deModulo = new Set<string>(),
  sinContarUso = new Set<string>(),
  sinOperador = new Set<string>(),
  aSoporte = new Map<string, unknown>(),
): Map<string, Politica> {
  const rutas = new Map<string, Politica>();
  for (const modulo of app.get(ModulesContainer).values()) {
    for (const { metatype } of modulo.controllers.values()) {
      if (typeof metatype !== 'function') continue;
      if (Reflect.getMetadata(PATH_METADATA, metatype) === OLVIDADA) continue;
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
        if (de(RUTA_A_SOPORTE)) aSoporte.set(`${verbo} ${ruta}`, de(RUTA_PERMISO));
        if (de(RUTA_SIN_CONTAR_USO)) sinContarUso.add(`${verbo} ${ruta}`);
      }
    }
  }
  return rutas;
}
