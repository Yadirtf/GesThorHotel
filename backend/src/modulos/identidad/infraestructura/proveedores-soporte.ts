import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { DarSoporte } from '../aplicacion/dar-soporte';
import { FIRMADOR_TOKENS, type FirmadorTokens } from '../aplicacion/puertos/firmador';
import type { RepositorioPurga } from '../aplicacion/puertos/purga';
import { PurgarAcceso } from '../aplicacion/purgar-acceso';
import type { DependenciasGestion } from '../aplicacion/reautenticar';
import { AgendaEnMemoria } from './agenda-de-fines';
import {
  componerSesiones,
  type EjecutoresIdentidad,
  type RepositoriosIdentidad,
} from './componer-sesiones';
import { GESTION } from './proveedores-gestion-segundo-factor';
import { LOTE_PURGA, PurgaPeriodica } from './purga-periodica';

const PURGA = Symbol('RepositorioPurga');

/** Los accesos de soporte (#118) y la purga de identidad (#153), que anota el fin de los que nadie cerró. */
export function proveedoresSoporte(ejecutores: symbol, repositorios: symbol): Provider[] {
  return [
    {
      provide: PURGA,
      inject: [ejecutores],
      useFactory: (e: EjecutoresIdentidad) => componerSesiones.purga(e),
    },
    {
      provide: PurgaPeriodica,
      inject: [PURGA, RELOJ],
      useFactory: (purga: RepositorioPurga | null, reloj: Reloj) =>
        new PurgaPeriodica(purga && new PurgarAcceso(purga, reloj, LOTE_PURGA)),
    },
    {
      provide: AgendaEnMemoria,
      inject: [PURGA],
      useFactory: (purga: RepositorioPurga | null) =>
        new AgendaEnMemoria(() => purga?.soportes(LOTE_PURGA) ?? Promise.resolve()),
    },
    {
      provide: DarSoporte,
      inject: [GESTION, repositorios, FIRMADOR_TOKENS, AgendaEnMemoria],
      useFactory: (
        gestion: DependenciasGestion,
        { soportes }: RepositoriosIdentidad,
        firmador: FirmadorTokens | null,
        agenda: AgendaEnMemoria,
      ) => new DarSoporte({ ...gestion, soportes, firmador, agenda }),
    },
  ];
}
