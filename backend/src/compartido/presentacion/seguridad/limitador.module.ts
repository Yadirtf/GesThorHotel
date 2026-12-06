import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

const PETICIONES_POR_MINUTO = 120;

/** Límite global de peticiones por IP. Las rutas sensibles (login, alta) definirán límites propios. */
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: PETICIONES_POR_MINUTO }])],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class LimitadorModule {}
