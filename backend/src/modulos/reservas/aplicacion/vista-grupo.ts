import type { Fecha } from '@gesthor/dominio';
import type { Grupo } from '../dominio/grupo';
import { nombreVisible } from './nombre-visible';
import type { HuespedConocido } from './puertos/nombres';

/** Un grupo como se dice en pantalla: por su responsable o, sin nombre que mostrar, por su número (#93). */
export interface VistaGrupo {
  readonly grupoId: string;
  readonly numero: number;
  /** null: no autorizó sus datos, o retiró el permiso y ya se fueron o se canceló. */
  readonly responsable: string | null;
}

/** El nombre del responsable sigue las reglas del de un huésped, con la reserva o el grupo que se mira. */
export const vistaDeGrupo = (
  { grupoId, numero, responsableId }: Grupo,
  huespedes: ReadonlyMap<string, HuespedConocido>,
  estadia: { readonly salida: Fecha; readonly cancelada: boolean },
  hoy: Fecha,
): VistaGrupo => ({
  ...{ grupoId, numero },
  responsable: nombreVisible(huespedes, { huespedId: responsableId, ...estadia }, hoy),
});
