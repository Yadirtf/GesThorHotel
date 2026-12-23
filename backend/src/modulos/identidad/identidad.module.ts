import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  VERIFICADOR_HUMANO,
  type VerificadorHumano,
} from '../../compartido/aplicacion/puertos/verificador-humano';
import {
  VERIFICADOR_OPERADOR,
  type VerificadorOperador,
} from '../../compartido/aplicacion/puertos/verificador-operador';
import {
  EJECUTOR_IDENTIDAD,
  EJECUTOR_SESION,
  type EjecutorIdentidad,
} from '../../compartido/infraestructura/base-datos/ejecutor-identidad';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../compartido/infraestructura/configuracion/configuracion';
import { AbrirDesafio, type DependenciasSegundoFactor } from './aplicacion/abrir-desafio';
import {
  SEGUNDO_FACTOR,
  proveedoresSegundoFactor,
} from './infraestructura/proveedores-segundo-factor';
import { proveedoresSesion } from './infraestructura/proveedores-sesion';
import { proveedoresGestionSegundoFactor } from './infraestructura/proveedores-gestion-segundo-factor';
import { AceptarInvitacion } from './aplicacion/aceptar-invitacion';
import { AutenticarAcceso } from './aplicacion/autenticar-acceso';
import { IniciarSesion } from './aplicacion/iniciar-sesion';
import { PrepararCuenta } from './aplicacion/preparar-cuenta';
import { DIRECTORIO_CUENTAS, type DirectorioCuentas } from './aplicacion/puertos/directorio';
import { FIRMADOR_TOKENS, type FirmadorTokens } from './aplicacion/puertos/firmador';
import { HASHEADOR, type Hasheador } from './aplicacion/puertos/hasheador';
import { REPOSITORIO_PERFIL } from './aplicacion/puertos/perfil';
import { REPOSITORIO_SESIONES } from './aplicacion/puertos/sesiones';
import { PurgarAcceso } from './aplicacion/purgar-acceso';
import { VerificarCredencial } from './aplicacion/verificar-credencial';
import {
  componerSesiones,
  type EjecutoresIdentidad,
  type RepositoriosIdentidad,
} from './infraestructura/componer-sesiones';
import { Semaforo } from '../../compartido/infraestructura/concurrencia/semaforo';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { DirectorioCuentasPg } from './infraestructura/directorio-cuentas-pg';
import { HasheadorArgon2, LIMITES_ARGON2 } from './infraestructura/hasheador-argon2';
import { LOTE_PURGA, PurgaPeriodica } from './infraestructura/purga-periodica';
import { OperadoresPg } from './infraestructura/operadores-pg';
import { SecretosNode } from './infraestructura/secretos-node';
import { AutenticacionGuard } from './presentacion/autenticacion.guard';
import { ORIGENES_APP } from './presentacion/origen-confiable.guard';
import { DispositivosController } from './presentacion/dispositivos.controller';
import { InvitacionController } from './presentacion/invitacion.controller';
import { GestionSegundoFactorController } from './presentacion/gestion-segundo-factor.controller';
import { RestablecerSegundoFactorController } from './presentacion/restablecer-segundo-factor.controller';
import { MiPinController } from './presentacion/mi-pin.controller';
import { SegundoFactorController } from './presentacion/segundo-factor.controller';
import { SesionPinController } from './presentacion/sesion-pin.controller';
import { SesionController } from './presentacion/sesion.controller';

const secretos = new SecretosNode();
const REPOSITORIOS_IDENTIDAD = Symbol('RepositoriosIdentidad');
const EJECUTORES = Symbol('EjecutoresIdentidad');

/** Composición del módulo de identidad (ADR-0012): cuentas del registro (#58) y sesiones (#59). */
@Module({
  controllers: [
    SesionController,
    SegundoFactorController,
    GestionSegundoFactorController,
    RestablecerSegundoFactorController,
    InvitacionController,
    DispositivosController,
    SesionPinController,
    MiPinController,
  ],
  providers: [
    // Una instancia por proceso: su semáforo limita los cálculos de Argon2 de toda la API (#153).
    { provide: HASHEADOR, useFactory: () => new HasheadorArgon2(new Semaforo(LIMITES_ARGON2)) },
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
    ...proveedoresSegundoFactor(REPOSITORIOS_IDENTIDAD, secretos),
    ...proveedoresGestionSegundoFactor(REPOSITORIOS_IDENTIDAD),
    ...proveedoresSesion(REPOSITORIOS_IDENTIDAD, secretos),
    {
      provide: IniciarSesion,
      inject: [
        REPOSITORIOS_IDENTIDAD,
        HASHEADOR,
        FIRMADOR_TOKENS,
        RELOJ,
        VERIFICADOR_HUMANO,
        SEGUNDO_FACTOR,
      ],
      useFactory: (
        r: RepositoriosIdentidad,
        hasheador: Hasheador,
        firmador: FirmadorTokens | null,
        reloj: Reloj,
        verificador: VerificadorHumano | null,
        segundoFactor: DependenciasSegundoFactor,
      ) =>
        new IniciarSesion({
          ...r,
          hasheador,
          firmador,
          secretos,
          reloj,
          verificador,
          desafios: new AbrirDesafio(segundoFactor),
        }),
    },
    {
      provide: AceptarInvitacion,
      inject: [REPOSITORIOS_IDENTIDAD, HASHEADOR, RELOJ, VERIFICADOR_HUMANO],
      useFactory: (
        r: RepositoriosIdentidad,
        hasheador: Hasheador,
        reloj: Reloj,
        verificador: VerificadorHumano | null,
      ) =>
        new AceptarInvitacion(
          r.invitaciones,
          hasheador,
          new VerificarCredencial({ ...r, hasheador, reloj, verificador }),
          randomUUID,
        ),
    },
    {
      provide: PurgaPeriodica,
      inject: [EJECUTORES, RELOJ],
      useFactory: (ejecutores: EjecutoresIdentidad, reloj: Reloj) => {
        const purga = componerSesiones.purga(ejecutores);
        return new PurgaPeriodica(purga && new PurgarAcceso(purga, reloj, LOTE_PURGA));
      },
    },
    {
      provide: ORIGENES_APP,
      inject: [CONFIGURACION],
      useFactory: (configuracion: Configuracion) => configuracion.origenesCors,
    },
    {
      provide: DIRECTORIO_CUENTAS,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): DirectorioCuentas => ({
        delEquipo: (contexto) =>
          ejecutor
            ? new DirectorioCuentasPg(ejecutor).delEquipo(contexto)
            : Promise.reject(new Error('Sin base de datos configurada')),
      }),
    },
    {
      provide: VERIFICADOR_OPERADOR,
      inject: [EJECUTOR_IDENTIDAD],
      useFactory: (ejecutor: EjecutorIdentidad | null): VerificadorOperador =>
        ejecutor ? new OperadoresPg(ejecutor) : { esOperador: () => Promise.resolve(false) },
    },
    { provide: APP_GUARD, useClass: AutenticacionGuard },
  ],
  exports: [AutenticarAcceso, PrepararCuenta, DIRECTORIO_CUENTAS, VERIFICADOR_OPERADOR],
})
export class IdentidadModule {}
