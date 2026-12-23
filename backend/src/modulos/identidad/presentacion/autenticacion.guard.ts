import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  RUTA_PUBLICA,
  type SesionDePeticion,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { EMISORES_BORDE } from '../../../compartido/presentacion/seguridad/firma-borde.guard';
import { RUTA_SIN_CONTAR_USO } from '../../../compartido/presentacion/seguridad/sin-contar-uso.decorador';
import { AutenticarAcceso } from '../aplicacion/autenticar-acceso';
import { erroresSesion } from '../aplicacion/errores-sesion';
import { excepcionDeSesion } from './errores-sesion-http';

const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

/**
 * Guarda global, cerrada por defecto (ADR-0012): toda ruta exige un token de acceso válido cuya sesión siga
 * viva, salvo las marcadas @Publica() y las de los Workers (@SoloBorde, con su propia firma). Deja la sesión
 * en la petición. Al cliente solo le dice 401.
 */
@Injectable()
export class AutenticacionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AutenticarAcceso) private readonly autenticar: AutenticarAcceso,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const destinos = [contexto.getHandler(), contexto.getClass()];
    const publica = this.reflector.getAllAndOverride<boolean | undefined>(RUTA_PUBLICA, destinos);
    const borde = this.reflector.getAllAndOverride<unknown>(EMISORES_BORDE, destinos);
    if (publica === true || borde !== undefined) return true;
    const peticion = contexto.switchToHttp().getRequest<Request & { sesion?: SesionDePeticion }>();
    const token = BEARER.exec(peticion.headers.authorization ?? '')?.[1];
    const sinUso = this.reflector.get<boolean | undefined>(
      RUTA_SIN_CONTAR_USO,
      contexto.getHandler(),
    );
    const reclamos = token ? await this.autenticar.ejecutar(token, sinUso !== true) : null;
    if (!reclamos) throw excepcionDeSesion(erroresSesion.invalida());
    peticion.sesion = reclamos;
    return true;
  }
}
