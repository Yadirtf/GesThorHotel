import { SetMetadata } from '@nestjs/common';

export const RUTA_SIN_CONTAR_USO = Symbol('RutaSinContarUso');

/**
 * Ruta que la app consulta sola, sin que nadie toque la pantalla (#81): exige sesión como todas, pero no alarga la de
 * un dispositivo compartido, que se cierra tras 15 minutos sin uso (ADR-0012). Solo en rutas de consulta: lo exige
 * `politica-rutas.e2e.test.ts`.
 */
export const SinContarUso = (): MethodDecorator => SetMetadata(RUTA_SIN_CONTAR_USO, true);
