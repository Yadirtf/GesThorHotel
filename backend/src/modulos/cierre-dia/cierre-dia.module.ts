import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { DIRECTORIO_EMPRESA, type DirectorioEmpresa, EmpresasModule } from '../empresas';
import { CUENTAS_PARA_EL_CIERRE, type CuentasParaElCierre, FoliosModule } from '../folios';
import {
  HABITACIONES_VENDIBLES,
  type HabitacionesVendibles,
  HabitacionesModule,
} from '../habitaciones';
import {
  PENDIENTES_DEL_DIA,
  type PendientesDelDia,
  RESERVAS_NOMBRADAS,
  type ReservasNombradas,
  ReservasModule,
} from '../reservas';
import { CerrarDia } from './aplicacion/cerrar-dia';
import { ConsultarCierre } from './aplicacion/consultar-cierre';
import { DIAS_CERRADOS } from './aplicacion/puertos/dias-cerrados';
import { REPOSITORIO_CIERRES, type RepositorioCierres } from './aplicacion/puertos/cierres';
import { NOMBRES_DEL_CIERRE, type NombresDelCierre } from './aplicacion/puertos/nombres';
import { PROVEEDOR_DIAS_CERRADOS } from './infraestructura/dias-cerrados-pg';
import { RepositorioCierresPg } from './infraestructura/repositorio-cierres-pg';
import { CierreDiaController } from './presentacion/cierre-dia.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición del cierre del día (#109, ADR-0042). */
@Module({
  imports: [EmpresasModule, HabitacionesModule, ReservasModule, FoliosModule],
  controllers: [CierreDiaController],
  providers: [
    PROVEEDOR_DIAS_CERRADOS,
    {
      provide: REPOSITORIO_CIERRES,
      inject: [
        ...[EJECUTOR_EMPRESA, PENDIENTES_DEL_DIA],
        ...[CUENTAS_PARA_EL_CIERRE, HABITACIONES_VENDIBLES],
      ],
      useFactory: (
        ejecutor: EjecutorEmpresa | null,
        reservas: PendientesDelDia,
        cuentas: CuentasParaElCierre,
        habitaciones: HabitacionesVendibles,
      ): RepositorioCierres =>
        ejecutor
          ? new RepositorioCierresPg(ejecutor, reservas, cuentas, habitaciones)
          : { leer: sinBase, cambiar: sinBase },
    },
    {
      provide: NOMBRES_DEL_CIERRE,
      inject: [RESERVAS_NOMBRADAS, DIRECTORIO_EMPRESA],
      useFactory: (reservas: ReservasNombradas, equipo: DirectorioEmpresa): NombresDelCierre => ({
        reservas: (contexto, ids) => reservas.leer(contexto, ids),
        personas: async (contexto) => {
          const { personas } = await equipo.leer(contexto, []);
          return new Map(personas.map(({ cuentaId, nombre }) => [cuentaId, nombre]));
        },
      }),
    },
    {
      provide: ConsultarCierre,
      inject: [REPOSITORIO_CIERRES, NOMBRES_DEL_CIERRE, RELOJ],
      useFactory: (cierres: RepositorioCierres, nombres: NombresDelCierre, reloj: Reloj) =>
        new ConsultarCierre(cierres, nombres, reloj),
    },
    {
      provide: CerrarDia,
      inject: [REPOSITORIO_CIERRES, RELOJ],
      useFactory: (cierres: RepositorioCierres, reloj: Reloj) => new CerrarDia(cierres, reloj),
    },
  ],
  exports: [DIAS_CERRADOS],
})
export class CierreDiaModule {}
