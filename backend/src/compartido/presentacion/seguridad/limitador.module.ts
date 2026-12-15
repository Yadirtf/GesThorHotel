import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { LimitadorPorRedGuard } from './limitador-por-red.guard';

const PETICIONES_POR_MINUTO = 120;

/** Límite global de peticiones por IP (IPv6: por /64). Las rutas sensibles (login, alta) definirán límites propios. */
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: PETICIONES_POR_MINUTO }])],
  providers: [{ provide: APP_GUARD, useClass: LimitadorPorRedGuard }],
})
export class LimitadorModule {}
