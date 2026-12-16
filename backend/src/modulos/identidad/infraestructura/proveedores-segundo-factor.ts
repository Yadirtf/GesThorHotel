import { Logger, type Provider } from '@nestjs/common';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { RELOJ } from '../../../compartido/aplicacion/puertos/reloj';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../../compartido/infraestructura/configuracion/configuracion';
import type { DependenciasSegundoFactor } from '../aplicacion/abrir-desafio';
import { ActivarSegundoFactor } from '../aplicacion/activar-segundo-factor';
import { FIRMADOR_TOKENS, type FirmadorTokens } from '../aplicacion/puertos/firmador';
import type { GeneradorSecretos } from '../aplicacion/puertos/secretos';
import { VerificarSegundoFactor } from '../aplicacion/verificar-segundo-factor';
import { CifradorAesGcm } from './cifrador-aes-gcm';
import type { RepositoriosIdentidad } from './componer-sesiones';
import { TotpNode } from './totp-node';

export const SEGUNDO_FACTOR = Symbol('DependenciasSegundoFactor');

/**
 * Piezas de la verificación en dos pasos (#62). Sin CLAVE_CIFRADO_IDENTIDAD (solo en producción) el cifrador
 * queda en null y quien debe dar el código recibe 503 en vez de entrar sin él; se avisa al arrancar.
 */
export function proveedoresSegundoFactor(
  repositorios: symbol,
  secretos: GeneradorSecretos,
): Provider[] {
  return [
    {
      provide: SEGUNDO_FACTOR,
      inject: [repositorios, CONFIGURACION, FIRMADOR_TOKENS, RELOJ],
      useFactory: (
        r: RepositoriosIdentidad,
        configuracion: Configuracion,
        firmador: FirmadorTokens | null,
        reloj: Reloj,
      ): DependenciasSegundoFactor => ({
        segundoFactor: r.segundoFactor,
        totp: new TotpNode(),
        cifrador: cifradorDe(configuracion),
        secretos,
        firmador,
        reloj,
      }),
    },
    {
      provide: VerificarSegundoFactor,
      inject: [SEGUNDO_FACTOR],
      useFactory: (d: DependenciasSegundoFactor) => new VerificarSegundoFactor(d),
    },
    {
      provide: ActivarSegundoFactor,
      inject: [SEGUNDO_FACTOR],
      useFactory: (d: DependenciasSegundoFactor) => new ActivarSegundoFactor(d),
    },
  ];
}

function cifradorDe(configuracion: Configuracion): CifradorAesGcm | null {
  if (configuracion.llavesCifradoIdentidad.length > 0) {
    return new CifradorAesGcm(configuracion.llavesCifradoIdentidad);
  }
  new Logger('Identidad').error(
    'Falta CLAVE_CIFRADO_IDENTIDAD: dueños y administradores no pueden entrar (503) hasta configurarla',
  );
  return null;
}
