import type { Provider } from '@nestjs/common';
import type { DependenciasSegundoFactor } from '../aplicacion/abrir-desafio';
import { CambiarCelular } from '../aplicacion/cambiar-celular';
import { GestionarSegundoFactor } from '../aplicacion/gestionar-segundo-factor';
import { HASHEADOR, type Hasheador } from '../aplicacion/puertos/hasheador';
import type { DependenciasGestion } from '../aplicacion/reautenticar';
import type { RepositoriosIdentidad } from './componer-sesiones';
import { SEGUNDO_FACTOR } from './proveedores-segundo-factor';

export const GESTION = Symbol('DependenciasGestion');

/** Gestionar la verificación (#176): reutiliza el TOTP, el cifrador y el reloj del segundo factor. */
export function proveedoresGestionSegundoFactor(repositorios: symbol): Provider[] {
  return [
    {
      provide: GESTION,
      inject: [repositorios, SEGUNDO_FACTOR, HASHEADOR],
      useFactory: (
        r: RepositoriosIdentidad,
        sf: DependenciasSegundoFactor,
        hasheador: Hasheador,
      ): DependenciasGestion => ({
        gestion: r.gestion,
        totp: sf.totp,
        cifrador: sf.cifrador,
        hasheador,
        secretos: sf.secretos,
        reloj: sf.reloj,
      }),
    },
    {
      provide: GestionarSegundoFactor,
      inject: [GESTION],
      useFactory: (d: DependenciasGestion) => new GestionarSegundoFactor(d),
    },
    {
      provide: CambiarCelular,
      inject: [GESTION],
      useFactory: (d: DependenciasGestion) => new CambiarCelular(d),
    },
  ];
}
