import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CABECERA_FIRMA, derivarLlaveDeServicio, verificarPeticion } from '@gesthor/firma-borde';
import type { Request } from 'express';
import {
  NONCES_BORDE,
  type RegistroNoncesBorde,
  SECRETOS_BORDE,
  type SecretosBorde,
} from '../../aplicacion/puertos/borde';
import { RELOJ, type Reloj } from '../../aplicacion/puertos/reloj';

/** Metadato con los Workers que pueden llamar a una ruta; lo pone el decorador SoloBorde. */
export const EMISORES_BORDE = Symbol('EmisoresBorde');

/**
 * Deja pasar solo peticiones firmadas por un Worker de borde permitido en la ruta (ADR-0010): firma HMAC
 * válida sobre emisor, destino `nucleo`, método, ruta y cuerpo crudo, dentro de 5 minutos y con nonce no
 * usado. La llave de cada Worker se deriva del secreto maestro. Sin maestro o sin emisores declarados en la
 * ruta rechaza todo. Al cliente solo le dice 401; el motivo queda en el registro.
 */
@Injectable()
export class FirmaBordeGuard implements CanActivate {
  private readonly registro = new Logger('FirmaBorde');
  private readonly llaves = new Map<string, Promise<string[]>>();

  constructor(
    @Inject(SECRETOS_BORDE) private readonly secretos: SecretosBorde,
    @Inject(NONCES_BORDE) private readonly nonces: RegistroNoncesBorde,
    @Inject(RELOJ) private readonly reloj: Reloj,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const permitidos =
      this.reflector.get<readonly string[] | undefined>(EMISORES_BORDE, contexto.getHandler()) ??
      [];
    const peticion = contexto.switchToHttp().getRequest<Request & { rawBody?: Buffer }>();
    const ahora = Math.floor(this.reloj.ahora().getTime() / 1000);
    const cabecera = peticion.headers[CABECERA_FIRMA];
    const resultado = await verificarPeticion(
      {
        metodo: peticion.method,
        ruta: peticion.originalUrl,
        cuerpo: peticion.rawBody ? new Uint8Array(peticion.rawBody) : '',
      },
      {
        destino: 'nucleo',
        llavesDe: (emisor) => (permitidos.includes(emisor) ? this.llavesDe(emisor) : []),
        cabecera: typeof cabecera === 'string' ? cabecera : undefined,
        ahora,
      },
    );
    let motivo: string | null = resultado.ok ? null : resultado.error;
    if (resultado.ok) {
      const { emisor, nonce, venceEn } = resultado.valor;
      const nuevo = await this.nonces.registrarSiNuevo(`${emisor}:${nonce}`, venceEn, ahora);
      if (!nuevo) motivo = 'nonce-repetido';
    }
    if (motivo) {
      this.registro.warn(`Petición de borde rechazada: ${motivo}`);
      throw new UnauthorizedException();
    }
    return true;
  }

  /** Llaves del Worker con cada maestro vigente; se derivan una vez por emisor. */
  private llavesDe(emisor: string): Promise<string[]> {
    let llaves = this.llaves.get(emisor);
    if (!llaves) {
      llaves = Promise.all(this.secretos.vigentes.map((m) => derivarLlaveDeServicio(m, emisor)));
      this.llaves.set(emisor, llaves);
    }
    return llaves;
  }
}
