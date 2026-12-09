import { Global, Module } from '@nestjs/common';
import { RegistroManejadores } from './registro-manejadores';
import { ServicioColas } from './servicio-colas';

/** Outbox, despachador y consumidor de eventos (ADR-0009). Los módulos registran sus manejadores. */
@Global()
@Module({
  providers: [RegistroManejadores, ServicioColas],
  exports: [RegistroManejadores],
})
export class EventosModule {}
