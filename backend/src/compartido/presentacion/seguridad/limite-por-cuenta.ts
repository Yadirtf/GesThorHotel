import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerStorage } from '@nestjs/throttler';
import { ExcepcionPublica } from '../filtros/excepcion-publica';
import type { SesionDePeticion } from './con-sesion.decorador';

interface Limite {
  readonly nombre: string;
  readonly maximo: number;
  readonly segundos: number;
}
const LIMITE = Symbol('LimitePorCuenta');

/** Cuenta por cuenta, además del límite por red: corre después de las guardas globales, con la sesión ya puesta. */
@Injectable()
export class LimitePorCuentaGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(ThrottlerStorage) private readonly conteos: ThrottlerStorage,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const limite = this.reflector.get<Limite>(LIMITE, contexto.getHandler());
    const { sesion } = contexto.switchToHttp().getRequest<{ sesion?: SesionDePeticion }>();
    if (!sesion) throw new Error('LimitePorCuenta en una ruta sin sesión');
    const { nombre, maximo, segundos } = limite;
    const ventana = segundos * 1000;
    const { isBlocked } = await this.conteos.increment(
      `cuenta:${nombre}:${sesion.cuentaId}`,
      ventana,
      maximo,
      ventana,
      nombre,
    );
    if (isBlocked) {
      throw new ExcepcionPublica(
        HttpStatus.TOO_MANY_REQUESTS,
        'Hiciste esto muchas veces seguidas. Espera un momento e intenta de nuevo',
        { codigo: 'solicitud.limite_cuenta' },
      );
    }
    return true;
  }
}

/** Frena a una cuenta que recorre datos personales, aunque cambie de red (#72). */
export const LimitePorCuenta = (nombre: string, maximo: number, segundos: number) =>
  applyDecorators(
    SetMetadata(LIMITE, { nombre, maximo, segundos } satisfies Limite),
    UseGuards(LimitePorCuentaGuard),
  );
