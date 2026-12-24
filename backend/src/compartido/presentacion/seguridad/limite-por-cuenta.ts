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
import type { Response } from 'express';
import { ExcepcionPublica } from '../filtros/excepcion-publica';
import type { SesionDePeticion } from './con-sesion.decorador';

/** Cuántas peticiones y en cuánto tiempo, en milisegundos. */
type Tope = readonly [maximo: number, ventana: number];
export const MINUTO = 60_000;
export const HORA = 60 * MINUTO;
interface Limite {
  readonly nombre: string;
  readonly topes: readonly Tope[];
  /** Qué peticiones cuentan, según el cuerpo sin validar. Sin esto, todas. */
  readonly si?: (cuerpo: unknown) => boolean;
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
    const { sesion, body } = contexto
      .switchToHttp()
      .getRequest<{ sesion?: SesionDePeticion; body?: unknown }>();
    if (!sesion) throw new Error('LimitePorCuenta en una ruta sin sesión');
    const { nombre, topes, si } = limite;
    if (si && !si(body)) return true;
    const conteos = await Promise.all(
      topes.map(([maximo, ventana]) =>
        this.conteos.increment(
          `cuenta:${nombre}:${ventana}:${sesion.cuentaId}`,
          ventana,
          maximo,
          ventana,
          nombre,
        ),
      ),
    );
    const frenados = conteos.filter(({ isBlocked }) => isBlocked);
    if (frenados.length > 0) {
      const segundos = Math.max(1, ...frenados.map(({ timeToBlockExpire }) => timeToBlockExpire));
      contexto.switchToHttp().getResponse<Response>().setHeader('Retry-After', String(segundos));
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
export const LimitePorCuenta = (limite: Limite) =>
  applyDecorators(SetMetadata(LIMITE, limite), UseGuards(LimitePorCuentaGuard));
