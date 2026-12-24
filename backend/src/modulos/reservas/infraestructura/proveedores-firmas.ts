import { Logger, type Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../../compartido/infraestructura/configuracion/configuracion';
import { SEDE_VENDIBLE, type SedeVendible } from '../../empresas';
import { HABITACIONES_VENDIBLES, type HabitacionesVendibles } from '../../habitaciones';
import { PERMISOS_DE_FIRMA, type PermisosDeFirma } from '../../huespedes';
import { ConsultarHoja } from '../aplicacion/consultar-hoja';
import { FirmarLlegada } from '../aplicacion/firmar-llegada';
import {
  PROTECTOR_FIRMAS,
  type ProtectorFirmas,
  REPOSITORIO_FIRMAS,
  type RepositorioFirmas,
} from '../aplicacion/puertos/firmas';
import { VerFirma } from '../aplicacion/ver-firma';
import { ProtectorFirmasNode } from './protector-firmas-node';
import { RepositorioFirmasPg } from './repositorio-firmas-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de la firma de llegada (#98, ADR-0032). */
export const PROVEEDORES_FIRMAS: Provider[] = [
  {
    provide: PROTECTOR_FIRMAS,
    inject: [CONFIGURACION],
    useFactory: ({ llavesDatosHuespedes }: Configuracion): ProtectorFirmas | null => {
      if (llavesDatosHuespedes.length > 0) return new ProtectorFirmasNode(llavesDatosHuespedes);
      new Logger('Firmas').error(
        'Falta CLAVE_DATOS_HUESPEDES: no se guardan ni se ven firmas (503) hasta configurarla',
      );
      return null;
    },
  },
  {
    provide: REPOSITORIO_FIRMAS,
    inject: [EJECUTOR_EMPRESA, HABITACIONES_VENDIBLES, SEDE_VENDIBLE, PERMISOS_DE_FIRMA],
    useFactory: (
      ejecutor: EjecutorEmpresa | null,
      habitaciones: HabitacionesVendibles,
      sede: SedeVendible,
      permisos: PermisosDeFirma,
    ): RepositorioFirmas =>
      ejecutor
        ? new RepositorioFirmasPg(ejecutor, { habitaciones, sede, permisos })
        : { leer: sinBase, constatar: sinBase, cambiar: sinBase },
  },
  ...[ConsultarHoja, FirmarLlegada, VerFirma].map((Caso) => ({
    provide: Caso,
    inject: [REPOSITORIO_FIRMAS, PROTECTOR_FIRMAS, RELOJ],
    useFactory: (firmas: RepositorioFirmas, protector: ProtectorFirmas | null, reloj: Reloj) =>
      new Caso(firmas, protector, reloj),
  })),
];
