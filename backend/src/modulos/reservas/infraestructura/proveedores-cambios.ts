import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { SEDE_VENDIBLE, type SedeVendible } from '../../empresas';
import { HABITACIONES_VENDIBLES, type HabitacionesVendibles } from '../../habitaciones';
import { CambiarEstadia } from '../aplicacion/cambiar-estadia';
import { PrecioDeLasNoches } from '../aplicacion/precio-del-cambio';
import {
  REPOSITORIO_CAMBIOS,
  type RepositorioCambios,
} from '../aplicacion/puertos/cambio-de-estadia';
import {
  PRECIOS_DE_ESTADIA,
  type PreciosDeEstadia,
} from '../aplicacion/puertos/precios-de-estadia';
import { NombrarReservas } from '../aplicacion/vista-reserva';
import { RepositorioCambiosPg } from './repositorio-cambios-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de mover una reserva o cambiarle las fechas (#85). */
export const PROVEEDORES_CAMBIOS: Provider[] = [
  {
    provide: REPOSITORIO_CAMBIOS,
    inject: [EJECUTOR_EMPRESA, HABITACIONES_VENDIBLES, SEDE_VENDIBLE],
    useFactory: (
      ejecutor: EjecutorEmpresa | null,
      habitaciones: HabitacionesVendibles,
      sede: SedeVendible,
    ): RepositorioCambios =>
      ejecutor
        ? new RepositorioCambiosPg(ejecutor, habitaciones, sede)
        : { leer: sinBase, cambiar: sinBase },
  },
  {
    provide: CambiarEstadia,
    inject: [REPOSITORIO_CAMBIOS, PRECIOS_DE_ESTADIA, NombrarReservas, RELOJ],
    useFactory: (
      cambios: RepositorioCambios,
      precios: PreciosDeEstadia,
      nombrar: NombrarReservas,
      reloj: Reloj,
    ) => new CambiarEstadia(cambios, new PrecioDeLasNoches(precios), nombrar, reloj),
  },
];
