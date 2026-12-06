import { Global, Module } from '@nestjs/common';
import { RELOJ } from '../../aplicacion/puertos/reloj';
import { RelojSistema } from './reloj-sistema';

/** Reloj único para toda la aplicación; las pruebas lo reemplazan con overrideProvider(RELOJ). */
@Global()
@Module({
  providers: [{ provide: RELOJ, useClass: RelojSistema }],
  exports: [RELOJ],
})
export class RelojModule {}
