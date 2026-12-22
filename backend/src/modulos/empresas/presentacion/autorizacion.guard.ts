import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import type { Permiso } from '../../../compartido/dominio/permisos';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import {
  CABECERA_SEDE,
  RUTA_CON_PIN,
  RUTA_PERMISO,
  RUTA_SOLO_SESION,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  RUTA_PUBLICA,
  type SesionDePeticion,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { EMISORES_BORDE } from '../../../compartido/presentacion/seguridad/firma-borde.guard';
import { ResolverAcceso } from '../aplicacion/resolver-acceso';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Peticion = Request & { sesion?: SesionDePeticion; acceso?: AccesoDePeticion };

const denegado = (codigo = 'acceso.denegado'): ExcepcionPublica =>
  new ExcepcionPublica(HttpStatus.FORBIDDEN, 'Tu rol en esta sede no te permite hacer esto', {
    codigo,
  });

const requiereContrasena = (): ExcepcionPublica =>
  new ExcepcionPublica(HttpStatus.FORBIDDEN, 'Para hacer esto, escribe tu contraseña', {
    codigo: 'cuenta.requiere_contrasena',
  });

/**
 * Guarda global de autorización, cerrada por defecto (ADR-0013). Corre después de la de autenticación: toda
 * ruta con sesión debe declarar @Requiere(permiso) o @SoloSesion(); si no, 403. Con @Requiere, resuelve la sede
 * activa y el rol en ella leyendo la base en cada petición, y deja el acceso en la petición.
 */
@Injectable()
export class AutorizacionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(ResolverAcceso) private readonly resolver: ResolverAcceso,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const destinos = [contexto.getHandler(), contexto.getClass()];
    const de = <T>(clave: symbol): T | undefined =>
      this.reflector.getAllAndOverride<T | undefined>(clave, destinos);
    if (de<boolean>(RUTA_PUBLICA) === true || de(EMISORES_BORDE) !== undefined) return true;
    const peticion = contexto.switchToHttp().getRequest<Peticion>();
    const sesion = peticion.sesion;
    // La autenticación no dejó sesión: nunca se autoriza a ciegas.
    if (!sesion)
      throw new ExcepcionPublica(HttpStatus.UNAUTHORIZED, 'Tu sesión terminó', {
        codigo: 'sesion.invalida',
      });
    // Antes que nada más: una ruta que no declara @PermitidoConPin pide la contraseña, tenga o no permiso (#66).
    if (sesion.metodo === 'pin' && de<boolean>(RUTA_CON_PIN) !== true) throw requiereContrasena();
    if (de<boolean>(RUTA_SOLO_SESION) === true) return true;
    const permiso = de<Permiso>(RUTA_PERMISO);
    if (permiso === undefined) throw denegado('acceso.sin_politica');
    const cabecera = peticion.headers[CABECERA_SEDE];
    if (cabecera !== undefined && (typeof cabecera !== 'string' || !UUID.test(cabecera))) {
      throw denegado();
    }
    const resultado = await this.resolver.ejecutar(sesion, cabecera ?? null, permiso);
    if (!resultado.ok) {
      if (resultado.error.codigo === 'sede.elegir') {
        throw new ExcepcionPublica(HttpStatus.CONFLICT, resultado.error.mensaje, {
          codigo: 'sede.elegir',
        });
      }
      throw denegado();
    }
    peticion.acceso = resultado.valor;
    return true;
  }
}
