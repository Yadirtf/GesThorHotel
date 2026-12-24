import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { HABITACIONES_VENDIBLES, type HabitacionesVendibles } from '../../habitaciones';
import { NOMBRES_HUESPEDES, type NombresHuespedes } from '../../huespedes';
import { DeshacerLlegada } from '../aplicacion/deshacer-llegada';
import { PrepararLlegada } from '../aplicacion/preparar-llegada';
import { REPOSITORIO_LLEGADAS, type RepositorioLlegadas } from '../aplicacion/puertos/llegadas';
import { RegistrarLlegada } from '../aplicacion/registrar-llegada';
import { NombrarReservas } from '../aplicacion/vista-reserva';
import { RepositorioLlegadasPg } from './repositorio-llegadas-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición del check-in (#98). */
export const PROVEEDORES_LLEGADAS: Provider[] = [
  {
    provide: REPOSITORIO_LLEGADAS,
    inject: [EJECUTOR_EMPRESA, HABITACIONES_VENDIBLES],
    useFactory: (
      ejecutor: EjecutorEmpresa | null,
      habitaciones: HabitacionesVendibles,
    ): RepositorioLlegadas =>
      ejecutor
        ? new RepositorioLlegadasPg(ejecutor, habitaciones)
        : { leer: sinBase, cambiar: sinBase },
  },
  {
    provide: PrepararLlegada,
    inject: [REPOSITORIO_LLEGADAS, NombrarReservas, RELOJ],
    useFactory: (llegadas: RepositorioLlegadas, nombrar: NombrarReservas, reloj: Reloj) =>
      new PrepararLlegada(llegadas, nombrar, reloj),
  },
  {
    provide: RegistrarLlegada,
    inject: [REPOSITORIO_LLEGADAS, NOMBRES_HUESPEDES, NombrarReservas, RELOJ],
    useFactory: (
      llegadas: RepositorioLlegadas,
      huespedes: NombresHuespedes,
      nombrar: NombrarReservas,
      reloj: Reloj,
    ) => new RegistrarLlegada(llegadas, huespedes, nombrar, reloj),
  },
  {
    provide: DeshacerLlegada,
    inject: [REPOSITORIO_LLEGADAS, NombrarReservas, RELOJ],
    useFactory: (llegadas: RepositorioLlegadas, nombrar: NombrarReservas, reloj: Reloj) =>
      new DeshacerLlegada(llegadas, nombrar, reloj),
  },
];
