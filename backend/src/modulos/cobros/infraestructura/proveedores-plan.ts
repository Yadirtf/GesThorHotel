import type { Provider } from '@nestjs/common';
import { contextoDeEvento } from '../../../compartido/aplicacion/eventos/contexto-de-evento';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { DerechosDePago } from '../../suscripciones';
import { ActivarPlan } from '../aplicacion/activar-plan';
import { ConsultarMiPlan } from '../aplicacion/consultar-mi-plan';
import { PlanesDeHoteles } from '../aplicacion/planes-de-hoteles';
import { LECTOR_MI_PLAN, type LectorMiPlan } from '../aplicacion/puertos/mi-plan';
import { REPOSITORIO_ORDENES, type RepositorioOrdenes } from '../aplicacion/puertos/ordenes';
import { PASARELA, type Pasarela } from '../aplicacion/puertos/pasarela';
import {
  LECTOR_PLANES_DE_HOTELES,
  type LectorPlanesDeHoteles,
} from '../aplicacion/puertos/planes-de-hoteles';
import { MiPlanPg } from './mi-plan-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Lo que pasa después del pago (#82): encender el plan y mostrarlo. */
export const PROVEEDORES_PLAN: Provider[] = [
  {
    provide: ActivarPlan,
    inject: [REPOSITORIO_ORDENES, DerechosDePago],
    useFactory: (ordenes: RepositorioOrdenes, derechos: DerechosDePago) =>
      new ActivarPlan(ordenes, derechos, ({ empresaId, usuarioId }, sedeId) =>
        contextoDeEvento({ empresaId, usuarioId, sedeId }),
      ),
  },
  {
    provide: LECTOR_MI_PLAN,
    inject: [EJECUTOR_EMPRESA],
    useFactory: (ejecutor: EjecutorEmpresa | null): LectorMiPlan =>
      ejecutor ? new MiPlanPg(ejecutor) : { leer: sinBase },
  },
  {
    provide: ConsultarMiPlan,
    inject: [LECTOR_MI_PLAN, PASARELA, RELOJ],
    useFactory: (lector: LectorMiPlan, pasarela: Pasarela | null, reloj: Reloj) =>
      new ConsultarMiPlan(lector, pasarela, reloj),
  },
  {
    provide: PlanesDeHoteles,
    inject: [LECTOR_PLANES_DE_HOTELES, RELOJ],
    useFactory: (lector: LectorPlanesDeHoteles, reloj: Reloj) => new PlanesDeHoteles(lector, reloj),
  },
];
