import { randomUUID } from 'node:crypto';
import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  COMPANIAS_BREVES,
  COMPANIAS_CON_CREDITO,
  type CompaniasBreves,
  type CompaniasConCredito,
  CREDITO_DE_COMPANIA,
  type CreditoDeCompania,
  NOMBRES_COMPANIAS,
  type NombresCompanias,
} from '../../companias';
import { DIRECTORIO_EMPRESA, type DirectorioEmpresa } from '../../empresas';
import { NOMBRES_HUESPEDES, type NombresHuespedes } from '../../huespedes';
import { NUMEROS_DE_RESERVA, type NumerosDeReserva } from '../../reservas';
import { ConsultarCartera } from '../aplicacion/consultar-cartera';
import { ConsultarTraslados } from '../aplicacion/consultar-traslados';
import { DeshacerTraslado } from '../aplicacion/deshacer-traslado';
import { LECTOR_CARTERA, type LectorDeCartera } from '../aplicacion/puertos/cartera';
import { REPOSITORIO_FOLIOS, type RepositorioFolios } from '../aplicacion/puertos/folios';
import { TrasladarSaldo } from '../aplicacion/trasladar-saldo';
import { LectorCarteraPg } from './lector-cartera-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Lo que las empresas le deben al hotel (#101, ADR-0033). */
export const PROVEEDORES_CARTERA: readonly Provider[] = [
  {
    provide: LECTOR_CARTERA,
    inject: [EJECUTOR_EMPRESA],
    useFactory: (ejecutor: EjecutorEmpresa | null): LectorDeCartera =>
      ejecutor ? new LectorCarteraPg(ejecutor) : { saldos: sinBase, deCompania: sinBase },
  },
  {
    provide: TrasladarSaldo,
    inject: [REPOSITORIO_FOLIOS, NOMBRES_HUESPEDES, RELOJ],
    useFactory: (folios: RepositorioFolios, huespedes: NombresHuespedes, reloj: Reloj) =>
      new TrasladarSaldo(folios, huespedes, reloj),
  },
  {
    provide: DeshacerTraslado,
    inject: [REPOSITORIO_FOLIOS, RELOJ],
    useFactory: (folios: RepositorioFolios, reloj: Reloj) =>
      new DeshacerTraslado(folios, reloj, randomUUID),
  },
  {
    provide: ConsultarTraslados,
    inject: [
      ...[REPOSITORIO_FOLIOS, COMPANIAS_BREVES, COMPANIAS_CON_CREDITO],
      ...[NOMBRES_COMPANIAS, NOMBRES_HUESPEDES, RELOJ],
    ],
    useFactory: (
      folios: RepositorioFolios,
      companias: CompaniasBreves,
      conCredito: CompaniasConCredito,
      nombres: NombresCompanias,
      huespedes: NombresHuespedes,
      reloj: Reloj,
    ) => new ConsultarTraslados(folios, companias, conCredito, nombres, huespedes, reloj),
  },
  {
    provide: ConsultarCartera,
    inject: [
      ...[LECTOR_CARTERA, CREDITO_DE_COMPANIA, NOMBRES_COMPANIAS],
      ...[NUMEROS_DE_RESERVA, DIRECTORIO_EMPRESA],
    ],
    useFactory: (
      cartera: LectorDeCartera,
      companias: CreditoDeCompania,
      nombres: NombresCompanias,
      reservas: NumerosDeReserva,
      equipo: DirectorioEmpresa,
    ) => new ConsultarCartera(cartera, companias, nombres, reservas, equipo),
  },
];
