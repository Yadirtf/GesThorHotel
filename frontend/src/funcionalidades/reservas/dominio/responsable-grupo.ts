import {
  type CompaniaDeReserva,
  conEmpresa,
  type ConPlan,
  type HuespedDeReserva,
} from './borrador';

/** Quién responde por un grupo nuevo: una persona o una empresa (#246). Lo elegido en la otra opción no se pierde. */
export interface QuienResponde {
  readonly responde: 'persona' | 'empresa';
  readonly huesped: HuespedDeReserva | null;
  readonly sinDatos: boolean;
  readonly compania: CompaniaDeReserva | null;
}

export const SIN_RESPONSABLE: QuienResponde = {
  responde: 'persona',
  huesped: null,
  sinDatos: false,
  compania: null,
};

/** La empresa que responde, si es una empresa. */
export const companiaQueResponde = ({
  responde,
  compania,
}: QuienResponde): CompaniaDeReserva | null => (responde === 'empresa' ? compania : null);

/** Lo que falta por decir; null si ya se sabe. */
export function faltaResponsable(
  quien: QuienResponde,
  /** Está llenando la ficha de alguien nuevo: qué va primero. */
  guardarAntes: string | null,
): string | null {
  if (quien.responde === 'empresa') {
    return quien.compania ? null : 'Elige la empresa que responde por el grupo.';
  }
  if (quien.huesped !== null || quien.sinDatos) return null;
  return guardarAntes ?? 'Busca a quien responde por el grupo o sigue sin sus datos.';
}

export interface Responsable {
  /** null: no autorizó sus datos, o responde una empresa. */
  readonly responsableId: string | null;
  /** Solo si responde una empresa. */
  readonly companiaId?: string;
}

/** Lo que se le manda a la API. */
export function responsableDe(quien: QuienResponde): Responsable {
  const compania = companiaQueResponde(quien);
  return compania
    ? { responsableId: null, companiaId: compania.companiaId }
    : { responsableId: quien.huesped?.huespedId ?? null };
}

/** Con otra empresa, o sin ella, el convenio que se había puesto ya no vale. */
export function conResponsable<T extends QuienResponde & ConPlan>(
  borrador: T,
  cambio: Partial<QuienResponde>,
): T {
  const nuevo = { ...borrador, ...cambio };
  return companiaQueResponde(nuevo)?.companiaId === companiaQueResponde(borrador)?.companiaId
    ? nuevo
    : conEmpresa(nuevo, nuevo.compania);
}

/** La que ya no está activa no puede quedar puesta: hay que elegir otra. */
export const companiaRechazada = (error: {
  readonly tipo: string;
  readonly rechazo?: string;
}): boolean => error.rechazo === 'compania-no-disponible';
