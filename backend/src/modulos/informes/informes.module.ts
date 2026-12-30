import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import { CierreDiaModule, DIAS_CERRADOS } from '../cierre-dia';
import { HABITACIONES_ACTIVAS, HabitacionesModule } from '../habitaciones';
import { NOCHES_VENDIDAS, ReservasModule } from '../reservas';
import { ConsultarOcupacion } from './aplicacion/consultar-ocupacion';
import {
  LECTURAS_OCUPACION,
  type LecturasOcupacion,
} from './aplicacion/puertos/lecturas-ocupacion';
import { reunirLecturas } from './infraestructura/reunir-lecturas';
import { InformeOcupacionController } from './presentacion/informe-ocupacion.controller';

/** Composición de los informes (#110, ADR-0043). Cada dato lo da su dueño; aquí no hay tablas ni SQL. */
@Module({
  imports: [ReservasModule, CierreDiaModule, HabitacionesModule],
  controllers: [InformeOcupacionController],
  providers: [
    {
      provide: LECTURAS_OCUPACION,
      inject: [NOCHES_VENDIDAS, DIAS_CERRADOS, HABITACIONES_ACTIVAS],
      useFactory: reunirLecturas,
    },
    {
      provide: ConsultarOcupacion,
      inject: [LECTURAS_OCUPACION, RELOJ],
      useFactory: (lecturas: LecturasOcupacion, reloj: Reloj) =>
        new ConsultarOcupacion(lecturas, reloj),
    },
  ],
})
export class InformesModule {}
