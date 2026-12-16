import type { Provider } from '@nestjs/common';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { GestionarSedes } from '../aplicacion/gestionar-sedes';
import { REPOSITORIO_SEDES, type RepositorioSedes } from '../aplicacion/puertos/sedes';
import { RepositorioSedesPg } from './repositorio-sedes-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de la gestión de sedes (#63), aparte para que el módulo no crezca sin control. */
export const PROVEEDORES_SEDES: Provider[] = [
  {
    provide: REPOSITORIO_SEDES,
    inject: [EJECUTOR_EMPRESA],
    useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioSedes =>
      ejecutor ? new RepositorioSedesPg(ejecutor) : { listar: sinBase, cambiar: sinBase },
  },
  {
    provide: GestionarSedes,
    inject: [REPOSITORIO_SEDES],
    useFactory: (sedes: RepositorioSedes) => new GestionarSedes(sedes),
  },
];
