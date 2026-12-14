import { Module } from '@nestjs/common';
import { PrepararCuenta } from './aplicacion/preparar-cuenta';
import { HASHEADOR, type Hasheador } from './aplicacion/puertos/hasheador';
import { HasheadorArgon2 } from './infraestructura/hasheador-argon2';

/** Composición del módulo de identidad (ADR-0012). Por ahora prepara cuentas para el registro (#58). */
@Module({
  providers: [
    { provide: HASHEADOR, useClass: HasheadorArgon2 },
    {
      provide: PrepararCuenta,
      inject: [HASHEADOR],
      useFactory: (hasheador: Hasheador) => new PrepararCuenta(hasheador),
    },
  ],
  exports: [PrepararCuenta],
})
export class IdentidadModule {}
