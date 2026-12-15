import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_IDENTIDAD,
  EJECUTOR_SESION,
  type EjecutorIdentidad,
} from '../../compartido/infraestructura/base-datos/ejecutor-identidad';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../compartido/infraestructura/configuracion/configuracion';
import { AutenticarAcceso } from './aplicacion/autenticar-acceso';
import { CerrarSesion } from './aplicacion/cerrar-sesion';
import { IniciarSesion } from './aplicacion/iniciar-sesion';
import { PrepararCuenta } from './aplicacion/preparar-cuenta';
import { FIRMADOR_TOKENS, type FirmadorTokens } from './aplicacion/puertos/firmador';
import { HASHEADOR, type Hasheador } from './aplicacion/puertos/hasheador';
import { REPOSITORIO_PERFIL } from './aplicacion/puertos/perfil';
import { REPOSITORIO_SESIONES, type RepositorioSesiones } from './aplicacion/puertos/sesiones';
import { RenovarSesion } from './aplicacion/renovar-sesion';
import {
  componerSesiones,
  type EjecutoresIdentidad,
  type RepositoriosIdentidad,
} from './infraestructura/componer-sesiones';
import { HasheadorArgon2 } from './infraestructura/hasheador-argon2';
import { SecretosNode } from './infraestructura/secretos-node';
import { AutenticacionGuard } from './presentacion/autenticacion.guard';
import { ORIGENES_APP } from './presentacion/origen-confiable.guard';
import { SesionController } from './presentacion/sesion.controller';

const secretos = new SecretosNode();
const REPOSITORIOS_IDENTIDAD = Symbol('RepositoriosIdentidad');
const EJECUTORES = Symbol('EjecutoresIdentidad');

/** Composición del módulo de identidad (ADR-0012): cuentas del registro (#58) y sesiones (#59). */
@Module({
  controllers: [SesionController],
  providers: [
    { provide: HASHEADOR, useClass: HasheadorArgon2 },
    {
      provide: PrepararCuenta,
      inject: [HASHEADOR],
      useFactory: (hasheador: Hasheador) => new PrepararCuenta(hasheador),
    },
    {
      provide: EJECUTORES,
      inject: [EJECUTOR_SESION, EJECUTOR_IDENTIDAD],
      useFactory: (
        sesion: EjecutorIdentidad | null,
        app: EjecutorIdentidad | null,
      ): EjecutoresIdentidad => ({ sesion, app }),
    },
    {
      provide: FIRMADOR_TOKENS,
      inject: [CONFIGURACION, RELOJ, EJECUTORES],
      useFactory: (configuracion: Configuracion, reloj: Reloj, ejecutores: EjecutoresIdentidad) =>
        componerSesiones.firmador(configuracion.llavesSesion, reloj, ejecutores),
    },
    {
      provide: REPOSITORIOS_IDENTIDAD,
      inject: [EJECUTORES],
      useFactory: (ejecutores: EjecutoresIdentidad) => componerSesiones.repositorios(ejecutores),
    },
    {
      provide: REPOSITORIO_SESIONES,
      inject: [REPOSITORIOS_IDENTIDAD],
      useFactory: (r: RepositoriosIdentidad) => r.sesiones,
    },
    {
      provide: REPOSITORIO_PERFIL,
      inject: [REPOSITORIOS_IDENTIDAD],
      useFactory: (r: RepositoriosIdentidad) => r.perfil,
    },
    {
      provide: IniciarSesion,
      inject: [REPOSITORIOS_IDENTIDAD, HASHEADOR, FIRMADOR_TOKENS, RELOJ],
      useFactory: (
        r: RepositoriosIdentidad,
        hasheador: Hasheador,
        firmador: FirmadorTokens | null,
        reloj: Reloj,
      ) => new IniciarSesion({ ...r, hasheador, firmador, secretos, reloj }),
    },
    {
      provide: RenovarSesion,
      inject: [REPOSITORIO_SESIONES, FIRMADOR_TOKENS],
      useFactory: (sesiones: RepositorioSesiones, firmador: FirmadorTokens | null) =>
        new RenovarSesion(sesiones, firmador, secretos),
    },
    {
      provide: CerrarSesion,
      inject: [REPOSITORIO_SESIONES],
      useFactory: (sesiones: RepositorioSesiones) => new CerrarSesion(sesiones),
    },
    {
      provide: AutenticarAcceso,
      inject: [FIRMADOR_TOKENS, REPOSITORIO_SESIONES],
      useFactory: (firmador: FirmadorTokens | null, sesiones: RepositorioSesiones) =>
        new AutenticarAcceso(firmador, sesiones),
    },
    {
      provide: ORIGENES_APP,
      inject: [CONFIGURACION],
      useFactory: (configuracion: Configuracion) => configuracion.origenesCors,
    },
    { provide: APP_GUARD, useClass: AutenticacionGuard },
  ],
  exports: [PrepararCuenta],
})
export class IdentidadModule {}
