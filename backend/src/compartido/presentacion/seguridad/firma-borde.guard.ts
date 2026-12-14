import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { CABECERA_FIRMA, verificarPeticion } from '@gesthor/firma-borde';
import type { Request } from 'express';
import {
  NONCES_BORDE,
  type RegistroNoncesBorde,
  SECRETOS_BORDE,
  type SecretosBorde,
} from '../../aplicacion/puertos/borde';
import { RELOJ, type Reloj } from '../../aplicacion/puertos/reloj';

/**
 * Deja pasar solo peticiones firmadas por un Worker de borde con el secreto compartido (ADR-0010):
 * firma HMAC válida sobre método, ruta y cuerpo crudo, dentro de 5 minutos y con nonce no usado.
 * Sin secreto configurado rechaza todo. Al cliente solo le dice 401; el motivo queda en el registro.
 */
@Injectable()
export class FirmaBordeGuard implements CanActivate {
  private readonly registro = new Logger('FirmaBorde');

  constructor(
    @Inject(SECRETOS_BORDE) private readonly secretos: SecretosBorde,
    @Inject(NONCES_BORDE) private readonly nonces: RegistroNoncesBorde,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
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
        secretos: this.secretos.vigentes,
        cabecera: typeof cabecera === 'string' ? cabecera : undefined,
        ahora,
      },
    );
    let motivo: string | null = resultado.ok ? null : resultado.error;
    if (resultado.ok) {
      const { nonce, venceEn } = resultado.valor;
      if (!(await this.nonces.registrarSiNuevo(nonce, venceEn, ahora))) motivo = 'nonce-repetido';
    }
    if (motivo) {
      this.registro.warn(`Petición de borde rechazada: ${motivo}`);
      throw new UnauthorizedException();
    }
    return true;
  }
}
