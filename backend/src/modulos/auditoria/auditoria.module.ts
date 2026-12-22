import { CATALOGO_VIGENTE } from '@gesthor/catalogo';
import { Module } from '@nestjs/common';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { DIRECTORIO_EMPRESA, type DirectorioEmpresa, EmpresasModule } from '../empresas';
import { HabitacionesModule, NOMBRES_INVENTARIO, type NombresInventario } from '../habitaciones';
import { ConsultarActividad } from './aplicacion/consultar-actividad';
import {
  REGISTRO_ACTIVIDAD,
  type RegistroActividad,
} from './aplicacion/puertos/registro-actividad';
import { RegistroActividadPg } from './infraestructura/registro-actividad-pg';
import { AuditoriaController } from './presentacion/auditoria.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición del registro de actividad (#67, ADR-0016). Solo lee: escribir es cosa de la base. */
@Module({
  imports: [EmpresasModule, HabitacionesModule],
  controllers: [AuditoriaController],
  providers: [
    {
      provide: REGISTRO_ACTIVIDAD,
      inject: [EJECUTOR_EMPRESA],
      useFactory: (ejecutor: EjecutorEmpresa | null): RegistroActividad =>
        ejecutor ? new RegistroActividadPg(ejecutor) : { leer: sinBase },
    },
    {
      provide: ConsultarActividad,
      inject: [REGISTRO_ACTIVIDAD, DIRECTORIO_EMPRESA, NOMBRES_INVENTARIO],
      useFactory: (
        registro: RegistroActividad,
        empresa: DirectorioEmpresa,
        inventario: NombresInventario,
      ) =>
        new ConsultarActividad(
          registro,
          empresa,
          inventario,
          (codigo) => CATALOGO_VIGENTE.modulos.find((m) => m.codigo === codigo)?.nombre ?? null,
        ),
    },
  ],
})
export class AuditoriaModule {}
