import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  RUTA_CON_SESION,
  type SesionDePeticion,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import { AutenticarAcceso } from '../aplicacion/autenticar-acceso';

const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

/**
 * Guarda global: en las rutas marcadas con @ConSesion() exige un token de acceso válido cuya sesión siga viva
 * (ADR-0012) y deja la sesión en la petición. Las demás rutas no las toca. Al cliente solo le dice 401.
 */
@Injectable()
export class AutenticacionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AutenticarAcceso) private readonly autenticar: AutenticarAcceso,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const exige = this.reflector.getAllAndOverride<boolean | undefined>(RUTA_CON_SESION, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);
    if (!exige) return true;
    const peticion = contexto.switchToHttp().getRequest<Request & { sesion?: SesionDePeticion }>();
    const token = BEARER.exec(peticion.headers.authorization ?? '')?.[1];
    const reclamos = token ? await this.autenticar.ejecutar(token) : null;
    if (!reclamos) {
      throw new ExcepcionPublica(401, 'Tu sesión terminó. Vuelve a entrar', {
        codigo: 'sesion.invalida',
      });
    }
    peticion.sesion = reclamos;
    return true;
  }
}
