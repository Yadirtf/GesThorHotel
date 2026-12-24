/** El grupo de una reserva (#93). Se nombra por quien responde por él. */
export interface GrupoDeReserva {
  readonly grupoId: string;
  readonly numero: number;
  /** null: no autorizó sus datos. */
  readonly responsable: string | null;
}

/** «Grupo de Luz Marina Pérez», o «Grupo 12» si no hay nombre que mostrar. */
export const nombreGrupo = ({ numero, responsable }: Omit<GrupoDeReserva, 'grupoId'>): string =>
  responsable ? `Grupo de ${responsable}` : `Grupo ${numero}`;

/** Quién es: el huésped, su grupo o, si no hay más, el número de la reserva. */
export const quienEs = ({
  huesped,
  grupo,
  numero,
}: {
  readonly huesped: string | null;
  readonly grupo: GrupoDeReserva | null;
  readonly numero: number;
}): string => huesped ?? (grupo ? nombreGrupo(grupo) : `Reserva ${numero}`);
