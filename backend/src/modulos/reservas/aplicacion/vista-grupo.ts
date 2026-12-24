import type { Fecha } from '@gesthor/dominio';
import type { Grupo } from '../dominio/grupo';
import { nombreVisible } from './nombre-visible';
import type { HuespedConocido } from './puertos/nombres';

/** Un grupo como se dice en pantalla: por su responsable o, sin nombre que mostrar, por su número (#93). */
export interface VistaGrupo {
  readonly grupoId: string;
  readonly numero: number;
  /** La persona o la razón social. null: no autorizó sus datos, o retiró el permiso y ya se fueron o se canceló. */
  readonly responsable: string | null;
  /** Responde una empresa: con PIN no se dice cuál (ADR-0026). */
  readonly deCompania: boolean;
}

export interface NombresDeResponsables {
  readonly huespedes: ReadonlyMap<string, HuespedConocido>;
  /** Razón social por id. */
  readonly companias: ReadonlyMap<string, string>;
}

/** El nombre del responsable sigue las reglas del de un huésped, con la reserva o el grupo que se mira. */
export const vistaDeGrupo = (
  { grupoId, numero, responsableId, companiaId }: Grupo,
  { huespedes, companias }: NombresDeResponsables,
  estadia: { readonly salida: Fecha; readonly cancelada: boolean },
  hoy: Fecha,
): VistaGrupo => ({
  ...{ grupoId, numero },
  responsable:
    companiaId === null
      ? nombreVisible(huespedes, { huespedId: responsableId, ...estadia }, hoy)
      : (companias.get(companiaId) ?? null),
  deCompania: companiaId !== null,
});
