import { Logger, Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../compartido/infraestructura/configuracion/configuracion';
import { DATOS_LEGALES_EMPRESA, type DatosLegalesEmpresa, EmpresasModule } from '../empresas';
import { COMPANIAS_BREVES, CompaniasModule, type CompaniasBreves } from '../companias';
import { AsociarCompania } from './aplicacion/asociar-compania';
import { BuscarHuespedes } from './aplicacion/buscar-huespedes';
import { BuscarPorNombre } from './aplicacion/buscar-por-nombre';
import { CambiarAutorizacion } from './aplicacion/cambiar-autorizacion';
import { EditarHuesped } from './aplicacion/editar-huesped';
import { FichaHuesped } from './aplicacion/ficha-huesped';
import { GestionarContacto } from './aplicacion/gestionar-contacto';
import type { LeerCompania } from './aplicacion/puertos/compania-del-huesped';
import { REPOSITORIO_HUESPEDES, type RepositorioHuespedes } from './aplicacion/puertos/huespedes';
import {
  PROTECTOR_DOCUMENTOS,
  type ProtectorDocumentos,
} from './aplicacion/puertos/protector-documentos';
import { RegistrarHuesped } from './aplicacion/registrar-huesped';
import { RevelarDocumento } from './aplicacion/revelar-documento';
import { PROVEEDOR_PERMISOS_DE_FIRMA } from './infraestructura/permisos-de-firma-pg';
import { PERMISOS_DE_FIRMA } from './aplicacion/puertos/permiso-de-firma';
import { PROVEEDOR_NOMBRES } from './infraestructura/nombres-huespedes-pg';
import { NOMBRES_HUESPEDES } from './aplicacion/puertos/nombres-huespedes';
import { ProtectorDocumentosNode } from './infraestructura/protector-documentos-node';
import { RepositorioHuespedesPg } from './infraestructura/repositorio-huespedes-pg';
import { BusquedasNombreController } from './presentacion/busquedas-nombre.controller';
import { CompaniaHuespedController } from './presentacion/compania-huesped.controller';
import { DatosPersonalesController } from './presentacion/datos-personales.controller';
import { HuespedesController } from './presentacion/huespedes.controller';

/** Aquí nunca llega quien da soporte, el único para quien una empresa va sin NIT (ADR-0044). */
const leerCompania =
  (companias: CompaniasBreves): LeerCompania =>
  async (contexto, companiaId) => {
    const compania = await companias.leer(contexto, companiaId);
    return compania?.nit ? { ...compania, nit: compania.nit } : null;
  };

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de los huéspedes de la empresa (#72, ADR-0015): perfil, documento cifrado y autorización de datos. */
@Module({
  imports: [EmpresasModule, CompaniasModule],
  controllers: [
    HuespedesController,
    BusquedasNombreController,
    CompaniaHuespedController,
    DatosPersonalesController,
  ],
  providers: [
    PROVEEDOR_NOMBRES,
    PROVEEDOR_PERMISOS_DE_FIRMA,
    {
      provide: REPOSITORIO_HUESPEDES,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioHuespedes =>
        ejecutor
          ? new RepositorioHuespedesPg(ejecutor)
          : {
              responsable: sinBase,
              leer: sinBase,
              buscar: sinBase,
              buscarPorNombre: sinBase,
              cambiar: sinBase,
            },
    },
    {
      provide: PROTECTOR_DOCUMENTOS,
      inject: [CONFIGURACION],
      useFactory: ({ llavesDatosHuespedes }: Configuracion): ProtectorDocumentos | null => {
        if (llavesDatosHuespedes.length > 0)
          return new ProtectorDocumentosNode(llavesDatosHuespedes);
        new Logger('Huespedes').error(
          'Falta CLAVE_DATOS_HUESPEDES: no se guardan ni se buscan documentos (503) hasta configurarla',
        );
        return null;
      },
    },
    {
      provide: GestionarContacto,
      inject: [REPOSITORIO_HUESPEDES, DATOS_LEGALES_EMPRESA, RELOJ, CONFIGURACION],
      useFactory: (
        huespedes: RepositorioHuespedes,
        empresa: DatosLegalesEmpresa,
        reloj: Reloj,
        { huespedesAbiertos }: Configuracion,
      ) => new GestionarContacto(huespedes, (c) => empresa.leer(c), reloj, huespedesAbiertos),
    },
    ...[RegistrarHuesped, CambiarAutorizacion].map((Caso) => ({
      provide: Caso,
      inject: [REPOSITORIO_HUESPEDES, PROTECTOR_DOCUMENTOS, RELOJ, CONFIGURACION],
      useFactory: (
        huespedes: RepositorioHuespedes,
        protector: ProtectorDocumentos | null,
        reloj: Reloj,
        { huespedesAbiertos }: Configuracion,
      ) => new Caso(huespedes, protector, reloj, huespedesAbiertos),
    })),
    ...[BuscarHuespedes, BuscarPorNombre, EditarHuesped, RevelarDocumento].map((Caso) => ({
      provide: Caso,
      inject: [REPOSITORIO_HUESPEDES, PROTECTOR_DOCUMENTOS, RELOJ],
      useFactory: (
        huespedes: RepositorioHuespedes,
        protector: ProtectorDocumentos | null,
        reloj: Reloj,
      ) => new Caso(huespedes, protector, reloj),
    })),
    {
      provide: AsociarCompania,
      inject: [REPOSITORIO_HUESPEDES, PROTECTOR_DOCUMENTOS, RELOJ, COMPANIAS_BREVES],
      useFactory: (
        huespedes: RepositorioHuespedes,
        protector: ProtectorDocumentos | null,
        reloj: Reloj,
        companias: CompaniasBreves,
      ) => new AsociarCompania(huespedes, protector, reloj, leerCompania(companias)),
    },
    {
      provide: FichaHuesped,
      inject: [COMPANIAS_BREVES],
      useFactory: (companias: CompaniasBreves) => new FichaHuesped(leerCompania(companias)),
    },
  ],
  exports: [NOMBRES_HUESPEDES, PERMISOS_DE_FIRMA],
})
export class HuespedesModule {}
