import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import {
  VERIFICADOR_HUMANO,
  type VerificadorHumano,
} from '../../compartido/aplicacion/puertos/verificador-humano';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  EJECUTOR_IDENTIDAD,
  type EjecutorIdentidad,
} from '../../compartido/infraestructura/base-datos/ejecutor-identidad';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../compartido/infraestructura/configuracion/configuracion';
import {
  DIRECTORIO_CUENTAS,
  type DirectorioCuentas,
  IdentidadModule,
  PrepararCuenta,
} from '../identidad';
import { ConsultarDerechos, SuscripcionesModule } from '../suscripciones';
import { CambiarEquipo } from './aplicacion/cambiar-equipo';
import { ConsultarAccesoASede } from './aplicacion/consultar-acceso-a-sede';
import { ConsultarEquipo } from './aplicacion/consultar-equipo';
import { ConsultarMiAcceso } from './aplicacion/consultar-mi-acceso';
import { GestionarInvitaciones } from './aplicacion/gestionar-invitaciones';
import {
  REPOSITORIO_INVITACIONES,
  type RepositorioInvitaciones,
} from './aplicacion/puertos/invitaciones';
import { MODULOS_DE_SEDE, type ModulosDeSede } from './aplicacion/puertos/modulos-de-sede';
import { REPOSITORIO_ACCESOS, type RepositorioAccesos } from './aplicacion/puertos/accesos';
import { REPOSITORIO_EQUIPO, type RepositorioEquipo } from './aplicacion/puertos/equipo';
import { PurgarInvitaciones } from './aplicacion/purgar-invitaciones';
import { RegistrarEmpresa } from './aplicacion/registrar-empresa';
import { ResolverAcceso } from './aplicacion/resolver-acceso';
import { AccesosPg } from './infraestructura/accesos-pg';
import { InvitacionesPg } from './infraestructura/invitaciones-pg';
import { PurgaInvitacionesPg } from './infraestructura/purga-invitaciones-pg';
import {
  LOTE_PURGA_INVITACIONES,
  PurgaInvitacionesPeriodica,
} from './infraestructura/purga-invitaciones-periodica';
import { tokensInvitacion } from './infraestructura/tokens-invitacion';
import { RepositorioEquipoPg } from './infraestructura/repositorio-equipo-pg';
import { RepositorioRegistroPg } from './infraestructura/repositorio-registro-pg';
import { AutorizacionGuard } from './presentacion/autorizacion.guard';
import { EquipoController } from './presentacion/equipo.controller';
import { InvitacionesController } from './presentacion/invitaciones.controller';
import { MiAccesoController } from './presentacion/mi-acceso.controller';
import { REGISTRAR_EMPRESA, RegistroController } from './presentacion/registro.controller';
import { SedesController } from './presentacion/sedes.controller';
import { DATOS_LEGALES_EMPRESA } from './aplicacion/puertos/datos-legales-empresa';
import { DIRECTORIO_EMPRESA } from './aplicacion/puertos/directorio-empresa';
import { PROVEEDOR_DIRECTORIO } from './infraestructura/directorio-empresa-pg';
import { PROVEEDORES_DATOS_LEGALES } from './infraestructura/proveedores-datos-legales';
import { PROVEEDORES_SEDES } from './infraestructura/proveedores-sedes';
import { BUSCADOR_HOTELES } from './aplicacion/puertos/hotel-para-operador';
import { LISTA_HOTELES } from './aplicacion/puertos/lista-hoteles';
import { PROVEEDOR_BUSCADOR_HOTELES } from './infraestructura/buscador-hoteles-pg';
import { PROVEEDOR_LISTA_HOTELES } from './infraestructura/lista-hoteles-pg';
import { PERSONAL_DE_SEDE } from './aplicacion/puertos/personal-de-sede';
import { PROVEEDOR_PERSONAL_DE_SEDE } from './infraestructura/personal-de-sede-pg';
import { SEDE_VENDIBLE } from './aplicacion/puertos/sede-vendible';
import { PROVEEDOR_SEDE_VENDIBLE } from './infraestructura/sede-vendible-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/**
 * Composición del módulo de empresas: empresas, sedes, miembros y roles por sede (#58, #61, #63). Registra la
 * guarda global de autorización (ADR-0013), que corre después de la de autenticación (IdentidadModule va
 * antes en AppModule y una prueba lo comprueba).
 */
@Module({
  imports: [IdentidadModule, SuscripcionesModule],
  controllers: [
    RegistroController,
    EquipoController,
    InvitacionesController,
    MiAccesoController,
    SedesController,
  ],
  providers: [
    {
      provide: REGISTRAR_EMPRESA,
      inject: [CONFIGURACION, EJECUTOR_EMPRESA, PrepararCuenta, VERIFICADOR_HUMANO],
      useFactory: (
        configuracion: Configuracion,
        ejecutor: EjecutorEmpresa | null,
        prepararCuenta: PrepararCuenta,
        verificador: VerificadorHumano | null,
      ): RegistrarEmpresa | null =>
        configuracion.registroAbierto && ejecutor !== null
          ? new RegistrarEmpresa(prepararCuenta, new RepositorioRegistroPg(ejecutor), verificador)
          : null,
    },
    {
      provide: REPOSITORIO_ACCESOS,
      inject: [EJECUTOR_IDENTIDAD],
      useFactory: (ejecutor: EjecutorIdentidad | null): RepositorioAccesos =>
        ejecutor ? new AccesosPg(ejecutor) : { leer: () => Promise.resolve(null) },
    },
    {
      provide: REPOSITORIO_EQUIPO,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioEquipo =>
        ejecutor ? new RepositorioEquipoPg(ejecutor) : { listar: sinBase, cambiar: sinBase },
    },
    {
      provide: ResolverAcceso,
      inject: [REPOSITORIO_ACCESOS],
      useFactory: (accesos: RepositorioAccesos) => new ResolverAcceso(accesos),
    },
    {
      provide: ConsultarAccesoASede,
      inject: [REPOSITORIO_ACCESOS],
      useFactory: (accesos: RepositorioAccesos) => new ConsultarAccesoASede(accesos),
    },
    {
      provide: ConsultarMiAcceso,
      inject: [REPOSITORIO_ACCESOS, MODULOS_DE_SEDE],
      useFactory: (accesos: RepositorioAccesos, modulos: ModulosDeSede) =>
        new ConsultarMiAcceso(accesos, modulos),
    },
    { provide: MODULOS_DE_SEDE, useExisting: ConsultarDerechos },
    {
      provide: ConsultarEquipo,
      inject: [REPOSITORIO_EQUIPO, DIRECTORIO_CUENTAS],
      useFactory: (equipo: RepositorioEquipo, directorio: DirectorioCuentas) =>
        new ConsultarEquipo(equipo, directorio),
    },
    {
      provide: CambiarEquipo,
      inject: [REPOSITORIO_EQUIPO],
      useFactory: (equipo: RepositorioEquipo) => new CambiarEquipo(equipo),
    },
    {
      provide: REPOSITORIO_INVITACIONES,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioInvitaciones =>
        ejecutor ? new InvitacionesPg(ejecutor) : { pendientes: sinBase, gestionar: sinBase },
    },
    {
      provide: GestionarInvitaciones,
      inject: [REPOSITORIO_INVITACIONES],
      useFactory: (invitaciones: RepositorioInvitaciones) =>
        new GestionarInvitaciones(invitaciones, tokensInvitacion, randomUUID),
    },
    {
      provide: PurgaInvitacionesPeriodica,
      inject: [EJECUTOR_IDENTIDAD, RELOJ],
      useFactory: (ejecutor: EjecutorIdentidad | null, reloj: Reloj) =>
        new PurgaInvitacionesPeriodica(
          ejecutor &&
            new PurgarInvitaciones(
              new PurgaInvitacionesPg(ejecutor),
              reloj,
              LOTE_PURGA_INVITACIONES,
            ),
        ),
    },
    ...PROVEEDORES_SEDES,
    ...PROVEEDORES_DATOS_LEGALES,
    PROVEEDOR_DIRECTORIO,
    PROVEEDOR_PERSONAL_DE_SEDE,
    PROVEEDOR_SEDE_VENDIBLE,
    PROVEEDOR_BUSCADOR_HOTELES,
    PROVEEDOR_LISTA_HOTELES,
    { provide: APP_GUARD, useClass: AutorizacionGuard },
  ],
  exports: [
    BUSCADOR_HOTELES,
    LISTA_HOTELES,
    ConsultarAccesoASede,
    DATOS_LEGALES_EMPRESA,
    DIRECTORIO_EMPRESA,
    PERSONAL_DE_SEDE,
    SEDE_VENDIBLE,
  ],
})
export class EmpresasModule {}
