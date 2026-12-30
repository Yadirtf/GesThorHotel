import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { COMPANIAS_BREVES, type CompaniasBreves } from '../../companias';
import { DIRECTORIO_EMPRESA, type DirectorioEmpresa } from '../../empresas';
import { NUMEROS_DE_RESERVA, type NumerosDeReserva } from '../../reservas';
import { AbrirCaja } from '../aplicacion/abrir-caja';
import { CerrarCaja } from '../aplicacion/cerrar-caja';
import { ConsultarCaja } from '../aplicacion/consultar-caja';
import { ConsultarInformeCaja } from '../aplicacion/consultar-informe-caja';
import { LECTOR_INFORME_CAJA, type LectorInformeCaja } from '../aplicacion/puertos/informe-caja';
import { REPOSITORIO_CAJA, type RepositorioCaja } from '../aplicacion/puertos/caja';
import { LectorInformeCajaPg } from './lector-informe-caja-pg';
import { RepositorioCajaPg } from './repositorio-caja-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** La caja de cada turno (#97). */
export const PROVEEDORES_CAJA: readonly Provider[] = [
  {
    provide: REPOSITORIO_CAJA,
    inject: [EJECUTOR_EMPRESA],
    useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioCaja =>
      ejecutor
        ? new RepositorioCajaPg(ejecutor)
        : { abiertos: sinBase, listar: sinBase, uno: sinBase, cambiar: sinBase },
  },
  {
    provide: AbrirCaja,
    inject: [REPOSITORIO_CAJA, RELOJ],
    useFactory: (cajas: RepositorioCaja, reloj: Reloj) => new AbrirCaja(cajas, reloj),
  },
  {
    provide: CerrarCaja,
    inject: [REPOSITORIO_CAJA, DIRECTORIO_EMPRESA, RELOJ],
    useFactory: (cajas: RepositorioCaja, equipo: DirectorioEmpresa, reloj: Reloj) =>
      new CerrarCaja(cajas, equipo, reloj),
  },
  {
    provide: ConsultarCaja,
    inject: [REPOSITORIO_CAJA, DIRECTORIO_EMPRESA],
    useFactory: (cajas: RepositorioCaja, equipo: DirectorioEmpresa) =>
      new ConsultarCaja(cajas, equipo),
  },
  {
    provide: LECTOR_INFORME_CAJA,
    inject: [EJECUTOR_EMPRESA],
    useFactory: (ejecutor: EjecutorEmpresa | null): LectorInformeCaja =>
      ejecutor
        ? new LectorInformeCajaPg(ejecutor)
        : { resumen: sinBase, turnos: sinBase, detalle: sinBase },
  },
  {
    provide: ConsultarInformeCaja,
    inject: [LECTOR_INFORME_CAJA, DIRECTORIO_EMPRESA, COMPANIAS_BREVES, NUMEROS_DE_RESERVA],
    useFactory: (
      cajas: LectorInformeCaja,
      equipo: DirectorioEmpresa,
      empresas: CompaniasBreves,
      reservas: NumerosDeReserva,
    ) => new ConsultarInformeCaja(cajas, equipo, empresas, reservas),
  },
];
