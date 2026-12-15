import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';

export const CABECERA_CSRF = 'x-gesthor-csrf';

/** Orígenes exactos de la app (ORIGENES_CORS); los entrega identidad.module.ts. */
export const ORIGENES_APP = Symbol('OrigenesApp');

/**
 * Defensa CSRF de las rutas que usan la cookie (ADR-0012): el Origin debe ser exactamente el de la app y debe
 * venir la cabecera x-gesthor-csrf, que un formulario de otro sitio no puede poner sin pasar por CORS.
 */
@Injectable()
export class OrigenConfiableGuard implements CanActivate {
  private readonly origenes: ReadonlySet<string>;

  constructor(@Inject(ORIGENES_APP) origenesApp: readonly string[]) {
    // Se comparan orígenes normalizados: "https://app.ejemplo.co/" en la variable vale como el Origin real.
    this.origenes = new Set(origenesApp.map((url) => new URL(url).origin));
  }

  canActivate(contexto: ExecutionContext): boolean {
    const peticion = contexto.switchToHttp().getRequest<Request>();
    const origen = peticion.headers.origin;
    const confiable =
      typeof origen === 'string' &&
      this.origenes.has(origen) &&
      peticion.headers[CABECERA_CSRF] === '1';
    if (!confiable) {
      throw new ExcepcionPublica(403, 'Origen no permitido', { codigo: 'sesion.origen' });
    }
    return true;
  }
}
