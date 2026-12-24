import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { COMPANIAS_BREVES, type CompaniasBreves } from '../../companias';
import { SEDE_VENDIBLE, type SedeVendible } from '../../empresas';
import { HABITACIONES_VENDIBLES, type HabitacionesVendibles } from '../../habitaciones';
import { NOMBRES_HUESPEDES, type NombresHuespedes } from '../../huespedes';
import { CotizarEstadias } from '../../tarifas';
import { ApartarHabitaciones } from '../aplicacion/apartar-habitaciones';
import { CambiarApartadas } from '../aplicacion/cambiar-apartadas';
import { REPOSITORIO_BLOQUEOS, type RepositorioBloqueos } from '../aplicacion/puertos/bloqueos';
import { REPOSITORIO_ESTADIAS, type RepositorioEstadias } from '../aplicacion/puertos/estadias';
import { REPOSITORIO_GRUPOS, type RepositorioGrupos } from '../aplicacion/puertos/grupos';
import { QuienResponde } from '../aplicacion/quien-responde';
import { RepositorioBloqueosPg } from './repositorio-bloqueos-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de las habitaciones apartadas para un grupo (#93). */
export const PROVEEDORES_BLOQUEOS: Provider[] = [
  {
    provide: REPOSITORIO_BLOQUEOS,
    inject: [EJECUTOR_EMPRESA, HABITACIONES_VENDIBLES, SEDE_VENDIBLE],
    useFactory: (
      ejecutor: EjecutorEmpresa | null,
      habitaciones: HabitacionesVendibles,
      sede: SedeVendible,
    ): RepositorioBloqueos =>
      ejecutor
        ? new RepositorioBloqueosPg(ejecutor, habitaciones, sede)
        : { vivosDe: sinBase, responsableDe: sinBase, cambiar: sinBase },
  },
  {
    provide: QuienResponde,
    inject: [NOMBRES_HUESPEDES, COMPANIAS_BREVES],
    useFactory: (huespedes: NombresHuespedes, companias: CompaniasBreves) =>
      new QuienResponde(huespedes, (ctx, id) => companias.leer(ctx, id)),
  },
  {
    provide: ApartarHabitaciones,
    inject: [
      REPOSITORIO_BLOQUEOS,
      REPOSITORIO_GRUPOS,
      REPOSITORIO_ESTADIAS,
      CotizarEstadias,
      QuienResponde,
      RELOJ,
    ],
    useFactory: (
      bloqueos: RepositorioBloqueos,
      grupos: RepositorioGrupos,
      estadias: RepositorioEstadias,
      precios: CotizarEstadias,
      responde: QuienResponde,
      reloj: Reloj,
    ) => new ApartarHabitaciones(bloqueos, grupos, estadias, precios, responde, reloj),
  },
  {
    provide: CambiarApartadas,
    inject: [REPOSITORIO_BLOQUEOS, QuienResponde, RELOJ],
    useFactory: (bloqueos: RepositorioBloqueos, responde: QuienResponde, reloj: Reloj) =>
      new CambiarApartadas(bloqueos, responde, reloj),
  },
];
