import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EmpresasModule, PERSONAL_DE_SEDE, type PersonalDeSede } from '../empresas';
import {
  ESTADOS_PARA_LIMPIEZA,
  type EstadosParaLimpieza,
  HabitacionesModule,
} from '../habitaciones';
import { OCUPACION_DEL_DIA, type OcupacionDelDia, ReservasModule } from '../reservas';
import { ConsultarMisTareas } from './aplicacion/consultar-mis-tareas';
import { ConsultarReparto } from './aplicacion/consultar-reparto';
import { GuardarReparto } from './aplicacion/guardar-reparto';
import { MarcarTarea } from './aplicacion/marcar-tarea';
import { PERSONAL_DE_LIMPIEZA, type PersonalDeLimpieza } from './aplicacion/puertos/personal';
import { REPOSITORIO_REPARTO, type RepositorioReparto } from './aplicacion/puertos/reparto';
import { RepositorioRepartoPg } from './infraestructura/repositorio-reparto-pg';
import { MisTareasController } from './presentacion/mis-tareas.controller';
import { RepartoController } from './presentacion/reparto.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición del reparto de la limpieza (#89, ADR-0025). */
@Module({
  imports: [EmpresasModule, HabitacionesModule, ReservasModule],
  controllers: [RepartoController, MisTareasController],
  providers: [
    {
      provide: REPOSITORIO_REPARTO,
      inject: [EJECUTOR_EMPRESA, ESTADOS_PARA_LIMPIEZA, OCUPACION_DEL_DIA],
      useFactory: (
        ejecutor: EjecutorEmpresa | null,
        estados: EstadosParaLimpieza,
        ocupacion: OcupacionDelDia,
      ): RepositorioReparto =>
        ejecutor
          ? new RepositorioRepartoPg(ejecutor, estados, ocupacion)
          : { leer: sinBase, cambiar: sinBase, cambiarTarea: sinBase },
    },
    {
      provide: PERSONAL_DE_LIMPIEZA,
      inject: [PERSONAL_DE_SEDE],
      useFactory: (personal: PersonalDeSede): PersonalDeLimpieza => ({
        asignables: async (contexto) =>
          (await personal.conPermiso(contexto, 'limpieza.propias')).map(
            ({ miembroId, nombre, rol }) => ({ miembroId, nombre, camarera: rol === 'camarera' }),
          ),
      }),
    },
    ...[ConsultarReparto, GuardarReparto].map((Caso) => ({
      provide: Caso,
      inject: [REPOSITORIO_REPARTO, PERSONAL_DE_LIMPIEZA, RELOJ],
      useFactory: (reparto: RepositorioReparto, personal: PersonalDeLimpieza, reloj: Reloj) =>
        new Caso(reparto, personal, reloj),
    })),
    ...[ConsultarMisTareas, MarcarTarea].map((Caso) => ({
      provide: Caso,
      inject: [REPOSITORIO_REPARTO, RELOJ],
      useFactory: (reparto: RepositorioReparto, reloj: Reloj) => new Caso(reparto, reloj),
    })),
  ],
})
export class LimpiezaModule {}
