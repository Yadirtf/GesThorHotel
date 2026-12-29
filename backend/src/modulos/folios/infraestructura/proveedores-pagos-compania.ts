import { randomUUID } from 'node:crypto';
import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { CREDITO_DE_COMPANIA, type CreditoDeCompania } from '../../companias';
import { AnularPagoCompania } from '../aplicacion/anular-pago-compania';
import {
  REPOSITORIO_PAGOS_COMPANIA,
  type RepositorioPagosCompania,
} from '../aplicacion/puertos/pagos-compania';
import { RegistrarPagoCompania } from '../aplicacion/registrar-pago-compania';
import { RepositorioPagosCompaniaPg } from './repositorio-pagos-compania-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Anotar y anular lo que pagan las empresas (#101, ADR-0034). */
export const PROVEEDORES_PAGOS_COMPANIA: readonly Provider[] = [
  {
    provide: REPOSITORIO_PAGOS_COMPANIA,
    inject: [EJECUTOR_EMPRESA, CREDITO_DE_COMPANIA],
    useFactory: (
      ejecutor: EjecutorEmpresa | null,
      companias: CreditoDeCompania,
    ): RepositorioPagosCompania =>
      ejecutor ? new RepositorioPagosCompaniaPg(ejecutor, companias) : { cambiar: sinBase },
  },
  {
    provide: RegistrarPagoCompania,
    inject: [REPOSITORIO_PAGOS_COMPANIA, RELOJ],
    useFactory: (pagos: RepositorioPagosCompania, reloj: Reloj) =>
      new RegistrarPagoCompania(pagos, reloj),
  },
  {
    provide: AnularPagoCompania,
    inject: [REPOSITORIO_PAGOS_COMPANIA, RELOJ],
    useFactory: (pagos: RepositorioPagosCompania, reloj: Reloj) =>
      new AnularPagoCompania(pagos, reloj, randomUUID),
  },
];
