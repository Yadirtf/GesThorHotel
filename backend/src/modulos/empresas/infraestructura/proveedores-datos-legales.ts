import type { Provider } from '@nestjs/common';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  DATOS_LEGALES_EMPRESA,
  type DatosLegalesEmpresa,
} from '../aplicacion/puertos/datos-legales-empresa';
import { DatosLegalesEmpresaPg } from './datos-legales-empresa-pg';

export const PROVEEDORES_DATOS_LEGALES: Provider[] = [
  {
    provide: DATOS_LEGALES_EMPRESA,
    inject: [EJECUTOR_EMPRESA],
    useFactory: (ejecutor: EjecutorEmpresa | null): DatosLegalesEmpresa =>
      ejecutor
        ? new DatosLegalesEmpresaPg(ejecutor)
        : { leer: () => Promise.reject(new Error('Sin base de datos configurada')) },
  },
];
