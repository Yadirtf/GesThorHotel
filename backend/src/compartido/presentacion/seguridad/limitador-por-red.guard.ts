import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { prefijoIp } from '../red/prefijo-ip';

/** Límite de peticiones por cliente: IPv4 por dirección, IPv6 por su /64 (cambiar de dirección no lo evita). */
@Injectable()
export class LimitadorPorRedGuard extends ThrottlerGuard {
  protected override getTracker(peticion: Record<string, unknown>): Promise<string> {
    const ip = typeof peticion['ip'] === 'string' ? peticion['ip'] : '';
    return Promise.resolve(prefijoIp(ip, 'limite'));
  }
}
